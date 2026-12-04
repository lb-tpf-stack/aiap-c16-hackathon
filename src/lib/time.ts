/** Time-zone helpers. All stored timestamps are UTC ISO strings; these format and convert them. */

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  } catch {
    return "UTC"
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function allTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
  const list = intl.supportedValuesOf?.("timeZone") ?? []
  return list.includes("UTC") ? list : ["UTC", ...list]
}

/** e.g. "Fri 4 Dec, 14:30" in the given zone. */
export function formatInZone(iso: string, timeZone: string, opts?: { withZone?: boolean }): string {
  const d = new Date(iso)
  const s = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d)
  return opts?.withZone ? `${s} (${shortZoneName(d, timeZone)})` : s
}

export function shortZoneName(d: Date, timeZone: string): string {
  const part = new Intl.DateTimeFormat("en-GB", { timeZone, timeZoneName: "short" })
    .formatToParts(d)
    .find((p) => p.type === "timeZoneName")
  return part?.value ?? timeZone
}

/** Offset of `timeZone` from UTC at instant `d`, in minutes (e.g. Tokyo = +540). */
export function zoneOffsetMinutes(d: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d)
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"))
  return Math.round((asUtc - d.getTime()) / 60000)
}

/** Convert a wall-clock "YYYY-MM-DDTHH:mm" in `timeZone` to a UTC ISO string. */
export function zonedLocalToUtcIso(local: string, timeZone: string): string {
  const [datePart, timePart = "00:00"] = local.split("T")
  const [y, mo, da] = datePart.split("-").map(Number)
  const [h, mi] = timePart.split(":").map(Number)
  const guess = Date.UTC(y, mo - 1, da, h, mi)
  // Two passes handle DST transitions.
  let ts = guess - zoneOffsetMinutes(new Date(guess), timeZone) * 60000
  ts = guess - zoneOffsetMinutes(new Date(ts), timeZone) * 60000
  return new Date(ts).toISOString()
}

/** Convert a UTC ISO string to "YYYY-MM-DDTHH:mm" wall-clock in `timeZone` (for datetime-local inputs). */
export function utcIsoToZonedLocal(iso: string, timeZone: string): string {
  const d = new Date(iso)
  const shifted = new Date(d.getTime() + zoneOffsetMinutes(d, timeZone) * 60000)
  return shifted.toISOString().slice(0, 16)
}

export type DueState = "overdue" | "due_soon" | "upcoming" | "none" | "done"

export const DUE_SOON_HOURS = 48

export function dueState(dueIso: string | null, isDone: boolean, now: Date = new Date()): DueState {
  if (isDone) return "done"
  if (!dueIso) return "none"
  const diff = new Date(dueIso).getTime() - now.getTime()
  if (diff < 0) return "overdue"
  if (diff <= DUE_SOON_HOURS * 3600 * 1000) return "due_soon"
  return "upcoming"
}

export function relativeFromNow(iso: string, now: Date = new Date()): string {
  const diffMs = new Date(iso).getTime() - now.getTime()
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" })
  const mins = Math.round(diffMs / 60000)
  if (Math.abs(mins) < 60) return rtf.format(mins, "minute")
  const hours = Math.round(mins / 60)
  if (Math.abs(hours) < 48) return rtf.format(hours, "hour")
  return rtf.format(Math.round(hours / 24), "day")
}
