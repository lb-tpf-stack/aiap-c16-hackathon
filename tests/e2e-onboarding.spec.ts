import { expect, test, type Page } from "@playwright/test"

import { uniqueEmail } from "./helpers"

const PW = "Sup3rSecret!pass"

async function signUp(page: Page, opts: { email: string; name: string; tz: string }) {
  await page.getByRole("tab", { name: "Sign up" }).click()
  await page.getByLabel("Your name").fill(opts.name)
  await page.getByLabel("Work email").fill(opts.email)
  await page.getByLabel("Password").fill(PW)
  await page.getByRole("button", { name: "Create account" }).click()
}

async function completeProfile(page: Page, opts: { tz: string }) {
  // Onboarding: time zone is auto-detected from the browser.
  await expect(page.getByText("Set up your profile")).toBeVisible()
  await expect(page.getByLabel("Your time zone")).toHaveValue(opts.tz)
  await page.getByRole("button", { name: "Continue" }).click()
}

test("organisation owner → Project Manager → employee, end to end", async ({ browser }) => {
  const ownerEmail = uniqueEmail("owner")
  const adminEmail = uniqueEmail("admin")
  const devEmail = uniqueEmail("dev")

  // 1. Owner signs up, creates the organisation and a project, invites a Project Manager.
  const ownerCtx = await browser.newContext({ timezoneId: "Europe/London" })
  const owner = await ownerCtx.newPage()
  await owner.goto("/login")
  await signUp(owner, { email: ownerEmail, name: "Olivia Owner", tz: "Europe/London" })
  await completeProfile(owner, { tz: "Europe/London" })
  await expect(owner.getByText("Create your organisation")).toBeVisible()
  await owner.getByLabel("Organisation name").fill("Test Co")
  await owner.getByRole("button", { name: "Create organisation" }).click()
  await expect(owner).toHaveURL(/\/org$/)
  await owner.getByRole("button", { name: "New project" }).click()
  await owner.getByLabel("Name").fill("Orion")
  await owner.getByRole("button", { name: "Create project" }).click()
  const card = owner.getByTestId("project-card-Orion")
  await expect(card).toBeVisible()
  await card.getByLabel("Invite Project Manager to Orion").fill(adminEmail)
  await card.getByRole("button", { name: "Invite PM" }).click()
  const adminLink = await card.getByTestId("invite-link").inputValue()
  expect(adminLink).toMatch(/\/invite\/[0-9a-f-]{36}$/)
  await expect(card.getByText(adminEmail)).toBeVisible()

  // 2. The invited Project Manager (New York) signs up from the link and accepts.
  const adminCtx = await browser.newContext({ timezoneId: "America/New_York" })
  const admin = await adminCtx.newPage()
  await admin.goto(new URL(adminLink).pathname)
  await expect(admin.getByText("Join Orion")).toBeVisible()
  await expect(admin.getByText("Project Manager")).toBeVisible()
  await admin.getByRole("link", { name: "Create an account to accept" }).click()
  await expect(admin.getByLabel("Work email")).toHaveValue(adminEmail)
  await signUp(admin, { email: adminEmail, name: "Avery Admin", tz: "America/New_York" })
  await admin.getByRole("button", { name: "Accept invitation" }).click()
  await completeProfile(admin, { tz: "America/New_York" })
  await expect(admin).toHaveURL(/\/p\/[0-9a-f-]+$/)
  const projectUrl = admin.url()

  // 3. Project Manager creates a custom role, an objective + milestone, and invites an employee with that role.
  await admin.goto(`${projectUrl}/members`)
  await admin.getByRole("tab", { name: "Roles" }).click()
  await admin.getByRole("button", { name: "New role" }).click()
  await admin.getByLabel("Role name").fill("Designer")
  await admin.getByLabel("Create tasks").check()
  await admin.getByLabel("Edit tasks they own or created").check()
  await admin.getByRole("button", { name: "Save role" }).click()
  await expect(admin.getByTestId("role-row").filter({ hasText: "Designer" })).toBeVisible()

  await admin.getByRole("tab", { name: "Invitations" }).click()
  await admin.getByLabel("Email to invite").fill(devEmail)
  await admin.getByLabel("Role for the invitee").selectOption({ label: "Designer" })
  await admin.getByRole("button", { name: "Send invite" }).click()
  const devInvite = admin.getByTestId("pending-invite").filter({ hasText: devEmail })
  await expect(devInvite).toContainText("Designer")
  const devLink = await devInvite.getByTestId("invite-link").inputValue()

  await admin.goto(`${projectUrl}/objectives`)
  await admin.getByRole("button", { name: "New objective" }).click()
  await admin.getByLabel("Title").fill("Launch v1")
  await admin.getByRole("button", { name: "Create" }).click()
  await expect(admin.getByTestId("objective-card").filter({ hasText: "Launch v1" })).toBeVisible()
  await admin.getByRole("button", { name: "Add milestone" }).click()
  await admin.getByLabel("Title").fill("Design sign-off")
  await admin.getByRole("button", { name: "Create" }).click()
  await expect(admin.getByTestId("milestone-card").filter({ hasText: "Design sign-off" })).toBeVisible()

  // 4. Employee (Tokyo) accepts and creates a task they own.
  const devCtx = await browser.newContext({ timezoneId: "Asia/Tokyo" })
  const dev = await devCtx.newPage()
  await dev.goto(new URL(devLink).pathname)
  await dev.getByRole("link", { name: "Create an account to accept" }).click()
  await signUp(dev, { email: devEmail, name: "Dana Dev", tz: "Asia/Tokyo" })
  await dev.getByRole("button", { name: "Accept invitation" }).click()
  await completeProfile(dev, { tz: "Asia/Tokyo" })
  await expect(dev).toHaveURL(/\/p\/[0-9a-f-]+$/)
  await dev.goto(`${projectUrl}/tasks`)
  await dev.getByRole("button", { name: "New task" }).first().click()
  await dev.getByLabel("Title").fill("Draft onboarding screens")
  await dev.getByLabel("Milestone").selectOption({ label: "Design sign-off" })
  await dev.getByRole("button", { name: "Create task" }).click()
  const row = dev.locator('[data-task-title="Draft onboarding screens"]')
  await expect(row).toBeVisible()
  await expect(row.getByLabel("Owner of Draft onboarding screens")).toHaveValue(/.+/)

  // 5. Admin sees the new task live (Realtime) and progress shows 0% for the objective.
  await admin.goto(`${projectUrl}/tasks`)
  await expect(admin.locator('[data-task-title="Draft onboarding screens"]')).toBeVisible()
  await admin.goto(`${projectUrl}/objectives`)
  await expect(admin.getByTestId("objective-card").filter({ hasText: "Launch v1" }).getByTestId("objective-percent")).toHaveText("0%")

  await Promise.all([ownerCtx.close(), adminCtx.close(), devCtx.close()])
})

test("an invitation cannot be accepted by a different email address", async ({ browser }) => {
  // Uses the seeded pending invitation for nadia@proddle.test; Kenji is signed in instead.
  const ctx = await browser.newContext()
  const page = await ctx.newPage()
  await page.goto("/login")
  await page.getByLabel("Work email").fill("kenji@proddle.test")
  await page.getByLabel("Password").fill("ProddleDemo2026!")
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
  const { createClient } = await import("@supabase/supabase-js")
  const { SUPABASE_URL, ANON_KEY } = await import("./helpers")
  const marcus = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } })
  await marcus.auth.signInWithPassword({ email: "marcus@proddle.test", password: "ProddleDemo2026!" })
  const { data } = await marcus.from("invitations").select("token").eq("email", "nadia@proddle.test").single()
  await page.goto(`/invite/${data!.token}`)
  await expect(page.getByText("this invitation is for nadia@proddle.test")).toBeVisible()
  await expect(page.getByRole("button", { name: "Accept invitation" })).toHaveCount(0)
  await ctx.close()
})
