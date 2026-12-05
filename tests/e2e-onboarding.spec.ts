import { expect, test, type Page } from "@playwright/test"

import { ANON_KEY, SUPABASE_URL, uniqueEmail } from "./helpers"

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

/** Open sign-up is switched off in the UI, so a new organisation owner's account is made through the API. */
async function createAccount(email: string, name: string) {
  const { createClient } = await import("@supabase/supabase-js")
  const c = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } })
  const { error } = await c.auth.signUp({ email, password: PW, options: { data: { display_name: name } } })
  if (error) throw error
}

async function signIn(page: Page, email: string) {
  await page.getByLabel("Work email").fill(email)
  await page.getByLabel("Password").fill(PW)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
}

test("the sign-in window has Sign up and Magic link greyed out and unclickable", async ({ page }) => {
  await page.goto("/login")
  for (const name of ["Sign up", "Magic link"]) {
    const tab = page.getByRole("tab", { name })
    await expect(tab).toBeDisabled()
    await expect(tab).toHaveCSS("opacity", "0.5")
    await tab.click({ force: true })
    await expect(page.getByRole("tab", { name: "Sign in" })).toHaveAttribute("aria-selected", "true")
  }
  // A crafted link cannot open them either.
  await page.goto("/login?mode=signup")
  await expect(page.getByLabel("Your name")).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible()
  await page.goto("/login?mode=magic")
  await expect(page.getByLabel("Password")).toBeVisible()
})

test("a new organisation owner creates the organisation once and is not asked again", async ({ browser }) => {
  const email = uniqueEmail("solo-owner")
  await createAccount(email, "Sam Solo")
  const ctx = await browser.newContext({ timezoneId: "Europe/London" })
  const page = await ctx.newPage()
  await page.goto("/login")
  await signIn(page, email)
  await completeProfile(page, { tz: "Europe/London" })
  // A second tab left on the same step, to submit again later.
  const oldTab = await ctx.newPage()
  await oldTab.goto("/onboarding")
  await expect(oldTab.getByText("Create your organisation")).toBeVisible()

  await page.getByLabel("Organisation name").fill("Solo Co")
  await page.getByRole("button", { name: "Create organisation" }).click()
  await expect(page).toHaveURL(/\/org$/)
  await expect(page.getByRole("heading", { name: "Solo Co" })).toBeVisible()

  // Every way back in lands on the organisation, never on "Create your organisation".
  for (const path of ["/", "/app", "/onboarding"]) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/org$/)
  }

  // Sign out and back in: still the owner of Solo Co.
  await page.goto("/org")
  await page.getByRole("button", { name: "Sign out" }).click()
  await expect(page).toHaveURL(/\/login/)
  await signIn(page, email)
  await expect(page).toHaveURL(/\/org$/)

  // The owner can create a project.
  await page.getByRole("button", { name: "New project" }).click()
  await page.getByLabel("Name").fill("Solo Launch")
  await page.getByRole("button", { name: "Create project" }).click()
  await expect(page.getByTestId("project-card-Solo Launch")).toBeVisible()

  // Submitting the old tab goes to the existing organisation instead of failing or making a second one.
  await oldTab.getByLabel("Organisation name").fill("Solo Co again")
  await oldTab.getByRole("button", { name: "Create organisation" }).click()
  await expect(oldTab).toHaveURL(/\/org$/)
  await expect(oldTab.getByRole("heading", { name: "Solo Co" })).toBeVisible()
  await ctx.close()
})

test("someone who signs up from an invite is sent back to it, not asked to create an organisation", async ({ browser }) => {
  const { createClient } = await import("@supabase/supabase-js")
  const marcus = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } })
  await marcus.auth.signInWithPassword({ email: "marcus@proddle.test", password: "ProddleDemo2026!" })
  const { data: project } = await marcus.from("projects").select("id").eq("name", "Atlas Launch").single()
  const { data: role } = await marcus.from("project_roles").select("id").eq("project_id", project!.id).eq("name", "QA/Tester").single()
  const email = uniqueEmail("invitee")
  const { data: inv, error } = await marcus.rpc("create_invitation", { p_project: project!.id, p_email: email, p_role: role!.id })
  if (error) throw error
  const token = (Array.isArray(inv) ? inv[0] : inv).token as string

  const ctx = await browser.newContext({ timezoneId: "Asia/Singapore" })
  const page = await ctx.newPage()
  await page.goto(`/invite/${token}`)
  await page.getByRole("link", { name: "Create an account to accept" }).click()
  // The invite link opens the sign-up form even though open sign-up is off.
  await expect(page.getByRole("tab", { name: "Sign up" })).toBeEnabled()
  await expect(page.getByRole("tab", { name: "Magic link" })).toBeDisabled()
  await signUp(page, { email, name: "Ivy Invitee", tz: "Asia/Singapore" })
  await expect(page).toHaveURL(new RegExp(`/invite/${token}$`))

  // As if they confirmed their email and came in through the front door instead of the invite.
  await page.goto("/app")
  await completeProfile(page, { tz: "Asia/Singapore" })
  await expect(page).toHaveURL(new RegExp(`/invite/${token}$`))
  await expect(page.getByText("Create your organisation")).toHaveCount(0)
  await page.getByRole("button", { name: "Accept invitation" }).click()
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]+$/)
  await ctx.close()
})

test("a confirmation link that fails to sign in keeps the invitation as the next page", async ({ page }) => {
  const next = "/invite/00000000-0000-0000-0000-000000000000"
  await page.goto(`/auth/callback?code=not-a-real-code&next=${encodeURIComponent(next)}`)
  await expect(page).toHaveURL(/\/login\?/)
  expect(new URL(page.url()).searchParams.get("next")).toBe(next)
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible()
})

test("organisation owner → Project Manager → employee, end to end", async ({ browser }) => {
  const ownerEmail = uniqueEmail("owner")
  const adminEmail = uniqueEmail("admin")
  const devEmail = uniqueEmail("dev")

  // 1. Owner signs up, creates the organisation and a project, invites a Project Manager.
  const ownerCtx = await browser.newContext({ timezoneId: "Europe/London" })
  const owner = await ownerCtx.newPage()
  await createAccount(ownerEmail, "Olivia Owner")
  await owner.goto("/login")
  await signIn(owner, ownerEmail)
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
