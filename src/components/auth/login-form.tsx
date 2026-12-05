"use client"

import { BellRingIcon, Loader2Icon } from "lucide-react"
import { useRouter, useSearchParams } from "next/navigation"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getSupabaseBrowser } from "@/lib/supabase/client"

type Mode = "signin" | "signup" | "magic"

/**
 * Open sign-up and magic links are switched off for now: those tabs show greyed out and cannot be clicked.
 * Set NEXT_PUBLIC_OPEN_SIGNUP=true (and redeploy) to turn them back on.
 * People who follow an invitation link can still create an account, so invites keep working.
 */
const OPEN_SIGNUP = process.env.NEXT_PUBLIC_OPEN_SIGNUP === "true"

export function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const next = params.get("next") && params.get("next")!.startsWith("/") ? params.get("next")! : "/app"
  const presetEmail = params.get("email") ?? ""
  // An invitation link sends people here with mode=signup and next=/invite/<token>.
  const fromInvite = next.startsWith("/invite/")
  const signupAllowed = OPEN_SIGNUP || fromInvite
  const magicAllowed = OPEN_SIGNUP
  const requested = params.get("mode") as Mode | null
  const initialMode: Mode =
    requested === "signup" && signupAllowed ? "signup" : requested === "magic" && magicAllowed ? "magic" : "signin"
  const [mode, setMode] = useState<Mode>(initialMode)
  const [email, setEmail] = useState(presetEmail)
  const [password, setPassword] = useState("")
  const [name, setName] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(params.get("error"))
  const [info, setInfo] = useState<string | null>(
    params.get("confirmed") ? "Your email is confirmed. Sign in to continue." : null,
  )

  const callback = () => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    const supabase = getSupabaseBrowser()
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        router.replace(next)
        router.refresh()
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          // invite_next lets the app send an invited person back to their invitation after they confirm
          // their email, instead of asking them to create an organisation.
          options: { emailRedirectTo: callback(), data: { display_name: name || undefined, invite_next: fromInvite ? next : undefined } },
        })
        if (error) throw error
        if (data.session) {
          router.replace(next)
          router.refresh()
        } else {
          setInfo("Check your inbox to confirm your email, then come back here to sign in.")
        }
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: callback() } })
        if (error) throw error
        setInfo(`We sent a sign-in link to ${email}. It works once.`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="w-full max-w-sm">
      <CardHeader className="items-center text-center">
        <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <BellRingIcon className="size-5" />
        </div>
        <CardTitle className="text-2xl">Proddle</CardTitle>
        <CardDescription>Clear owners, honest deadlines, across every time zone.</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
          <TabsList className="mb-4 w-full">
            <TabsTrigger value="signin">Sign in</TabsTrigger>
            <TabsTrigger value="signup" disabled={!signupAllowed}>
              Sign up
            </TabsTrigger>
            <TabsTrigger value="magic" disabled={!magicAllowed}>
              Magic link
            </TabsTrigger>
          </TabsList>
          <form onSubmit={submit} className="grid gap-4">
            <TabsContent value="signup" className="grid gap-2">
              <Label htmlFor="name">Your name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ada Lovelace" autoComplete="name" />
            </TabsContent>
            <div className="grid gap-2">
              <Label htmlFor="email">Work email</Label>
              <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </div>
            {mode !== "magic" && (
              <div className="grid gap-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                />
              </div>
            )}
            {!signupAllowed && mode === "signin" && (
              <p className="text-xs text-muted-foreground">New accounts are by invitation only for now. Open the invite link from your email to join.</p>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {info && <p role="status" className="text-sm text-muted-foreground">{info}</p>}
            <Button type="submit" disabled={busy} className="w-full">
              {busy && <Loader2Icon className="animate-spin" />}
              {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Email me a link"}
            </Button>
          </form>
        </Tabs>
      </CardContent>
    </Card>
  )
}
