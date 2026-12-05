import { createClient } from "@supabase/supabase-js"
import { expect, test } from "@playwright/test"

import { ANON_KEY, atlasProjectId, clientAs, login, PASSWORD, SUPABASE_URL, uniqueEmail, USERS } from "./helpers"

// Profile page (Dashboard button, colour theme, Save, change password) and the task drawer's Save button.

test("Profile: Dashboard button, theme choice, and Save returns to the dashboard", async ({ page, browser }) => {
  await login(page, USERS.lucas.email)
  await page.goto("/settings")

  // The Dashboard button at the top goes back to the person's dashboard.
  await page.getByRole("link", { name: "Dashboard" }).click()
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]+$/)

  await page.goto("/settings")
  const html = page.locator("html")
  await expect(html).toHaveAttribute("data-theme", "resolve")
  const themes = page.getByRole("radiogroup", { name: "Preferred colour theme" })
  await themes.getByText("NLAN").click()
  // Not applied until Save.
  await expect(html).toHaveAttribute("data-theme", "resolve")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]+$/)
  await expect(html).toHaveAttribute("data-theme", "nlan")

  try {
    // The choice is kept on the account, so a fresh browser gets it at sign-in.
    const other = await browser.newContext()
    const page2 = await other.newPage()
    await page2.goto("/login")
    await expect(page2.locator("html")).toHaveAttribute("data-theme", "resolve")
    await login(page2, USERS.lucas.email)
    await expect(page2.locator("html")).toHaveAttribute("data-theme", "nlan")
    await page2.goto("/settings")
    await expect(page2.getByRole("radio", { name: "NLAN", exact: true })).toBeChecked()
    await other.close()
  } finally {
    // Leave the seeded account as it was for the other tests.
    const c = await clientAs("lucas")
    await c.auth.updateUser({ data: { preferred_theme: null } })
  }
})

test("Profile: changing the password signs the person out to the login screen", async ({ page }) => {
  // A throwaway account, so the seeded passwords stay the same.
  const email = uniqueEmail("pw")
  const anon = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error: signUpError } = await anon.auth.signUp({ email, password: PASSWORD })
  expect(signUpError).toBeNull()

  await login(page, email)
  await page.goto("/settings")
  const form = page.getByRole("form", { name: "Change password" })
  const newPassword = "BrandNewPass2026!"

  await form.getByLabel("Current password").fill(PASSWORD)
  await form.getByLabel("New password", { exact: true }).fill(newPassword)
  await form.getByLabel("Confirm new password").fill("SomethingElse2026!")
  await form.getByRole("button", { name: "Change password" }).click()
  await expect(form.getByRole("alert")).toHaveText("The new passwords do not match.")

  await form.getByLabel("Current password").fill("not-my-password")
  await form.getByLabel("Confirm new password").fill(newPassword)
  await form.getByRole("button", { name: "Change password" }).click()
  await expect(form.getByRole("alert")).toHaveText("Your current password is not correct.")

  await form.getByLabel("Current password").fill(PASSWORD)
  await form.getByRole("button", { name: "Change password" }).click()
  await expect(page).toHaveURL(/\/login/)
  await expect(page.getByText("Password changed. Please sign in with your new password.")).toBeVisible()

  // Signed out: the profile page sends them back to sign in.
  await page.goto("/settings")
  await expect(page).toHaveURL(/\/login/)

  // The old password no longer works; the new one does.
  const old = await anon.auth.signInWithPassword({ email, password: PASSWORD })
  expect(old.error).not.toBeNull()
  await login(page, email, newPassword)
})

test("Task drawer: changes are only applied when Save changes is pressed", async ({ page }) => {
  const pid = await atlasProjectId()
  const title = "Right-to-left layout audit"
  const db = await clientAs("marcus")
  const read = async () => (await db.from("tasks").select("priority, description, title").eq("project_id", pid).eq("title", title).single()).data!
  const before = await read()
  const newPriority = before.priority === "high" ? "medium" : "high"
  const note = `Check Arabic and Hebrew screens ${Date.now()}`

  await login(page, USERS.marcus.email)
  await page.goto(`/p/${pid}/tasks`)
  await page.getByRole("button", { name: title }).click()
  const drawer = page.getByTestId("task-drawer")
  const saveBar = drawer.getByTestId("task-save-bar")
  await expect(saveBar.getByRole("button", { name: "Save changes" })).toBeDisabled()

  await drawer.getByLabel(`Priority of ${title}`).selectOption(newPriority)
  await drawer.getByLabel("Description").fill(note)
  await expect(saveBar).toContainText("You have unsaved changes.")

  // Nothing is saved yet: not in the database, not in the task list.
  await page.waitForTimeout(1000)
  expect(await read()).toEqual(before)
  const row = page.locator(`[data-task-title="${title}"]`)
  await expect(row.getByLabel(`Priority of ${title}`)).toHaveValue(before.priority)

  // Closing with unsaved changes asks first; keep editing.
  await page.keyboard.press("Escape")
  await expect(page.getByRole("alertdialog")).toContainText("Discard unsaved changes?")
  await page.getByRole("button", { name: "Keep editing" }).click()
  await expect(drawer.getByLabel("Description")).toHaveValue(note)

  await saveBar.getByRole("button", { name: "Save changes" }).click()
  await expect(page.getByText("Changes saved")).toBeVisible()
  await expect(saveBar).toContainText("No unsaved changes.")
  await expect.poll(read).toEqual({ ...before, priority: newPriority, description: note })
  await expect(row.getByLabel(`Priority of ${title}`)).toHaveValue(newPriority)

  // Discard throws away unsaved changes.
  await drawer.getByLabel("Task title").fill("A title that should not stick")
  await saveBar.getByRole("button", { name: "Discard" }).click()
  await expect(drawer.getByLabel("Task title")).toHaveValue(title)
  expect((await read()).title).toBe(title)
})
