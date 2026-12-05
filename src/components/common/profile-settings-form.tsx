"use client"

import { useRouter } from "next/navigation"

import { ProfileForm } from "@/components/common/profile-form"

/** The Profile page form: name, time zone and colour theme. Saving returns to the dashboard. */
export function ProfileSettingsForm(props: { userId: string; initialName: string; initialTimezone: string | null; initialTheme: string | null }) {
  const router = useRouter()
  return (
    <ProfileForm
      {...props}
      withTheme
      onSaved={() => {
        router.push("/app")
        router.refresh()
      }}
    />
  )
}
