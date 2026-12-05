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

test("the seeded meeting's actions were allocated by name or sent to the Project Manager to reallocate", async ({ page }) => {
  const projectId = await atlasProjectId()

  const marcus = await clientAs("marcus")
  const { data: actions } = await marcus
    .from("meeting_actions")
    .select("title, status, allocation, assigned_to, task_id")
    .eq("meeting_id", SEEDED_MEETING)
    .order("position")
  expect(actions!.map((a) => [a.status, a.allocation])).toEqual([
    ["allocated", "named"],
    ["allocated", "reallocate"],
    ["allocated", "named"],
  ])
  expect(actions![0].assigned_to).toBe("33333333-3333-4333-8333-333333333333") // Priya said she would do it
  expect(actions![1].assigned_to).toBe("22222222-2222-4222-8222-222222222222") // no clear role: the Project Manager

  const { data: runbook } = await marcus.from("tasks").select("status, owner_id, needs_reallocation").eq("id", actions![1].task_id).single()
  expect(runbook).toEqual({ status: "backlog", owner_id: "22222222-2222-4222-8222-222222222222", needs_reallocation: true })
  const { data: priyaTask } = await marcus.from("tasks").select("status, needs_reallocation").eq("id", actions![0].task_id).single()
  expect(priyaTask).toEqual({ status: "todo", needs_reallocation: false })

  // There is no approval step any more: the page shows who got each action.
  await login(page, USERS.marcus.email)
  await page.goto(`/p/${projectId}/notes?meeting=${SEEDED_MEETING}`)
  await expect(page.getByTestId("meeting-summary")).toContainText("beta submission")
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0)
  const runbookRow = page.getByTestId("meeting-action").filter({ hasText: "Write a runbook for reading crash reports" })
  await expect(runbookRow).toHaveAttribute("data-allocation", "reallocate")
  await expect(runbookRow.getByTestId("reallocate-badge")).toBeVisible()
  await expect(page.getByTestId("meeting-action").filter({ hasText: "Add release branches to the symbols upload job" })).toContainText("Assigned to Priya Nair")

  // The task drawer shows where the task came from and the Reallocate banner.
  await runbookRow.getByRole("link", { name: "Open task" }).click()
  const drawer = page.getByTestId("task-drawer")
  await expect(drawer.getByTestId("reallocate-banner")).toBeVisible()
  await expect(drawer.getByText(/created this from meeting "Weekly launch sync"/)).toBeVisible()

  // The drawer opens on top of NotesBuddy, and closing it leaves the user there (not on All Tasks).
  await expect(page).toHaveURL(new RegExp(`/p/${projectId}/notes\\?meeting=${SEEDED_MEETING}&task=`))
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/p/${projectId}/notes\\?meeting=${SEEDED_MEETING}$`))
  await expect(page.getByTestId("meeting-summary")).toContainText("beta submission")
  await expect(runbookRow).toBeVisible()

  // The drawer's close button does the same.
  await runbookRow.getByRole("link", { name: "Open task" }).click()
  await expect(drawer).toBeVisible()
  await drawer.getByRole("button", { name: "Close" }).click()
  await expect(drawer).toHaveCount(0)
  await expect(page).toHaveURL(new RegExp(`/p/${projectId}/notes\\?meeting=${SEEDED_MEETING}$`))
})

test("a team member uploads a .vtt transcript; NotesBuddy creates tasks and allocates them by role", async ({ page }) => {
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
  await expect(page.getByText("NotesBuddy created 3 task(s) for the team")).toBeVisible({ timeout: 30_000 })

  const detail = page.getByTestId("meeting-detail")
  await expect(detail.getByTestId("meeting-summary")).toContainText("FAKE-AI summary")
  await expect(detail.getByText("Ship symbols for release branches before the beta.")).toBeVisible()
  await expect(detail.getByTestId("meeting-action").filter({ hasText: "Book a crash triage session" }).getByTestId("reallocate-badge")).toBeVisible()

  const priya = await clientAs("priya")
  const { data: meeting } = await priya.from("meetings").select("id, source, transcript, status").eq("title", "Crash triage").single()
  expect(meeting!.status).toBe("ready")
  expect(meeting!.source).toBe("vtt")
  expect(meeting!.transcript).toBe("Priya Nair: I will add release branches to the symbols job this week.")
  const { data: actions } = await priya
    .from("meeting_actions")
    .select("title, status, needed_role, allocation, assigned_to, suggested_due_at, task_id")
    .eq("meeting_id", meeting!.id)
    .order("position")
  // 2030-01-10 at 17:00 in Priya's time zone (Asia/Kolkata, UTC+5:30)
  expect(new Date(actions![0].suggested_due_at!).toISOString()).toBe("2030-01-10T11:30:00.000Z")
  expect(actions!.map((a) => [a.needed_role, a.allocation, a.assigned_to])).toEqual([
    ["Business Analyst", "named", "33333333-3333-4333-8333-333333333333"], // Priya, named in the meeting
    ["QA/Tester", "reallocate", "22222222-2222-4222-8222-222222222222"], // nobody on Atlas is QA/Tester yet: Marcus, tagged Reallocate
    ["Backend Developer", "role", "44444444-4444-4444-8444-444444444444"], // Kenji is the only Backend Developer
  ])
  expect(actions!.every((a) => a.status === "allocated" && a.task_id)).toBe(true)

  // Kenji now owns the Backend task, ready to start.
  const kenji = await clientAs("kenji")
  const { data: kenjiTask } = await kenji.from("tasks").select("owner_id, status").eq("id", actions![2].task_id).single()
  expect(kenjiTask).toEqual({ owner_id: "44444444-4444-4444-8444-444444444444", status: "todo" })

  // Leave Atlas as it was for the other specs.
  const marcus = await clientAs("marcus")
  const { error: cleanup } = await marcus.from("tasks").delete().in("id", actions!.map((a) => a.task_id))
  expect(cleanup).toBeNull()
})

test("a failed AI call is shown with a retry, and the Viewer cannot add notes", async ({ page }) => {
  const projectId = await atlasProjectId()
  await login(page, USERS.kenji.email)
  await page.goto(`/p/${projectId}/notes`)
  await page.getByRole("button", { name: "Add meeting notes" }).click()
  await page.getByLabel("Meeting title").fill("Broken run")
  await page.getByLabel("Transcript", { exact: true }).fill("Kenji: NOTESBUDDY_TEST_ERROR please summarise this meeting.")
  await page.getByRole("button", { name: "Summarise with NotesBuddy" }).click()
  await expect(page.getByRole("alert").filter({ hasText: "The AI service returned an error (400)" })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible()

  const amelia = await clientAs("amelia")
  const { error } = await amelia.from("meetings").insert({ project_id: projectId, title: "x", source: "paste", transcript: "Amelia: this should not be allowed.", created_by: (await amelia.auth.getUser()).data.user!.id })
  expect(error).not.toBeNull()
})
