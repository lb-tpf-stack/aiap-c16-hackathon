import { NextResponse, type NextRequest } from "next/server"

import { getSupabaseServer } from "@/lib/supabase/server"

/** OAuth / magic-link PKCE callback: exchanges ?code= for a session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl
  const code = searchParams.get("code")
  const next = safeNext(searchParams.get("next"))
  if (code) {
    const supabase = await getSupabaseServer()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) return NextResponse.redirect(`${origin}${next}`)
    // The email link was opened in a different browser from the one used to sign up (common with mail apps).
    // Supabase has still confirmed the email, so ask the person to sign in, and keep where they were going
    // (for example their invitation), so they are not sent on to "Create your organisation".
    const login = new URL("/login", origin)
    login.searchParams.set("next", next)
    if (/code verifier/i.test(error.message)) login.searchParams.set("confirmed", "1")
    else login.searchParams.set("error", error.message)
    return NextResponse.redirect(login)
  }
  return NextResponse.redirect(`${origin}/login?error=${encodeURIComponent("Missing sign-in code")}`)
}

function safeNext(v: string | null) {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/app"
}
