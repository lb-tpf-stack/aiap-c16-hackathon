import "server-only"

import { createClient } from "@supabase/supabase-js"

import { supabaseUrl } from "@/lib/env"

/**
 * Service-role client. Bypasses Row-Level Security, so it is only used on the server
 * for email delivery bookkeeping. Returns null when the key is not configured.
 */
export function getSupabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return null
  return createClient(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } })
}
