import { expect, test } from "@playwright/test"

import { atlasProjectId, login, USERS } from "./helpers"

// Browser tests against seeded data (Lumen Labs / Atlas Launch).

test("Project Manager sees the dashboard with blocked summary and team clocks", async ({ page }) => {
  await login(page, USERS.marcus.email)
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]+$/)
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible()
  const attention = page.getByTestId("needs-attention")
  await expect(attention).toContainText("Fix crash on cold start (Android 12)")
  await expect(attention).toContainText("Submit beta build for review")
  await expect(page.getByText("Team time")).toBeVisible()
  await expect(page.getByText("Kenji Watanabe").first()).toBeVisible()
  // Sidebar navigation from dashboard-01
  for (const item of ["My Tasks", "All Tasks", "Objectives & Alignment", "Blocked Items", "Notifications"]) {
    await expect(page.getByRole("link", { name: item })).toBeVisible()
  }
})

test("All Tasks filters by Unassigned, owner and blocked state", async ({ page }) => {
  const pid = await atlasProjectId()
  await login(page, USERS.marcus.email)
  await page.goto(`/p/${pid}/tasks`)
  await expect(page.getByTestId("task-row").first()).toBeVisible()

  await page.getByLabel("Filter by owner").selectOption("unassigned")
  const titles = await page.getByTestId("task-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-task-title")))
  expect(titles.sort()).toEqual(["Crash-free dashboard for leadership", "Fix image cache memory leak", "Right-to-left layout audit"])
  await expect(page.getByTestId("task-row").first().locator("[data-slot=badge]", { hasText: "Unassigned" })).toBeVisible()

  await page.getByLabel("Filter by owner").selectOption("all")
  await page.getByLabel("Filter by blocked state").selectOption("blocked")
  const blocked = await page.getByTestId("task-row").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-task-title")))
  // Explicitly Blocked (cold start) and waiting on open upstream tasks (submit beta). Japanese translation's blocker is done.
  expect(blocked.sort()).toEqual(["Fix crash on cold start (Android 12)", "Submit beta build for review"])
})

test("Done is unavailable while blockers are open, and Blocked asks for a reason", async ({ page }) => {
  const pid = await atlasProjectId()
  await login(page, USERS.marcus.email)
  await page.goto(`/p/${pid}/tasks`)
  const row = page.locator('[data-task-title="Submit beta build for review"]')
  const status = row.getByLabel("Status of Submit beta build for review")
  await expect(status.locator('option[value="done"]')).toBeDisabled()
  await expect(status.locator('option[value="done"]')).toContainText("2 blockers open")
  await expect(row.getByTestId("blocked-flag")).toContainText("2 blockers")

  const row2 = page.locator('[data-task-title="Produce store screenshots for all device sizes"]')
  await row2.getByLabel("Status of Produce store screenshots for all device sizes").selectOption("blocked")
  await page.getByLabel("Blocker reason").fill("Waiting for final app icon from design")
  await page.getByRole("button", { name: "Mark Blocked" }).click()
  await expect(row2.getByTestId("blocked-flag")).toContainText("Blocked")
})

test("drawer shows activity, owner's local due time, and @mention notifies the teammate", async ({ page, browser }) => {
  const pid = await atlasProjectId()
  await login(page, USERS.amelia.email) // London viewer
  await page.goto(`/p/${pid}/tasks`)
  await page.getByRole("button", { name: /Fix crash on cold start/ }).click()
  const drawer = page.getByTestId("task-drawer")
  await expect(drawer).toBeVisible()
  await expect(drawer.getByTestId("blocked-reason")).toContainText("Waiting for symbol upload")
  // Owner is Kenji in Tokyo; viewer is in London, so the drawer shows Kenji's local time too.
  await expect(drawer.getByTestId("owner-local-due")).toContainText("Kenji Watanabe")
  await expect(drawer.getByTestId("owner-local-due")).toContainText(/GMT\+9|JST/)
  await expect(drawer.getByTestId("activity-item").first()).toBeVisible()
  await expect(drawer.getByText("changed status from To Do to Blocked")).toBeVisible()
  await expect(drawer.getByTestId("comment").first()).toContainText("@Priya Nair")

  // @mention autocomplete
  const box = drawer.getByRole("textbox", { name: "Comment" })
  await box.click()
  await box.pressSequentially("Heads up @Pri")
  await expect(page.getByRole("listbox", { name: "Mention suggestions" }).getByRole("option", { name: /Priya Nair/ })).toBeVisible()
  await page.keyboard.press("Enter")
  await box.pressSequentially("please confirm the release branch fix.")
  await drawer.getByRole("button", { name: "Comment" }).click()
  await expect(drawer.getByTestId("comment").last()).toContainText("Heads up @Priya Nair please confirm")

  // Priya gets an in-app notification
  const ctx = await browser.newContext({ timezoneId: "Asia/Kolkata" })
  const p2 = await ctx.newPage()
  await login(p2, USERS.priya.email)
  await p2.goto(`/p/${pid}/notifications`)
  await expect(p2.getByTestId("notification").first()).toContainText("Amelia Clarke")
  await expect(p2.getByTestId("notification").first()).toContainText("mentioned you on")
  await expect(p2.getByTestId("notification").first()).toHaveAttribute("data-unread", "true")
  await ctx.close()
})

