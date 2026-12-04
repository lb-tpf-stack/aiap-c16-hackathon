import { execSync } from "node:child_process"

/** Reset the local database to migrations + seed so every run starts from the same state. */
export default function globalSetup() {
  if (process.env.E2E_SKIP_DB_RESET) return
  execSync("npx supabase db reset", { stdio: "inherit" })
}
