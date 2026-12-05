import { expect, test } from "@playwright/test"

import { utcIsoToZonedLocal } from "../src/lib/time"
import { atlasProjectId, clientAs, login, USERS } from "./helpers"

// Every date/time field uses one picker: choices are a draft until Save is pressed.
// Cancel, Escape or clicking outside closes it and keeps the old value.

/** YYYY-MM-DD for the 15th, `ahead` months after today's month in the browser's zone. */
function fifteenth(ahead: number) {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date()).split("-").map(Number)
  const d = new Date(Date.UTC(y, m - 1 + ahead, 15))
  return d.toISOString().slice(0, 10)
}

test("Task drawer due date: Save commits the picked date and time; Cancel, Escape and outside clicks keep the old value", async ({ page }) => {
  const pid = await atlasProjectId()
  const title = "Crash-free dashboard for leadership"
  const db = await clientAs("marcus")
  const read = async () => (await db.from("tasks").select("due_at").eq("project_id", pid).eq("title", title).single()).data!
  expect((await read()).due_at).toBeNull()

  await login(page, USERS.marcus.email)
  await page.goto(`/p/${pid}/tasks`)
  await page.getByRole("button", { name: title }).click()
  const drawer = page.getByTestId("task-drawer")
  const field = drawer.locator("#td_due")
  const picker = page.getByTestId("date-time-picker")
  const saveBar = drawer.getByTestId("task-save-bar")
  await expect(field).toHaveAttribute("data-value", "")

  const day = fifteenth(2)
  const pick = async () => {
    await field.click()
    await expect(picker).toBeVisible()
    await picker.getByRole("button", { name: "Next month" }).click()
    await picker.getByRole("button", { name: "Next month" }).click()
    await picker.locator(`[data-date="${day}"]`).click()
    await picker.getByRole("listbox", { name: "Hour" }).getByRole("option", { name: "14" }).click()
    await picker.getByRole("listbox", { name: "Minute" }).getByRole("option", { name: "30" }).click()
  }

  // Cancel keeps the old (empty) value.
  await pick()
  await picker.getByRole("button", { name: "Cancel" }).click()
  await expect(picker).toBeHidden()
  await expect(field).toHaveAttribute("data-value", "")

  // Escape closes only the picker (no "discard changes" prompt) and keeps the old value.
  await pick()
  await page.keyboard.press("Escape")
  await expect(picker).toBeHidden()
  await expect(page.getByRole("alertdialog")).toHaveCount(0)
  await expect(drawer).toBeVisible()
  await expect(field).toHaveAttribute("data-value", "")

  // Clicking outside keeps the old value too.
  await pick()
  await drawer.getByLabel("Description").click()
  await expect(picker).toBeHidden()
  await expect(field).toHaveAttribute("data-value", "")
  await expect(saveBar).toContainText("No unsaved changes.")

  // Save commits the date and time and closes the picker.
  await pick()
  await picker.getByRole("button", { name: "Save", exact: true }).click()
  await expect(picker).toBeHidden()
  await expect(field).toHaveAttribute("data-value", `${day}T14:30`)
  await expect(saveBar).toContainText("You have unsaved changes.")

  // The drawer's own Save changes stores it, in the viewer's profile time zone as before.
  await saveBar.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText("Changes saved")).toBeVisible()
  await expect.poll(async () => {
    const due = (await read()).due_at
    return due ? utcIsoToZonedLocal(due, USERS.marcus.tz) : null
  }).toBe(`${day}T14:30`)

  // Clear + Save removes the date again.
  await field.click()
  await picker.getByRole("button", { name: "Clear" }).click()
  await picker.getByRole("button", { name: "Save", exact: true }).click()
  await expect(field).toHaveAttribute("data-value", "")
  await saveBar.getByRole("button", { name: "Save changes" }).click()
  await expect.poll(async () => (await read()).due_at).toBeNull()
})

test("New objective dialog: Today + Save fills the target date; closing the picker does not close the dialog", async ({ page }) => {
  const pid = await atlasProjectId()
  await login(page, USERS.marcus.email)
  await page.goto(`/p/${pid}/objectives`)
  await page.getByRole("button", { name: "New objective" }).click()
  const dialog = page.getByRole("dialog", { name: "New objective" })
  const field = dialog.locator("#g_due")
  const picker = page.getByTestId("date-time-picker")
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date())

  await field.click()
  await picker.getByRole("button", { name: "Today" }).click()
  await picker.getByRole("listbox", { name: "Hour" }).getByRole("option", { name: "09" }).click()
  await page.keyboard.press("Escape")
  await expect(picker).toBeHidden()
  await expect(dialog).toBeVisible()
  await expect(field).toHaveAttribute("data-value", "")

  await field.click()
  await picker.getByRole("button", { name: "Today" }).click()
  await picker.getByRole("listbox", { name: "Hour" }).getByRole("option", { name: "09" }).click()
  await picker.getByRole("button", { name: "Save", exact: true }).click()
  await expect(picker).toBeHidden()
  await expect(dialog).toBeVisible()
  await expect(field).toHaveAttribute("data-value", `${today}T09:00`)
})
