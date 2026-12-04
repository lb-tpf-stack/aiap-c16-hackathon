"use client"

import { Loader2Icon, LocateFixedIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { useEffect, useState, useSyncExternalStore } from "react"
import { toast } from "sonner"

import { THEME_PREF_KEY, isThemeId } from "@/components/common/theme-sync"
import { TimezoneSelect } from "@/components/common/timezone-select"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { DEFAULT_THEME, THEMES, type ThemeId } from "@/lib/themes"
import { browserTimeZone, formatInZone } from "@/lib/time"

const subscribe = () => () => {}

export function ProfileForm({
  userId,
  initialName,
  initialTimezone,
  submitLabel = "Save",
  onSaved,
  withTheme = false,
  initialTheme = null,
}: {
  userId: string
  initialName: string
  initialTimezone: string | null
  submitLabel?: string
  onSaved?: () => void
  /** Show the colour theme choice (Profile page). It is saved with the rest of the form. */
  withTheme?: boolean
  /** The theme saved on the person's account, if any. */
  initialTheme?: string | null
}) {
  const [name, setName] = useState(initialName)
  const [tz, setTz] = useState(initialTimezone ?? "UTC")
  const [detected, setDetected] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState<string | null>(null)
  const { theme: activeTheme, setTheme } = useTheme()
  // The active theme is only known in the browser.
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  const [pickedTheme, setPickedTheme] = useState<ThemeId | null>(isThemeId(initialTheme) ? initialTheme : null)
  const shownTheme: ThemeId = pickedTheme ?? (mounted && isThemeId(activeTheme) ? activeTheme : DEFAULT_THEME)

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
    if (error) {
      setBusy(false)
      toast.error(error.message)
      return
    }
    if (withTheme) {
      // Kept on the sign-in account so the choice follows the person to other browsers.
      const res = await getSupabaseBrowser().auth.updateUser({ data: { [THEME_PREF_KEY]: shownTheme } })
      if (res.error) {
        setBusy(false)
        toast.error(res.error.message)
        return
      }
      setTheme(shownTheme)
    }
    setBusy(false)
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
      {withTheme && (
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm leading-none font-medium">Colour theme</legend>
          <div role="radiogroup" aria-label="Preferred colour theme" className="grid grid-cols-2 gap-2">
            {THEMES.map((t) => (
              <label
                key={t.id}
                className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm has-checked:border-primary has-checked:ring-2 has-checked:ring-primary/30 has-focus-visible:ring-2 has-focus-visible:ring-ring"
              >
                <input
                  type="radio"
                  name="preferred_theme"
                  value={t.id}
                  checked={shownTheme === t.id}
                  onChange={() => setPickedTheme(t.id)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className="size-5 shrink-0 rounded-full border border-black/20"
                  style={{ background: `linear-gradient(135deg, ${t.surface} 50%, ${t.swatch} 50%)` }}
                />
                {t.label}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Applied when you press {submitLabel}, and again whenever you sign in.</p>
        </fieldset>
      )}
      <Button type="submit" disabled={busy}>
        {busy && <Loader2Icon className="animate-spin" />}
        {submitLabel}
      </Button>
    </form>
  )
}
