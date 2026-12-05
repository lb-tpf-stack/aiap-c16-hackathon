import { LayoutDashboardIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { ChangePasswordForm } from "@/components/common/change-password-form"
import { ProfileSettingsForm } from "@/components/common/profile-settings-form"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getSupabaseServer } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Profile" }

export default async function SettingsPage() {
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")
  const { data: profile } = await supabase.from("profiles").select("display_name, timezone").eq("id", user.id).single()
  const savedTheme = (user.user_metadata?.preferred_theme as string | undefined) ?? null
  return (
    <main className="flex min-h-svh flex-col items-center gap-4 bg-muted/40 p-4 pt-14">
      <div className="flex w-full max-w-md items-center justify-between">
        <Button variant="outline" render={<Link href="/app" />}>
          <LayoutDashboardIcon /> Dashboard
        </Button>
      </div>
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Your profile</CardTitle>
          <CardDescription>{user.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileSettingsForm
            userId={user.id}
            initialName={profile?.display_name ?? ""}
            initialTimezone={profile?.timezone ?? null}
            initialTheme={savedTheme}
          />
        </CardContent>
      </Card>
      {user.email && (
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>Choose a new password of at least 8 characters.</CardDescription>
          </CardHeader>
          <CardContent>
            <ChangePasswordForm email={user.email} />
          </CardContent>
        </Card>
      )}
    </main>
  )
}
