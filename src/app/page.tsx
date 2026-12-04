import { redirect } from "next/navigation"

import { getSupabaseServer } from "@/lib/supabase/server"

export default async function Home({ searchParams }: PageProps<"/">) {
  // If Supabase falls back to the Site URL after an email confirmation, the sign-in code arrives here.
  // Hand it to the auth callback so the person is signed in instead of being sent back to the login page.
  const sp = await searchParams
  if (typeof sp.code === "string") redirect(`/auth/callback?code=${encodeURIComponent(sp.code)}&next=/app`)

  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  redirect(user ? "/app" : "/login")
}
