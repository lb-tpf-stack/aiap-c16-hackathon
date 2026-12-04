import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"

function loadEnv() {
  try {
    for (const line of readFileSync(".env.local", "utf8").split("\n")) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2]
    }
  } catch {
    // CI provides env vars directly.
  }
}
loadEnv()

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
export const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
export const PASSWORD = "ProddleDemo2026!"

export const USERS = {
  amelia: { email: "amelia@proddle.test", name: "Amelia Clarke", tz: "Europe/London" }, // org owner, Viewer on every project
  marcus: { email: "marcus@proddle.test", name: "Marcus Reed", tz: "America/New_York" }, // Project Manager
  priya: { email: "priya@proddle.test", name: "Priya Nair", tz: "Asia/Kolkata" }, // Business Analyst
  kenji: { email: "kenji@proddle.test", name: "Kenji Watanabe", tz: "Asia/Tokyo" }, // Backend Developer
  lucas: { email: "lucas@proddle.test", name: "Lucas Silva", tz: "America/Sao_Paulo" }, // AI & Frontend Developer
  daniel: { email: "daniel@proddle.test", name: "Daniel Okafor", tz: "Africa/Lagos" }, // Pulse Analytics: Project Manager
  zoe: { email: "zoe@northwind.test", name: "Zoe Hart", tz: "Australia/Sydney" }, // other organisation
} as const

export async function clientAs(user: keyof typeof USERS): Promise<SupabaseClient> {
  const c = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await c.auth.signInWithPassword({ email: USERS[user].email, password: PASSWORD })
  if (error) throw error
  return c
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login")
  await page.getByLabel("Work email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).not.toHaveURL(/\/login/)
}

export async function atlasProjectId(): Promise<string> {
  const c = await clientAs("marcus")
  const { data } = await c.from("projects").select("id").eq("name", "Atlas Launch").single()
  return data!.id as string
}

export function uniqueEmail(prefix: string) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@proddle.test`
}
