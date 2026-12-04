import { createBrowserClient } from "@supabase/ssr"

import { supabaseAnonKey, supabaseUrl } from "@/lib/env"

let client: ReturnType<typeof createBrowserClient> | undefined

/** Browser Supabase client (one per tab). Row-Level Security applies. */
export function getSupabaseBrowser() {
  if (!client) client = createBrowserClient(supabaseUrl(), supabaseAnonKey())
  return client
}
