import type { User } from "@supabase/supabase-js"

/** The invitation page a person signed up from, saved on their account at sign-up (see login-form). */
export function pendingInvitePath(user: User): string | null {
  const v = user.user_metadata?.invite_next
  return typeof v === "string" && /^\/invite\/[0-9a-f-]{36}$/i.test(v) ? v : null
}
