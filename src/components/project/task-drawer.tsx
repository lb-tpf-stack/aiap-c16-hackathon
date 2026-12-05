"use client"

import { CornerDownRightIcon, Link2OffIcon, Loader2Icon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js"

import { deliverPendingEmails } from "@/app/actions"
import { BlockedFlag, DueBadge, ReallocateBadge, StatusBadge } from "@/components/project/badges"
import { OwnerSelect, PrioritySelect, StatusSelect } from "@/components/project/inline-selects"
import { MentionComposer } from "@/components/project/mention-composer"
import { friendlyError, useProject } from "@/components/project/project-context"
import { UserAvatar } from "@/components/project/user-avatar"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { formatInZone, relativeFromNow, utcIsoToZonedLocal, zonedLocalToUtcIso } from "@/lib/time"
import { priorityLabel, statusLabel, type Task, type TaskActivity, type TaskComment, type TaskPriority, type TaskStatus } from "@/lib/types"

/** Task fields the drawer edits. Changes are held here until the person presses Save. */
type Edits = Partial<Pick<Task, "title" | "description" | "status" | "blocked_reason" | "owner_id" | "priority" | "milestone_id" | "needs_reallocation">> & {
  /** The due date as typed, in the viewer's time zone ("" clears it). */
  dueLocal?: string
}

/** The fields of edits that differ from the saved task, ready for updateTask. */
export function editsToPatch(task: Task, edits: Edits, viewerTz: string): Partial<Task> {
  const patch: Partial<Task> = {}
  const { dueLocal, ...fields } = edits
  for (const [k, v] of Object.entries(fields) as [keyof typeof fields, unknown][]) {
    const value = k === "title" ? String(v).trim() : k === "description" ? String(v ?? "") || null : v
    const saved = k === "description" ? task.description || null : task[k]
    if (value !== saved) (patch as Record<string, unknown>)[k] = value
  }
  if (dueLocal !== undefined) {
    const due = dueLocal ? zonedLocalToUtcIso(dueLocal, viewerTz) : null
    if (due !== task.due_at) patch.due_at = due
  }
  // The blocker reason only goes with a move to Blocked.
  if (patch.blocked_reason !== undefined && (patch.status ?? task.status) !== "blocked") delete patch.blocked_reason
  return patch
}

export function TaskDrawer({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { tasks } = useProject()
  const task = tasks.find((t) => t.id === taskId) ?? null
  const dirtyRef = useRef(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty
  }, [])
  const requestClose = () => {
    if (dirtyRef.current) setConfirmDiscard(true)
    else onClose()
  }
  return (
    <>
      <Sheet open={Boolean(taskId)} onOpenChange={(o) => !o && requestClose()}>
        <SheetContent side="right" className="w-full gap-0 overflow-x-hidden overflow-y-auto p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl" data-testid="task-drawer">
          {task ? (
            <TaskDetail key={task.id} task={task} onClose={onClose} onDirtyChange={setDirty} />
          ) : (
            <SheetHeader>
              <SheetTitle>Task</SheetTitle>
              <SheetDescription>{taskId ? "Loading, or this task is not in this project." : ""}</SheetDescription>
            </SheetHeader>
          )}
        </SheetContent>
      </Sheet>
      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>You changed this task but did not save. Closing now throws those changes away.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirmDiscard(false)
                dirtyRef.current = false
                onClose()
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function TaskDetail({ task, onClose, onDirtyChange }: { task: Task; onClose: () => void; onDirtyChange: (dirty: boolean) => void }) {
  const p = useProject()
  const { viewerTz, memberById, updateTask, canEditTask, can, me, tasks, deps, objectives, milestones, addDependency, removeDependency, deleteTask } = p
  const supabase = getSupabaseBrowser()
  const editable = canEditTask(task)
  // Only the fields the person touched are held, so a teammate's live change to another field is not overwritten.
  const [edits, setEdits] = useState<Edits>({})
  const [addBlockers, setAddBlockers] = useState<string[]>([])
  const [removeBlockers, setRemoveBlockers] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const edit = (patch: Edits) => setEdits((prev) => ({ ...prev, ...patch }))
  const draft = <K extends keyof Edits & keyof Task>(k: K): Task[K] => (edits[k] !== undefined ? (edits[k] as Task[K]) : task[k])
  const title = draft("title")
  const description = draft("description") ?? ""
  const ownerId = draft("owner_id")
  const needsReallocation = draft("needs_reallocation")
  const dueLocal = edits.dueLocal ?? (task.due_at ? utcIsoToZonedLocal(task.due_at, viewerTz) : "")
  const [activity, setActivity] = useState<TaskActivity[]>([])
  const [comments, setComments] = useState<TaskComment[]>([])
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const owner = memberById(task.owner_id)

  const loadTimeline = useCallback(async () => {
    const [a, c] = await Promise.all([
      supabase.from("task_activity").select("*").eq("task_id", task.id).order("created_at"),
      supabase.from("task_comments").select("*").eq("task_id", task.id).order("created_at"),
    ])
    setActivity((a.data as TaskActivity[]) ?? [])
    setComments((c.data as TaskComment[]) ?? [])
  }, [supabase, task.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadTimeline()
    const ch = supabase
      .channel(`task:${task.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "task_activity", filter: `task_id=eq.${task.id}` }, (payload: RealtimePostgresChangesPayload<TaskActivity>) =>
        setActivity((prev) => (prev.some((x) => x.id === (payload.new as TaskActivity).id) ? prev : [...prev, payload.new as TaskActivity]))
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "task_comments", filter: `task_id=eq.${task.id}` }, () => void loadTimeline())
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [supabase, task.id, loadTimeline])

  const savedBlockerIds = deps.filter((d) => d.task_id === task.id).map((d) => d.blocked_by_task_id)
  const blockerIds = [...savedBlockerIds.filter((id) => !removeBlockers.includes(id)), ...addBlockers.filter((id) => !savedBlockerIds.includes(id))]
  const blockers = blockerIds.map((id) => tasks.find((t) => t.id === id)).filter(Boolean) as Task[]
  const openBlockerList = blockers.filter((b) => b.status !== "done")
  const blocking = deps.filter((d) => d.blocked_by_task_id === task.id).map((d) => tasks.find((t) => t.id === d.task_id)).filter(Boolean) as Task[]
  const candidates = tasks.filter((t) => t.id !== task.id && !blockers.some((b) => b.id === t.id))

  const name = (id: string | null | undefined) => {
    const m = memberById(id)
    return m ? m.display_name || m.email : "Someone"
  }

  const patch = editsToPatch(task, edits, viewerTz)
  const toRemove = removeBlockers.filter((id) => savedBlockerIds.includes(id))
  const toAdd = addBlockers.filter((id) => !savedBlockerIds.includes(id))
  const dirty = Object.keys(patch).length > 0 || toRemove.length > 0 || toAdd.length > 0
  useEffect(() => {
    onDirtyChange(dirty)
  }, [dirty, onDirtyChange])

  function discard() {
    setEdits({})
    setAddBlockers([])
    setRemoveBlockers([])
  }

  async function save() {
    if (edits.title !== undefined && !edits.title.trim()) {
      toast.error("The task needs a title.")
      return
    }
    setSaving(true)
    // Blockers first, so a move to Done is checked against the blockers as saved.
    for (const id of toRemove) {
      if (!(await removeDependency(task.id, id))) return setSaving(false)
    }
    setRemoveBlockers([])
    for (const id of toAdd) {
      if (!(await addDependency(task.id, id))) return setSaving(false)
    }
    setAddBlockers([])
    if (Object.keys(patch).length && !(await updateTask(task.id, patch, { openBlockers: openBlockerList }))) return setSaving(false)
    setEdits({})
    setSaving(false)
    toast.success("Changes saved")
  }

  async function postComment(body: string, mentionIds: string[]) {
    const { error } = await supabase.rpc("add_comment", { p_task: task.id, p_body: body, p_parent: replyTo, p_mentions: mentionIds })
    if (error) {
      toast.error(friendlyError(error.message))
      return false
    }
    setReplyTo(null)
    await loadTimeline()
    if (mentionIds.length) {
      toast.success(`Notified ${mentionIds.map((id) => name(id)).join(", ")}`)
      void deliverPendingEmails()
    }
    return true
  }

  const timeline = useMemo(() => {
    const items: ({ type: "activity"; at: string; a: TaskActivity } | { type: "comment"; at: string; c: TaskComment })[] = [
      ...activity.filter((a) => a.kind !== "commented").map((a) => ({ type: "activity" as const, at: a.created_at, a })),
      ...comments.filter((c) => !c.parent_id).map((c) => ({ type: "comment" as const, at: c.created_at, c })),
    ]
    return items.sort((x, y) => x.at.localeCompare(y.at))
  }, [activity, comments])

  function describe(a: TaskActivity): string {
    const d = a.data as Record<string, string | null>
    switch (a.kind) {
      case "created":
        return "created this task"
      case "status_changed":
        return `changed status from ${statusLabel(d.from as TaskStatus)} to ${statusLabel(d.to as TaskStatus)}${d.to === "blocked" && d.reason ? `: "${d.reason}"` : ""}`
      case "owner_changed":
        return d.to ? `assigned it to ${name(d.to)}${d.from ? ` (was ${name(d.from)})` : ""}` : `unassigned ${name(d.from)}`
      case "priority_changed":
        return `changed priority from ${priorityLabel(d.from as TaskPriority)} to ${priorityLabel(d.to as TaskPriority)}`
      case "due_changed":
        return d.to ? `set the due date to ${formatInZone(d.to, viewerTz, { withZone: true })}` : "removed the due date"
      case "title_changed":
        return `renamed it from "${d.from}"`
      case "milestone_changed":
        return `moved it to milestone "${milestones.find((m) => m.id === d.to)?.title ?? "another milestone"}"`
      case "dependency_added":
        return `added blocker "${d.title}"`
      case "dependency_removed":
        return `removed blocker "${d.title}"`
      case "created_from_meeting":
        return `created this from meeting "${d.meeting_title}" (NotesBuddy)${d.reason ? `: ${d.reason}` : ""}`
      default:
        return a.kind.replace(/_/g, " ")
    }
  }

  return (
    <div className="flex min-w-0 flex-col">
      <SheetHeader className="gap-2 border-b p-4 pr-12">
        <SheetDescription className="flex flex-wrap items-center gap-2">
          <StatusBadge status={task.status} /> <BlockedFlag task={task} />
          <span className="text-xs">
            Updated {relativeFromNow(task.updated_at)} by {name(task.updated_by)}. Created by {name(task.created_by)}.
          </span>
        </SheetDescription>
        <SheetTitle className="sr-only">{task.title}</SheetTitle>
        <Input
          aria-label="Task title"
          value={title}
          disabled={!editable}
          className="h-auto border-transparent px-1 text-lg font-semibold shadow-none focus-visible:border-input"
          onChange={(e) => edit({ title: e.target.value })}
        />
      </SheetHeader>

      <div className="grid gap-4 p-4">
        {draft("status") === "blocked" && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm" data-testid="blocked-reason">
            <p className="font-medium text-destructive">Blocked</p>
            <p>{draft("blocked_reason")}</p>
          </div>
        )}

        {needsReallocation && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm" data-testid="reallocate-banner">
            <ReallocateBadge />
            <p className="min-w-0 flex-1">NotesBuddy was not sure who should own this. The Project Manager should pick an owner.</p>
            {can("assign_tasks") && (
              <Button size="sm" variant="outline" onClick={() => edit({ needs_reallocation: false })}>
                Keep with me
              </Button>
            )}
          </div>
        )}

        <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2 text-sm">
          <Label>Status</Label>
          <StatusSelect task={task} size="default" draft={{ value: draft("status"), onChange: edit }} openBlockerCount={openBlockerList.length} />
          <Label>Owner</Label>
          <div className="flex flex-wrap items-center gap-2">
            <OwnerSelect task={task} size="default" draft={{ value: ownerId, onChange: edit }} />
            {ownerId === me.id && task.owner_id === me.id && draft("status") !== "done" && (
              <Button size="sm" variant="ghost" onClick={() => edit({ owner_id: null })}>
                Unassign me
              </Button>
            )}
          </div>
          <Label>Priority</Label>
          <PrioritySelect task={task} size="default" draft={{ value: draft("priority"), onChange: edit }} />
          <Label htmlFor="td_due">Due ({viewerTz.split("/").pop()?.replace(/_/g, " ")})</Label>
          <div className="flex flex-wrap items-center gap-2">
            <DateTimePicker
              id="td_due"
              className="w-auto"
              disabled={!editable}
              value={dueLocal}
              onChange={(v) => edit({ dueLocal: v })}
            />
            <DueBadge task={task} />
          </div>
          {task.due_at && owner?.timezone && owner.timezone !== viewerTz && (
            <>
              <span className="text-muted-foreground">Owner&apos;s time</span>
              <span data-testid="owner-local-due">
                {formatInZone(task.due_at, owner.timezone, { withZone: true })} for {owner.display_name || owner.email}
              </span>
            </>
          )}
          <Label htmlFor="td_ms">Milestone</Label>
          <NativeSelect
            id="td_ms"
            value={draft("milestone_id")}
            disabled={!editable}
            onChange={(e) => edit({ milestone_id: e.target.value })}
          >
            {objectives.map((o) => (
              <NativeSelectOptGroup key={o.id} label={o.title}>
                {milestones
                  .filter((m) => m.objective_id === o.id)
                  .map((m) => (
                    <NativeSelectOption key={m.id} value={m.id}>
                      {m.title}
                    </NativeSelectOption>
                  ))}
              </NativeSelectOptGroup>
            ))}
          </NativeSelect>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="td_desc">Description</Label>
          <Textarea
            id="td_desc"
            value={description}
            disabled={!editable}
            placeholder="Context a teammate in another time zone needs to pick this up."
            onChange={(e) => edit({ description: e.target.value })}
          />
        </div>

        <Separator />
        <section className="grid gap-2" aria-label="Dependencies">
          <h3 className="text-sm font-semibold">Blocked by</h3>
          {blockers.length === 0 && <p className="text-sm text-muted-foreground">No upstream blockers.</p>}
          <ul className="grid gap-1">
            {blockers.map((b) => (
              <li key={b.id} className="flex items-center gap-2 text-sm" data-testid="blocker-item">
                <StatusBadge status={b.status} />
                <span className={b.status === "done" ? "text-muted-foreground line-through" : ""}>{b.title}</span>
                {can("manage_dependencies") && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="ml-auto"
                    aria-label={`Remove blocker ${b.title}`}
                    onClick={() =>
                      addBlockers.includes(b.id) ? setAddBlockers((prev) => prev.filter((x) => x !== b.id)) : setRemoveBlockers((prev) => [...prev, b.id])
                    }
                  >
                    <Link2OffIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {can("manage_dependencies") && candidates.length > 0 && (
            <NativeSelect
              aria-label="Add a blocking task"
              value=""
              onChange={(e) => {
                const id = e.target.value
                if (!id) return
                if (removeBlockers.includes(id)) setRemoveBlockers((prev) => prev.filter((x) => x !== id))
                else setAddBlockers((prev) => [...prev, id])
              }}
              className="w-full"
            >
              <NativeSelectOption value="">+ Add a task that blocks this one</NativeSelectOption>
              {candidates.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.title} ({statusLabel(c.status)})
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
          {blocking.length > 0 && (
            <p className="text-xs text-muted-foreground">
              This task blocks: {blocking.map((b) => `"${b.title}"`).join(", ")}
            </p>
          )}
        </section>

        <Separator />
        <section className="grid gap-3" aria-label="Activity and comments">
          <h3 className="text-sm font-semibold">Activity</h3>
          <ol className="grid gap-3">
            {timeline.map((item) =>
              item.type === "activity" ? (
                <li key={`a${item.a.id}`} className="flex gap-2 text-xs text-muted-foreground" data-testid="activity-item">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                  <span>
                    <span className="font-medium text-foreground">{name(item.a.actor_id)}</span> {describe(item.a)}
                    <span title={formatInZone(item.a.created_at, viewerTz, { withZone: true })}> · {relativeFromNow(item.a.created_at)}</span>
                  </span>
                </li>
              ) : (
                <li key={item.c.id} className="grid gap-2">
                  <CommentView comment={item.c} name={name} onReply={() => setReplyTo(item.c.id)} canReply={can("comment")} />
                  {comments
                    .filter((r) => r.parent_id === item.c.id)
                    .map((r) => (
                      <div key={r.id} className="ml-6 flex gap-1">
                        <CornerDownRightIcon className="mt-1 size-3 shrink-0 text-muted-foreground" />
                        <CommentView comment={r} name={name} />
                      </div>
                    ))}
                  {replyTo === item.c.id && (
                    <div className="ml-6">
                      <MentionComposer autoFocus placeholder={`Reply to ${name(item.c.author_id)}`} onSubmit={postComment} />
                      <Button variant="link" size="sm" className="px-0" onClick={() => setReplyTo(null)}>
                        Cancel reply
                      </Button>
                    </div>
                  )}
                </li>
              )
            )}
          </ol>
          {can("comment") && replyTo === null && <MentionComposer onSubmit={postComment} />}
        </section>

        {can("edit_any_task") && (
          <>
            <Separator />
            <Button
              variant="ghost"
              className="justify-self-start text-destructive"
              onClick={async () => {
                if (await deleteTask(task.id)) {
                  toast.success("Task deleted")
                  onClose()
                }
              }}
            >
              <Trash2Icon /> Delete task
            </Button>
          </>
        )}
      </div>

      {(editable || can("manage_dependencies") || can("assign_tasks")) && (
        <div className="sticky bottom-0 z-10 flex items-center gap-2 border-t bg-background/95 p-3 backdrop-blur" data-testid="task-save-bar">
          <span className="mr-auto text-xs text-muted-foreground" aria-live="polite">
            {dirty ? "You have unsaved changes." : "No unsaved changes."}
          </span>
          <Button variant="outline" disabled={!dirty || saving} onClick={discard}>
            Discard
          </Button>
          <Button disabled={!dirty || saving} onClick={() => void save()}>
            {saving && <Loader2Icon className="animate-spin" />}
            Save changes
          </Button>
        </div>
      )}
    </div>
  )
}

function CommentView({ comment, name, onReply, canReply }: { comment: TaskComment; name: (id: string | null) => string; onReply?: () => void; canReply?: boolean }) {
  const { viewerTz, members } = useProject()
  const author = name(comment.author_id)
  // Highlight @Name tokens that match project members.
  const names = members.map((m) => m.display_name || m.email).sort((a, b) => b.length - a.length)
  const parts: React.ReactNode[] = []
  let rest = comment.body
  let key = 0
  while (rest.length) {
    const idx = rest.indexOf("@")
    if (idx === -1) {
      parts.push(rest)
      break
    }
    parts.push(rest.slice(0, idx))
    const hit = names.find((n) => rest.slice(idx + 1).startsWith(n))
    if (hit) {
      parts.push(
        <span key={key++} className="rounded bg-primary/15 px-0.5 font-medium text-primary">
          @{hit}
        </span>
      )
      rest = rest.slice(idx + 1 + hit.length)
    } else {
      parts.push("@")
      rest = rest.slice(idx + 1)
    }
  }
  return (
    <div className="flex gap-2" data-testid="comment">
      <UserAvatar name={author} className="mt-0.5" />
      <div className="grid flex-1 gap-0.5">
        <div className="flex items-baseline gap-2 text-xs">
          <span className="font-semibold">{author}</span>
          <span className="text-muted-foreground" title={formatInZone(comment.created_at, viewerTz, { withZone: true })}>
            {relativeFromNow(comment.created_at)}
          </span>
          {canReply && onReply && (
            <button type="button" className="ml-auto text-muted-foreground hover:text-primary" onClick={onReply}>
              Reply
            </button>
          )}
        </div>
        <p className="text-sm whitespace-pre-wrap">{parts}</p>
      </div>
    </div>
  )
}
