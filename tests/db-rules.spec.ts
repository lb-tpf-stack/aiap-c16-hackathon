import { expect, test } from "@playwright/test"

import { clientAs } from "./helpers"

// Database-level guarantees, exercised through the same Supabase API the app uses (RLS applies).

const T = {
  submitBeta: "a0000000-0000-4000-8000-000000000004", // blocked by 002 and 003
  screenshots: "a0000000-0000-4000-8000-000000000002",
  coldStart: "a0000000-0000-4000-8000-000000000010", // status Blocked, owner Kenji
  rtlAudit: "a0000000-0000-4000-8000-000000000007", // backlog, unowned
  privacyLabels: "a0000000-0000-4000-8000-000000000003", // owner Priya
}

test.describe("tenant isolation", () => {
  test("a user in another organisation sees none of Lumen Labs' data", async () => {
    const zoe = await clientAs("zoe")
    const { data: tasks } = await zoe.from("tasks").select("id, title")
    expect(tasks?.map((t) => t.id)).not.toContain(T.submitBeta)
    const { data: projects } = await zoe.from("projects").select("name")
    expect(projects?.map((p) => p.name)).toEqual(["Harbour Website"])
    const { data: people } = await zoe.from("profiles").select("email")
    expect(people?.map((p) => p.email)).toEqual(["zoe@northwind.test"])
  })

  test("a person can belong to only one organisation", async () => {
    const marcus = await clientAs("marcus")
    const { data: project } = await marcus.from("projects").select("id").eq("name", "Atlas Launch").single()
    const { data: role } = await marcus.from("project_roles").select("id").eq("project_id", project!.id).eq("name", "QA/Tester").single()
    const { error } = await marcus.rpc("create_invitation", { p_project: project!.id, p_email: "zoe@northwind.test", p_role: role!.id })
    expect(error?.message).toContain("already belongs to another organisation")
  })
})

test.describe("ownership and blockers", () => {
  test("an active task cannot be left without an owner", async () => {
    const marcus = await clientAs("marcus")
    const { error } = await marcus.from("tasks").update({ status: "in_progress" }).eq("id", T.rtlAudit)
    expect(error?.message).toContain("tasks_active_needs_owner")
  })

  test("Blocked requires a reason", async () => {
    const marcus = await clientAs("marcus")
    const { error } = await marcus.from("tasks").update({ status: "blocked", blocked_reason: null }).eq("id", T.screenshots)
    expect(error?.message).toContain("tasks_blocked_needs_reason")
  })

  test("a task cannot be marked Done while upstream blockers are open", async () => {
    const marcus = await clientAs("marcus")
    const { error } = await marcus.from("tasks").update({ status: "done" }).eq("id", T.submitBeta)
    expect(error?.message).toContain("2 upstream blocker(s) are not done yet")
  })

  test("dependency cycles are rejected", async () => {
    const marcus = await clientAs("marcus")
    // 004 is blocked by 002, so 002 blocked by 004 would be a cycle.
    const { error } = await marcus.from("task_dependencies").insert({ task_id: T.screenshots, blocked_by_task_id: T.submitBeta, project_id: "00000000-0000-0000-0000-000000000000" })
    expect(error?.message).toContain("cycle")
  })

  test("status changes are written to the activity log with the actor", async () => {
    const priya = await clientAs("priya")
    const { error } = await priya.from("tasks").update({ priority: "urgent" }).eq("id", T.privacyLabels)
    expect(error).toBeNull()
    const { data } = await priya.from("task_activity").select("kind, actor_id, data").eq("task_id", T.privacyLabels).eq("kind", "priority_changed")
    expect(data?.length).toBeGreaterThan(0)
    expect(data![data!.length - 1].data).toMatchObject({ from: "high", to: "urgent" })
  })
})

