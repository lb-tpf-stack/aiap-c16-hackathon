"use client"

import * as React from "react"
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

// A date + time picker with an explicit Save button.
//
// The value is the same wall-clock string a native <input type="datetime-local">
// uses ("YYYY-MM-DDTHH:mm", or "" for no value), so every caller keeps its
// existing time zone conversion. Picking a day, hour or minute only changes a
// draft inside the popup: Save commits it and closes the popup, while Cancel,
// Escape or clicking outside closes it and keeps the old value.

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"]
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const MINUTES = Array.from({ length: 60 }, (_, i) => i)

const pad = (n: number) => String(n).padStart(2, "0")

type Parts = { y: number; m: number; d: number; hh: number; mm: number }

function parse(value: string): Parts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(value)
  if (!match) return null
  return {
    y: Number(match[1]),
    m: Number(match[2]) - 1,
    d: Number(match[3]),
    hh: Number(match[4] ?? 0),
    mm: Number(match[5] ?? 0),
  }
}

function format(p: Parts): string {
  return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}T${pad(p.hh)}:${pad(p.mm)}`
}

function todayParts(): { y: number; m: number; d: number } {
  // Browser-local "today", which is what the native datetime-local "Today" link used.
  const now = new Date()
  return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() }
}

function display(value: string): string {
  const p = parse(value)
  if (!p) return ""
  // Format the wall-clock parts as-is (UTC in, UTC out), so no zone shift happens here.
  const d = new Date(Date.UTC(p.y, p.m, p.d, p.hh, p.mm))
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d)
}

/** Monday-first 6x7 grid of dates covering the given month. */
function monthGrid(y: number, m: number) {
  const first = new Date(Date.UTC(y, m, 1))
  const lead = (first.getUTCDay() + 6) % 7
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(Date.UTC(y, m, 1 - lead + i))
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), inMonth: d.getUTCMonth() === m }
  })
}

export type DateTimePickerProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
  placeholder?: string
  "aria-label"?: string
}

export function DateTimePicker({
  id,
  value,
  onChange,
  disabled,
  className,
  placeholder = "Pick a date and time",
  "aria-label": ariaLabel,
}: DateTimePickerProps) {
  const [open, setOpen] = React.useState(false)
  const [draft, setDraft] = React.useState<Parts | null>(null)
  const [view, setView] = React.useState(() => {
    const p = parse(value) ?? { ...todayParts() }
    return { y: p.y, m: p.m }
  })

  function handleOpenChange(next: boolean) {
    if (next) {
      // Start every visit from the saved value, so an unsaved draft never leaks back in.
      const p = parse(value)
      setDraft(p)
      const anchor = p ?? todayParts()
      setView({ y: anchor.y, m: anchor.m })
    }
    setOpen(next)
  }

  function pickDay(y: number, m: number, d: number) {
    setDraft((prev) => ({ y, m, d, hh: prev?.hh ?? 0, mm: prev?.mm ?? 0 }))
    setView({ y, m })
  }

  function setTime(part: "hh" | "mm", n: number) {
    setDraft((prev) => {
      const base = prev ?? { ...todayParts(), hh: 0, mm: 0 }
      if (!prev) setView({ y: base.y, m: base.m })
      return { ...base, [part]: n }
    })
  }

  function save() {
    onChange(draft ? format(draft) : "")
    setOpen(false)
  }

  const today = todayParts()
  const monthLabel = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(view.y, view.m, 1)),
  )
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(view.y, view.m + delta, 1))
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() })
  }
  const shown = display(value)

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        id={id}
        disabled={disabled}
        aria-label={ariaLabel}
        data-value={value}
        render={
          <Button
            type="button"
            variant="outline"
            className={cn("justify-start font-normal", !shown && "text-muted-foreground", className)}
          />
        }
      >
        <CalendarIcon />
        {shown || placeholder}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-3 p-3" data-testid="date-time-picker">
        <div className="flex gap-3">
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium" aria-live="polite">
                {monthLabel}
              </span>
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => shift(-1)}>
                  <ChevronLeftIcon />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => shift(1)}>
                  <ChevronRightIcon />
                </Button>
              </div>
            </div>
            <div role="grid" aria-label={monthLabel} className="grid grid-cols-7 gap-0.5 text-center">
              {WEEKDAYS.map((w, i) => (
                <span key={i} className="py-1 text-xs text-muted-foreground" aria-hidden="true">
                  {w}
                </span>
              ))}
              {monthGrid(view.y, view.m).map((c) => {
                const selected = draft && draft.y === c.y && draft.m === c.m && draft.d === c.d
                const isToday = today.y === c.y && today.m === c.m && today.d === c.d
                const label = new Intl.DateTimeFormat(undefined, {
                  timeZone: "UTC",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(new Date(Date.UTC(c.y, c.m, c.d)))
                return (
                  <button
                    key={`${c.y}-${c.m}-${c.d}`}
                    type="button"
                    aria-label={label}
                    aria-pressed={!!selected}
                    data-date={`${c.y}-${pad(c.m + 1)}-${pad(c.d)}`}
                    onClick={() => pickDay(c.y, c.m, c.d)}
                    className={cn(
                      "size-8 rounded-md text-sm tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                      !c.inMonth && "text-muted-foreground",
                      isToday && !selected && "ring-1 ring-border",
                      selected && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                    )}
                  >
                    {c.d}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="flex gap-1">
            <TimeColumn label="Hour" values={HOURS} selected={draft?.hh} onPick={(n) => setTime("hh", n)} />
            <TimeColumn label="Minute" values={MINUTES} selected={draft?.mm} onPick={(n) => setTime("mm", n)} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Clear
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => pickDay(today.y, today.m, today.d)}
            >
              Today
            </Button>
          </div>
          <div className="flex gap-1">
            <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="button" size="sm" onClick={save}>
              Save
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

function TimeColumn({
  label,
  values,
  selected,
  onPick,
}: {
  label: string
  values: number[]
  selected: number | undefined
  onPick: (n: number) => void
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    // Keep the chosen hour/minute in view when the popup opens.
    const el = ref.current?.querySelector<HTMLElement>("[aria-selected='true']")
    el?.scrollIntoView({ block: "center" })
  }, [selected])
  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      className="flex h-64 w-12 flex-col gap-0.5 overflow-y-auto pr-0.5"
    >
      {values.map((n) => (
        <button
          key={n}
          type="button"
          role="option"
          aria-selected={selected === n}
          onClick={() => onPick(n)}
          className={cn(
            "shrink-0 rounded-md py-1 text-sm tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            selected === n && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
          )}
        >
          {pad(n)}
        </button>
      ))}
    </div>
  )
}
