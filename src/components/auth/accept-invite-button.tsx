"use client"

import { Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { getSupabaseBrowser } from "@/lib/supabase/client"

export function AcceptInviteButton({ token }: { token: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function accept() {
    setBusy(true)
    const supabase = getSupabaseBrowser()
    const { data: projectId, error } = await supabase.rpc("accept_invitation", { p_token: token })
    if (error) {
      setBusy(false)
      return toast.error(error.message)
    }
    toast.success("You're in")
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { data: profile } = await supabase.from("profiles").select("timezone").eq("id", user!.id).single()
    router.replace(profile?.timezone ? `/p/${projectId}` : `/onboarding?next=${encodeURIComponent(`/p/${projectId}`)}`)
    router.refresh()
  }
  return (
    <Button onClick={accept} disabled={busy}>
      {busy && <Loader2Icon className="animate-spin" />}
      Accept invitation
    </Button>
  )
}
