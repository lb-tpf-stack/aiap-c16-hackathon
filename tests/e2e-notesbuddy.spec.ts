import { expect, test } from "@playwright/test"

import { chunkTranscript, vttToText } from "../src/lib/notesbuddy/transcript"
import { atlasProjectId, clientAs, login, USERS } from "./helpers"

const SEEDED_MEETING = "b0000000-0000-4000-8000-000000000001"

test("a .vtt transcript is reduced to speaker lines, and long transcripts are chunked", () => {
  const vtt = [
    "WEBVTT",
    "",
    "NOTE recorded with consent",
    "",
    "1",
    "00:00:01.000 --> 00:00:04.000",
    "<v Priya Nair>I'll add release branches</v>",
    "",
    "2",
    "00:00:04.500 --> 00:00:06.000",
    "<v Priya Nair>by Friday.</v>",
    "",
    "00:00:07.000 --> 00:00:09.000",
    "Marcus Reed: Great, thanks.",
  ].join("\n")
  expect(vttToText(vtt)).toBe("Priya Nair: I'll add release branches by Friday.\nMarcus Reed: Great, thanks.")

  const long = Array.from({ length: 50 }, (_, i) => `Line ${i} ${"x".repeat(90)}`).join("\n")
  const chunks = chunkTranscript(long, 1000)
  expect(chunks.length).toBeGreaterThan(1)
  expect(chunks.every((c) => c.length <= 1000)).toBe(true)
  expect(chunks.join("\n")).toBe(long)
})

test("only a Project Admin can approve meeting actions; approval creates an unowned Backlog task", async ({ page }) => {
  const projectId = await atlasProjectId()

  // A Contributor sees the suggestions but cannot review them, in the UI or the database.
  const kenji = await clientAs("kenji")
  const { data: pending } = await kenji.from("meeting_actions").select("id, title").eq("meeting_id", SEEDED_MEETING).order("position")
  expect(pending).toHaveLength(3)
  const { error: denied } = await kenji.rpc("review_meeting_action", { p_action: pending![0].id, p_approve: true })
  expect(denied?.message).toMatch(/Only a Project Admin/)

  await login(page, USERS.marcus.email)
  await page.goto(`/p/${projectId}/notes?meeting=${SEEDED_MEETING}`)
  await expect(page.getByTestId("badge-NotesBuddy")).toHaveText("3")
  await expect(page.getByTestId("meeting-summary")).toContainText("beta submission")

  const first = page.getByTestId("meeting-action").filter({ hasText: "Symbols only upload from main today." })
  await first.getByRole("button", { name: "Approve" }).click()
  await expect(page.getByText("Approved: added to the Backlog")).toBeVisible()
  await expect(page.getByTestId("meeting-action").filter({ hasText: "Add release branches to the symbols upload job" })).toHaveAttribute("data-status", "approved")

  const second = page.getByTestId("meeting-action").filter({ hasText: "Short guide so anyone can triage a crash." })
  await second.getByRole("button", { name: "Reject" }).click()
  await expect(page.getByTestId("meeting-action").filter({ hasText: "Write a runbook for reading crash reports" })).toHaveAttribute("data-status", "rejected")
  await expect(page.getByTestId("badge-NotesBuddy")).toHaveText("1")

  const marcus = await clientAs("marcus")
  const { data: approved } = await marcus.from("meeting_actions").select("task_id, status").eq("meeting_id", SEEDED_MEETING).eq("position", 0).single()
  expect(approved!.status).toBe("approved")
  const { data: task } = await marcus.from("tasks").select("status, owner_id, milestone_id, description").eq("id", approved!.task_id).single()
  expect(task!.status).toBe("backlog")
  expect(task!.owner_id).toBeNull()
  expect(task!.milestone_id).not.toBeNull()
  expect(task!.description).toContain("Suggested owner: Priya Nair")

  // The new task shows its origin in the activity log, and Kenji (a Contributor) can take it.
  await page.getByRole("link", { name: "Open task" }).first().click()
  await expect(page.getByText(/approved this action from meeting "Weekly launch sync"/)).toBeVisible()
  const { error: claimError } = await kenji.from("tasks").update({ owner_id: (await kenji.auth.getUser()).data.user!.id }).eq("id", approved!.task_id)
  expect(claimError).toBeNull()

  // Reviewed actions cannot be reviewed twice.
  const { error: twice } = await marcus.rpc("review_meeting_action", { p_action: pending![0].id, p_approve: false })
  expect(twice?.message).toMatch(/already been reviewed/)

  // Leave the seeded project as it was, so other specs see the original task counts.
  const { error: cleanup } = await marcus.from("tasks").delete().eq("id", approved!.task_id)
  expect(cleanup).toBeNull()
})

