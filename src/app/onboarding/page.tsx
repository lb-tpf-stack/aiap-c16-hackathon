import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { OnboardingFlow } from "@/components/auth/onboarding-flow"
import { getSupabaseServer } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Get started" }

export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const sp = await searchParams
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : null
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")
  const { data: profile } = await supabase.from("profiles").select("display_name, timezone").eq("id", user.id).single()
  const { data: membership } = await supabase.from("organization_members").select("org_id").eq("user_id", user.id).maybeSingle()
  if (profile?.timezone && membership) redirect(next ?? "/app")

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <OnboardingFlow
        userId={user.id}
        initialName={profile?.display_name ?? ""}
        hasTimezone={Boolean(profile?.timezone)}
        initialTimezone={profile?.timezone ?? null}
        hasOrg={Boolean(membership)}
        next={next}
      />
    </main>
  )
}
