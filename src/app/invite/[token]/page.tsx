import type { Metadata } from "next"
import Link from "next/link"

import { AcceptInviteButton } from "@/components/auth/accept-invite-button"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getSupabaseServer } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Invitation" }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data } = UUID.test(token) ? await supabase.rpc("get_invitation", { p_token: token }) : { data: null }
  const inv = Array.isArray(data) ? data[0] : null
  const here = `/invite/${token}`

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        {!inv ? (
          <CardHeader>
            <CardTitle>Invitation not found</CardTitle>
            <CardDescription>The link may be mistyped. Ask the person who invited you to send it again.</CardDescription>
          </CardHeader>
        ) : (
          <>
            <CardHeader>
              <CardTitle>Join {inv.project_name}</CardTitle>
              <CardDescription>
                {inv.invited_by_name ?? "A teammate"} invited <strong>{inv.email}</strong> to <strong>{inv.project_name}</strong> at {inv.org_name} as{" "}
                <strong>{inv.role_name}</strong>.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {inv.status !== "pending" ? (
                <p className="text-sm text-destructive">This invitation is {inv.status}. Ask for a new one.</p>
              ) : !user ? (
                <>
                  <Button render={<Link href={`/login?mode=signup&email=${encodeURIComponent(inv.email)}&next=${encodeURIComponent(here)}`} />}>
                    Create an account to accept
                  </Button>
                  <Button variant="outline" render={<Link href={`/login?email=${encodeURIComponent(inv.email)}&next=${encodeURIComponent(here)}`} />}>
                    I already have an account
                  </Button>
                </>
              ) : user.email?.toLowerCase() !== inv.email.toLowerCase() ? (
                <p className="text-sm text-destructive">
                  You are signed in as {user.email}, but this invitation is for {inv.email}. Sign out and sign in with that email.
                </p>
              ) : (
                <AcceptInviteButton token={token} />
              )}
            </CardContent>
          </>
        )}
      </Card>
    </main>
  )
}
