"use client"

import { Loader2Icon, LocateFixedIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { TimezoneSelect } from "@/components/common/timezone-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { browserTimeZone, formatInZone } from "@/lib/time"

export function ProfileForm({
  userId,
  initialName,
  initialTimezone,
  submitLabel = "Save",
  onSaved,
}: {
  userId: string
  initialName: string
  initialTimezone: string | null
  submitLabel?: string
  onSaved?: () => void
}) {
  const [name, setName] = useState(initialName)
  const [tz, setTz] = useState(initialTimezone ?? "UTC")
  const [detected, setDetected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState<string | null>(null)

  useEffect(() => {
    const d = browserTimeZone()
    // Detect only on the client, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDetected(d)
    if (!initialTimezone) setTz(d)
  }, [initialTimezone])

  useEffect(() => {
    const tick = () => setNow(formatInZone(new Date().toISOString(), tz, { withZone: true }))
    tick()
    const id = setInterval(tick, 30000)
    return () => clearInterval(id)
  }, [tz])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { error } = await getSupabaseBrowser()
      .from("profiles")
      .update({ display_name: name.trim() || null, timezone: tz })
      .eq("id", userId)
    setBusy(false)
    if (error) {
      toast.error(error.message)
      return
    }
    toast.success("Profile saved")
    onSaved?.()
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="display_name">Display name</Label>
        <Input id="display_name" required value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="timezone">Your time zone</Label>
        <TimezoneSelect id="timezone" value={tz} onChange={setTz} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{now ? `Your local time: ${now}` : " "}</span>
          {detected && detected !== tz && (
            <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setTz(detected)}>
              <LocateFixedIcon /> Use detected ({detected})
            </Button>
          )}
        </div>
      </div>
      <Button type="submit" disabled={busy}>
        {busy && <Loader2Icon className="animate-spin" />}
        {submitLabel}
      </Button>
    </form>
  )
}