test("a Lead uploads a .vtt transcript; NotesBuddy suggests actions and notifies the Project Admins", async ({ page }) => {
  const projectId = await atlasProjectId()
  await login(page, USERS.priya.email)
  await page.goto(`/p/${projectId}/notes`)
  await page.getByRole("button", { name: "Add meeting notes" }).click()
  await page.getByLabel("Meeting title").fill("Crash triage")
  await page.getByRole("tab", { name: "Upload .txt / .vtt" }).click()
  await page.getByLabel("Transcript file").setInputFiles({
    name: "crash-triage.vtt",
    mimeType: "text/vtt",
    buffer: Buffer.from("WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n<v Priya Nair>I will add release branches to the symbols job this week.</v>\n"),
  })
  await expect(page.getByText(/after removing timestamps/)).toBeVisible()
  await page.getByRole("button", { name: "Summarise with NotesBuddy" }).click()
  await expect(page.getByText("NotesBuddy found 2 action(s) for review")).toBeVisible({ timeout: 30_000 })

  const detail = page.getByTestId("meeting-detail")
  await expect(detail.getByTestId("meeting-summary")).toContainText("FAKE-AI summary")
  await expect(detail.getByText("Ship symbols for release branches before the beta.")).toBeVisible()
  // A Lead can see the suggestions but cannot approve them.
  await expect(detail.getByText("Waiting for review")).toHaveCount(2)
  await expect(detail.getByRole("button", { name: "Approve" })).toHaveCount(0)
  await expect(detail.getByText("Someone Unknown (not on this project)")).toBeVisible()

  const priya = await clientAs("priya")
  const { data: meeting } = await priya.from("meetings").select("id, source, transcript, status").eq("title", "Crash triage").single()
  expect(meeting!.status).toBe("ready")
  expect(meeting!.source).toBe("vtt")
  expect(meeting!.transcript).toBe("Priya Nair: I will add release branches to the symbols job this week.")
  const { data: actions } = await priya.from("meeting_actions").select("title, suggested_owner_id, suggested_milestone_id, suggested_due_at").eq("meeting_id", meeting!.id).order("position")
  expect(actions![0].suggested_owner_id).not.toBeNull()
  expect(actions![0].suggested_milestone_id).not.toBeNull()
  // 2030-01-10 at 17:00 in Priya's time zone (Asia/Kolkata, UTC+5:30)
  expect(new Date(actions![0].suggested_due_at!).toISOString()).toBe("2030-01-10T11:30:00.000Z")
  expect(actions![1].suggested_owner_id).toBeNull()

  const marcus = await clientAs("marcus")
  const { data: notes } = await marcus.from("notifications").select("kind, data").eq("kind", "actions_to_review")
  expect(notes!.some((n) => (n.data as { meeting_id?: string }).meeting_id === meeting!.id)).toBe(true)
})

test("a failed AI call is shown with a retry, and Viewers cannot add notes", async ({ page }) => {
  const projectId = await atlasProjectId()
  await login(page, USERS.kenji.email)
  await page.goto(`/p/${projectId}/notes`)
  await page.getByRole("button", { name: "Add meeting notes" }).click()
  await page.getByLabel("Meeting title").fill("Broken run")
  await page.getByLabel("Transcript", { exact: true }).fill("Kenji: NOTESBUDDY_TEST_ERROR please summarise this meeting.")
  await page.getByRole("button", { name: "Summarise with NotesBuddy" }).click()
  await expect(page.getByRole("alert").filter({ hasText: "The AI service returned an error (400)" })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible()

  const lucas = await clientAs("lucas")
  const { error } = await lucas.from("meetings").insert({ project_id: projectId, title: "x", source: "paste", transcript: "Lucas: this should not be allowed.", created_by: (await lucas.auth.getUser()).data.user!.id })
  expect(error).not.toBeNull()
})
