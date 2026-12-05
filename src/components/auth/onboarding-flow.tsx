"use client"

import { Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { ProfileForm } from "@/components/common/profile-form"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getSupabaseBrowser } from "@/lib/supabase/client"

export function OnboardingFlow(props: {
  userId: string
  initialName: string
  hasTimezone: boolean
  initialTimezone: string | null
  hasOrg: boolean
  next: string | null
}) {
  const router = useRouter()
  const [step, setStep] = useState<"profile" | "org">(props.hasTimezone ? "org" : "profile")
  const [orgName, setOrgName] = useState("")
  const [busy, setBusy] = useState(false)

  function afterProfile() {
    if (props.hasOrg || props.next) {
      router.replace(props.next ?? "/app")
      router.refresh()
    } else setStep("org")
  }

  async function createOrg(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const supabase = getSupabaseBrowser()
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session) {
      setBusy(false)
      toast.error("Your session has ended. Please sign in again.")
      router.replace("/login?next=/onboarding")
      return
    }
    const { error } = await supabase.rpc("create_organization", { p_name: orgName })
    if (error && !/already belong to an organisation/i.test(error.message)) {
      setBusy(false)
      return toast.error(error.message)
    }
    // Created now, or by an earlier click: either way the owner's organisation exists, so go to it.
    toast.success(error ? "You already have an organisation" : "Organisation created")
    router.replace("/org")
    router.refresh()
  }

  return (
    <Card className="w-full max-w-md">
      {step === "profile" ? (
        <>
          <CardHeader>
            <CardTitle>Set up your profile</CardTitle>
            <CardDescription>
              Teammates see due dates in your local time, so pick the time zone you work in. We detected it from your browser.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm userId={props.userId} initialName={props.initialName} initialTimezone={props.initialTimezone} submitLabel="Continue" onSaved={afterProfile} />
          </CardContent>
        </>
      ) : (
        <>
          <CardHeader>
            <CardTitle>Create your organisation</CardTitle>
            <CardDescription>
              You will be its owner. Next you create projects and invite a Project Manager for each one. Joining an existing team instead? Open the invite link from your email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createOrg} className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="org_name">Organisation name</Label>
                <Input id="org_name" required value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Acme Ltd" />
              </div>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2Icon className="animate-spin" />}
                Create organisation
              </Button>
            </form>
          </CardContent>
        </>
      )}
    </Card>
  )
}
