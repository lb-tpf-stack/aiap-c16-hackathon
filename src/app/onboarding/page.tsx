import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { OnboardingFlow } from "@/components/auth/onboarding-flow"
import { pendingInvitePath } from "@/lib/invite-next"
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
  const [{ data: profile, error: profileError }, { data: membership, error: memberError }] = await Promise.all([
    supabase.from("profiles").select("display_name, timezone").eq("id", user.id).maybeSingle(),
    supabase.from("organization_members").select("org_id").eq("user_id", user.id).maybeSingle(),
  ])
  // A failed lookup must not look like "no organisation yet", or an owner is asked to create one again.
  if (profileError || memberError) throw new Error((profileError ?? memberError)!.message)
  if (profile?.timezone && membership) redirect(next ?? "/app")
  // Someone who signed up from an invitation joins that team; they are not asked to create an organisation.
  const invite = !membership && !next ? pendingInvitePath(user) : null
  if (invite && profile?.timezone) redirect(invite)

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <OnboardingFlow
        userId={user.id}
        initialName={profile?.display_name ?? ""}
        hasTimezone={Boolean(profile?.timezone)}
        initialTimezone={profile?.timezone ?? null}
        hasOrg={Boolean(membership)}
        next={next ?? invite}
      />
    </main>
  )
}
