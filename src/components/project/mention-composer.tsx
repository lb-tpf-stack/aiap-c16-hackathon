"use client"

import { Loader2Icon, SendIcon } from "lucide-react"
import { useLayoutEffect, useMemo, useRef, useState } from "react"

import { useProject } from "@/components/project/project-context"
import { UserAvatar } from "@/components/project/user-avatar"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

/**
 * Comment box with @mention autocomplete. Typing "@" followed by letters lists matching
 * project members; picking one inserts "@Display Name" and records a structured mention.
 */
export function MentionComposer({
  placeholder = "Write a comment. Type @ to mention someone.",
  onSubmit,
  autoFocus,
}: {
  placeholder?: string
  onSubmit: (body: string, mentionIds: string[]) => Promise<boolean>
  autoFocus?: boolean
}) {
  const { members, me } = useProject()
  const [body, setBody] = useState("")
  const [mentioned, setMentioned] = useState<Map<string, string>>(new Map()) // id -> display name
  const [query, setQuery] = useState<string | null>(null)
  const [highlight, setHighlight] = useState(0)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)
  const [pendingCaret, setPendingCaret] = useState<number | null>(null)

  // Place the caret right after an inserted mention, in the same commit as the text change,
  // so fast typing continues after the name.
  useLayoutEffect(() => {
    if (pendingCaret === null || !ref.current) return
    ref.current.focus()
    ref.current.setSelectionRange(pendingCaret, pendingCaret)
    setPendingCaret(null)
  }, [pendingCaret])

  const people = members.filter((m) => m.role || m.isOrgOwner)
  const suggestions = useMemo(() => {
    if (query === null) return []
    const q = query.toLowerCase()
    return people
      .filter((m) => m.id !== me.id)
      .filter((m) => (m.display_name || m.email).toLowerCase().includes(q) || m.email.toLowerCase().startsWith(q))
      .slice(0, 6)
  }, [query, people, me.id])

  function detect(value: string, caret: number) {
    const upto = value.slice(0, caret)
    const m = /(^|\s)@([\p{L}\p{N}._-]{0,30})$/u.exec(upto)
    setQuery(m ? m[2] : null)
    setHighlight(0)
  }

  function pick(id: string) {
    const person = people.find((p) => p.id === id)
    const el = ref.current
    if (!person || !el) return
    const name = person.display_name || person.email
    const caret = el.selectionStart
    const before = body.slice(0, caret).replace(/@([\p{L}\p{N}._-]{0,30})$/u, `@${name} `)
    const next = before + body.slice(caret)
    setBody(next)
    setMentioned((prev) => new Map(prev).set(person.id, name))
    setQuery(null)
    setPendingCaret(before.length)
  }

  async function submit() {
    const text = body.trim()
    if (!text) return
    const ids = Array.from(mentioned.entries())
      .filter(([, name]) => text.includes(`@${name}`))
      .map(([id]) => id)
    setBusy(true)
    const ok = await onSubmit(text, ids)
    setBusy(false)
    if (ok) {
      setBody("")
      setMentioned(new Map())
    }
  }

  return (
    <div className="relative grid gap-2">
      <Textarea
        ref={ref}
        aria-label="Comment"
        autoFocus={autoFocus}
        value={body}
        placeholder={placeholder}
        className="min-h-20"
        onChange={(e) => {
          setBody(e.target.value)
          detect(e.target.value, e.target.selectionStart)
        }}
        onKeyDown={(e) => {
          if (suggestions.length) {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setHighlight((h) => (h + 1) % suggestions.length)
              return
            }
            if (e.key === "ArrowUp") {
              e.preventDefault()
              setHighlight((h) => (h - 1 + suggestions.length) % suggestions.length)
              return
            }
            if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault()
              pick(suggestions[highlight]!.id)
              return
            }
            if (e.key === "Escape") {
              setQuery(null)
              return
            }
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault()
            void submit()
          }
        }}
      />
      {suggestions.length > 0 && (
        <ul role="listbox" aria-label="Mention suggestions" className="absolute top-full left-0 z-50 mt-1 w-64 overflow-hidden rounded-md border bg-popover p-1 shadow-md">
          {suggestions.map((m, i) => (
            <li
              key={m.id}
              role="option"
              aria-selected={i === highlight}
              className={cn("flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm", i === highlight && "bg-accent text-accent-foreground")}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(m.id)
              }}
            >
              <UserAvatar name={m.display_name || m.email} />
              <span className="truncate">{m.display_name || m.email}</span>
              <span className="ml-auto truncate text-xs text-muted-foreground">{m.timezone?.split("/").pop()?.replace(/_/g, " ")}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Ctrl/Cmd + Enter to send</span>
        <Button size="sm" onClick={() => void submit()} disabled={busy || !body.trim()}>
          {busy ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
          Comment
        </Button>
      </div>
    </div>
  )
}
