"use client"

import { Loader2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getSupabaseBrowser } from "@/lib/supabase/client"

export const MIN_PASSWORD_LENGTH = 8

/** Checks a new password before it is sent. Returns the problem to show, or null when it is fine. */
export function passwordProblem(current: string, next: string, confirm: string): string | null {
  if (!current) return "Enter your current password."
  if (next.length < MIN_PASSWORD_LENGTH) return `The new password needs at least ${MIN_PASSWORD_LENGTH} characters.`
  if (next !== confirm) return "The new passwords do not match."
  if (next === current) return "The new password must be different from the current one."
  return null
}

/**
 * Changes the signed-in person's password, then signs them out everywhere and shows the
 * sign-in page so they sign in again with the new password.
 */
export function ChangePasswordForm({ email }: { email: string }) {
  const router = useRouter()
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const problem = passwordProblem(current, next, confirm)
    setError(problem)
    if (problem) return
    setBusy(true)
    const supabase = getSupabaseBrowser()
    // Confirm the current password first, so an unattended signed-in browser cannot change it.
    const check = await supabase.auth.signInWithPassword({ email, password: current })
    if (check.error) {
      setBusy(false)
      setError("Your current password is not correct.")
      return
    }
    const { error: updateError } = await supabase.auth.updateUser({ password: next })
    if (updateError) {
      setBusy(false)
      setError(updateError.message)
      return
    }
    await supabase.auth.signOut({ scope: "global" })
    toast.success("Password changed. Please sign in with your new password.")
    router.replace("/login")
    router.refresh()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" aria-label="Change password">
      <div className="grid gap-2">
        <Label htmlFor="current_password">Current password</Label>
        <Input id="current_password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="new_password">New password</Label>
        <Input id="new_password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm_password">Confirm new password</Label>
        <Input id="confirm_password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <p className="text-xs text-muted-foreground">You will be signed out on every device and asked to sign in again.</p>
      <Button type="submit" variant="outline" disabled={busy}>
        {busy && <Loader2Icon className="animate-spin" />}
        Change password
      </Button>
    </form>
  )
}