test.describe("roles and permissions", () => {
  test("the organisation owner is a Viewer and cannot create tasks", async () => {
    const amelia = await clientAs("amelia")
    const { data: ms } = await amelia.from("milestones").select("id, project_id").limit(1).single()
    const { error } = await amelia.from("tasks").insert({ title: "Viewer task", milestone_id: ms!.id, project_id: ms!.project_id })
    expect(error).not.toBeNull()
  })

  test("the organisation owner sees every project; team members see only their own", async () => {
    const amelia = await clientAs("amelia")
    const { data: all } = await amelia.from("projects").select("name").order("name")
    expect(all?.map((p) => p.name)).toEqual(["Atlas Launch", "Pulse Analytics"])
    const kenji = await clientAs("kenji")
    const { data: mine } = await kenji.from("projects").select("name")
    expect(mine?.map((p) => p.name)).toEqual(["Atlas Launch"])
  })

  test("any team role can create a task", async () => {
    const lucas = await clientAs("lucas") // AI & Frontend Developer
    const me = (await lucas.auth.getUser()).data.user!.id
    const { data: ms } = await lucas.from("milestones").select("id, project_id").limit(1).single()
    const { data, error } = await lucas.from("tasks").insert({ title: `Frontend task ${Date.now()}`, milestone_id: ms!.id, project_id: ms!.project_id, owner_id: me }).select("id").single()
    expect(error).toBeNull()
    await lucas.from("tasks").delete().eq("id", data!.id)
  })

  test("a team member can unassign themselves, which sends the task back to Backlog", async () => {
    const marcus = await clientAs("marcus")
    const kenji = await clientAs("kenji")
    const kenjiId = (await kenji.auth.getUser()).data.user!.id
    const { data: ms } = await marcus.from("milestones").select("id, project_id").eq("title", "Crash reporting in place").single()
    const { data: task } = await marcus
      .from("tasks")
      .insert({ title: `Unassign me ${Date.now()}`, milestone_id: ms!.id, project_id: ms!.project_id, owner_id: kenjiId, status: "in_progress" })
      .select("id")
      .single()
    const { error } = await kenji.from("tasks").update({ owner_id: null }).eq("id", task!.id)
    expect(error).toBeNull()
    const { data: after } = await marcus.from("tasks").select("owner_id, status").eq("id", task!.id).single()
    expect(after).toEqual({ owner_id: null, status: "backlog" })
    await marcus.from("tasks").delete().eq("id", task!.id)
  })

  test("only the Project Manager can clear the Reallocate tag, and reassigning clears it", async () => {
    const marcus = await clientAs("marcus")
    const kenji = await clientAs("kenji")
    // The seeded meeting's runbook action had no clear role, so it went to Marcus tagged Reallocate.
    const { data: flagged } = await marcus.from("tasks").select("id, owner_id").eq("needs_reallocation", true).eq("title", "Write a runbook for reading crash reports").single()
    expect(flagged!.owner_id).toBe("22222222-2222-4222-8222-222222222222")
    const denied = await kenji.from("tasks").update({ needs_reallocation: false }).eq("id", flagged!.id).select()
    expect(denied.error !== null || (denied.data ?? []).length === 0).toBe(true)
    const { error } = await marcus.from("tasks").update({ owner_id: "33333333-3333-4333-8333-333333333333" }).eq("id", flagged!.id)
    expect(error).toBeNull()
    const { data: after } = await marcus.from("tasks").select("needs_reallocation").eq("id", flagged!.id).single()
    expect(after!.needs_reallocation).toBe(false)
    // Put it back for the other specs.
    await marcus.from("tasks").update({ owner_id: "22222222-2222-4222-8222-222222222222", needs_reallocation: true }).eq("id", flagged!.id)
  })

  test("only the organisation owner can delete the organisation, and only with its exact name", async () => {
    const marcus = await clientAs("marcus")
    const { data: project } = await marcus.from("projects").select("org_id").eq("name", "Atlas Launch").single()
    const notOwner = await marcus.rpc("delete_organization", { p_org: project!.org_id, p_confirm_name: "Lumen Labs" })
    expect(notOwner.error).not.toBeNull()
    const amelia = await clientAs("amelia")
    const wrongName = await amelia.rpc("delete_organization", { p_org: project!.org_id, p_confirm_name: "Lumen" })
    expect(wrongName.error).not.toBeNull()
  })

  test("a Backend Developer cannot reassign someone else's task", async () => {
    const kenji = await clientAs("kenji")
    const { data, error } = await kenji.from("tasks").update({ owner_id: "44444444-4444-4444-8444-444444444444" }).eq("id", T.privacyLabels).select()
    // Either RLS hides the row (no update) or the trigger rejects it.
    expect(error !== null || (data ?? []).length === 0).toBe(true)
  })

  test("a Project Manager can create a custom role; a Backend Developer cannot", async () => {
    const marcus = await clientAs("marcus")
    const { data: project } = await marcus.from("projects").select("id").eq("name", "Atlas Launch").single()
    const ok = await marcus.from("project_roles").insert({ project_id: project!.id, name: `Designer ${Date.now()}`, permissions: ["view", "comment", "create_tasks"] })
    expect(ok.error).toBeNull()
    const kenji = await clientAs("kenji")
    const denied = await kenji.from("project_roles").insert({ project_id: project!.id, name: `Hacker ${Date.now()}`, permissions: ["view"] })
    expect(denied.error).not.toBeNull()
  })

  test("the locked Project Manager and Viewer roles cannot be edited", async () => {
    const marcus = await clientAs("marcus")
    const { data } = await marcus.from("project_roles").update({ name: "Renamed" }).in("name", ["Project Manager", "Viewer"]).select()
    expect(data ?? []).toHaveLength(0)
  })

  test("nobody can be invited as Viewer; that role is kept for the organisation owner", async () => {
    const marcus = await clientAs("marcus")
    const { data: project } = await marcus.from("projects").select("id").eq("name", "Atlas Launch").single()
    const { data: viewer } = await marcus.from("project_roles").select("id").eq("project_id", project!.id).eq("name", "Viewer").single()
    const { error } = await marcus.rpc("create_invitation", { p_project: project!.id, p_email: "someone.else@proddle.test", p_role: viewer!.id })
    expect(error).not.toBeNull()
  })

  test("only the org owner or a Project Manager can invite a Project Manager", async () => {
    const priya = await clientAs("priya")
    const { data: project } = await priya.from("projects").select("id").eq("name", "Atlas Launch").single()
    const { data: admin } = await priya.from("project_roles").select("id").eq("project_id", project!.id).eq("name", "Project Manager").single()
    const { error } = await priya.rpc("create_invitation", { p_project: project!.id, p_email: "someone@proddle.test", p_role: admin!.id })
    expect(error?.message).toContain("Only the organisation owner or a Project Manager")
  })
})

test.describe("mentions", () => {
  test("a structured @mention creates a notification for the mentioned person only", async () => {
    const kenji = await clientAs("kenji")
    const { error } = await kenji.rpc("add_comment", {
      p_task: T.coldStart,
      p_body: "@Marcus Reed can we ship without this?",
      p_parent: null,
      p_mentions: ["22222222-2222-4222-8222-222222222222"],
    })
    expect(error).toBeNull()
    const marcus = await clientAs("marcus")
    const { data } = await marcus.from("notifications").select("kind, data").eq("kind", "mention").order("created_at", { ascending: false }).limit(1)
    expect(data?.[0].data).toMatchObject({ excerpt: "@Marcus Reed can we ship without this?" })
    const priya = await clientAs("priya")
    const { data: priyaSeesMarcus } = await priya.from("notifications").select("id").eq("user_id", "22222222-2222-4222-8222-222222222222")
    expect(priyaSeesMarcus).toHaveLength(0)
  })
})