test("objective progress updates when a task is completed", async ({ page }) => {
  const pid = await atlasProjectId()
  await login(page, USERS.priya.email)
  await page.goto(`/p/${pid}/objectives`)
  const stability = page.getByTestId("objective-card").filter({ hasText: "Reach 99.9% crash-free sessions" })
  // Seed: 7 tasks under this objective (2 from the NotesBuddy meeting), 1 done -> 14%
  await expect(stability.getByTestId("objective-percent")).toHaveText("14%")
  await page.goto(`/p/${pid}/tasks`)
  await page.locator('[data-task-title="Upload debug symbols in CI"]').getByLabel("Status of Upload debug symbols in CI").selectOption("done")
  await page.goto(`/p/${pid}/objectives`)
  await expect(page.getByTestId("objective-card").filter({ hasText: "Reach 99.9% crash-free sessions" }).getByTestId("objective-percent")).toHaveText("29%")
})

test("the same due date is shown in each viewer's own time zone", async ({ browser }) => {
  const pid = await atlasProjectId()
  const read = async (who: keyof typeof USERS) => {
    const ctx = await browser.newContext({ timezoneId: USERS[who].tz })
    const page = await ctx.newPage()
    await login(page, USERS[who].email)
    await page.goto(`/p/${pid}/tasks`)
    const text = await page.locator('[data-task-title="Japanese translation pass"]').getByTestId("due-badge").innerText()
    await ctx.close()
    return text
  }
  const london = await read("amelia")
  const tokyo = await read("kenji")
  expect(london).not.toEqual(tokyo) // 9 hours apart
})

test("the organisation owner is a Viewer: can read but cannot create or edit tasks", async ({ page }) => {
  const pid = await atlasProjectId()
  await login(page, USERS.amelia.email)
  await page.goto(`/p/${pid}/tasks`)
  await expect(page.getByTestId("task-row").first()).toBeVisible()
  await expect(page.getByRole("button", { name: "New task" })).toHaveCount(0)
  await expect(page.getByLabel("Status of Submit beta build for review")).toBeDisabled()
})

test("the 4-way theme switch changes and remembers the colour theme", async ({ page }) => {
  await page.goto("/login")
  const html = page.locator("html")
  await expect(html).toHaveAttribute("data-theme", "resolve")
  const switcher = page.getByRole("radiogroup", { name: "Colour theme" })
  for (const [label, id] of [["NLAN", "nlan"], ["Zen", "zen"], ["Tokyo Night", "tokyo"], ["ResolveAI", "resolve"]]) {
    await switcher.getByRole("radio", { name: `${label} theme` }).click()
    await expect(html).toHaveAttribute("data-theme", id)
    await expect(switcher.getByRole("radio", { name: `${label} theme` })).toHaveAttribute("aria-checked", "true")
  }
  await switcher.getByRole("radio", { name: "Zen theme" }).click()
  await page.reload()
  await expect(html).toHaveAttribute("data-theme", "zen")
})

test("input fields have a visible border in every theme", async ({ page }) => {
  await page.goto("/login")
  const email = page.getByLabel("Work email")
  for (const label of ["ResolveAI", "NLAN", "Zen", "Tokyo Night"]) {
    await page.getByRole("radio", { name: `${label} theme` }).click()
    const { border, bg, pageBg } = await email.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { border: cs.borderTopColor, bg: cs.backgroundColor, pageBg: getComputedStyle(document.body).backgroundColor }
    })
    expect(border, `${label} border`).not.toBe(pageBg)
    expect(bg, `${label} background`).not.toBe("rgba(0, 0, 0, 0)")
  }
})

test("each dashboard View link lists exactly the tasks its card counts", async ({ page }) => {
  await login(page, USERS.marcus.email)
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]+$/)
  const overview = page.url()
  const cards: { label: string; url: RegExp }[] = [
    { label: "Open tasks", url: /\/tasks\?status=open$/ },
    { label: "Due in 48 hours", url: /\/tasks\?status=open&due=due_soon$/ },
    { label: "Overdue", url: /\/tasks\?status=open&due=overdue$/ },
    { label: "Blocked", url: /\/blocked$/ },
  ]
  for (const c of cards) {
    await page.goto(overview)
    const card = page.getByTestId(`stat-${c.label}`)
    await expect(card.locator("[data-slot=card-title]")).not.toHaveText("–")
    const count = Number(await card.locator("[data-slot=card-title]").innerText())
    await card.getByRole("link", { name: "View" }).click()
    await expect(page).toHaveURL(c.url)
    if (count > 0) await expect(page.getByTestId("task-row").first()).toBeVisible()
    else await expect(page.getByText(/Nothing is blocked|No tasks match/)).toBeVisible()
    await expect(page.getByTestId("task-row")).toHaveCount(count)
  }
})
