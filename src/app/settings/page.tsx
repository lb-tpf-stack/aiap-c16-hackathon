import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { ProfileForm } from "@/components/common/profile-form"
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
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Your profile</CardTitle>
          <CardDescription>{user.email}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ProfileForm userId={user.id} initialName={profile?.display_name ?? ""} initialTimezone={profile?.timezone ?? null} />
          <Link href="/app" className="text-center text-sm text-primary underline-offset-4 hover:underline">
            Back to Proddle
          </Link>
        </CardContent>
      </Card>
    </main>
  )
}
