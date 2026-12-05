import Link from "next/link"
import { redirect } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { pendingInvitePath } from "@/lib/invite-next"
import { getSupabaseServer } from "@/lib/supabase/server"

/** Sends each person to the right place after sign-in. */
export default async function AppHome() {
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")

  const [{ data: profile, error: profileError }, { data: membership, error: memberError }] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).maybeSingle(),
    supabase.from("organization_members").select("org_id, role").eq("user_id", user.id).maybeSingle(),
  ])
  if (profileError || memberError) throw new Error((profileError ?? memberError)!.message)
  if (!membership && profile?.timezone && pendingInvitePath(user)) redirect(pendingInvitePath(user)!)
  if (!profile?.timezone || !membership) redirect("/onboarding")
  if (membership.role === "owner") redirect("/org")

  const { data: projects } = await supabase.from("project_members").select("project_id, added_at").eq("user_id", user.id).order("added_at")
  if (projects?.length) redirect(`/p/${projects[0].project_id}`)

  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>No projects yet</CardTitle>
          <CardDescription>
            You are in an organisation but not on any project. Ask your Project Manager to invite you, then open the link in the email.
          </CardDescription>
          <form action="/auth/signout" method="post" className="pt-2">
            <Button variant="outline" type="submit">Sign out</Button>
          </form>
          <Link href="/settings" className="text-sm text-primary underline-offset-4 hover:underline">Profile settings</Link>
        </CardHeader>
      </Card>
    </main>
  )
}
