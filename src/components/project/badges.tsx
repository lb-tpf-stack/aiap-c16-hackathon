"use client"

import { AlertTriangleIcon, ClockIcon, LinkIcon, ShuffleIcon } from "lucide-react"

import { useProject } from "@/components/project/project-context"
import { UserAvatar } from "@/components/project/user-avatar"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { priorityLabel, statusLabel, type Task, type TaskPriority, type TaskStatus } from "@/lib/types"
import { dueState, formatInZone, relativeFromNow } from "@/lib/time"
import { cn } from "@/lib/utils"

const STATUS_CLASS: Record<TaskStatus, string> = {
  backlog: "bg-muted text-muted-foreground",
  todo: "bg-secondary text-secondary-foreground",
  in_progress: "bg-primary/15 text-primary",
  blocked: "bg-destructive/15 text-destructive",
  in_review: "bg-chart-4/20 text-foreground",
  done: "bg-chart-2/20 text-foreground",
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <Badge className={cn("border-transparent", STATUS_CLASS[status])}>{statusLabel(status)}</Badge>
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <Badge variant={priority === "urgent" ? "destructive" : "outline"} className={cn(priority === "high" && "border-primary text-primary")}>
      {priorityLabel(priority)}
    </Badge>
  )
}

/** The "Reallocate" tag: NotesBuddy was unsure who should own the task, so the Project Manager decides. */
export function ReallocateBadge({ className }: { className?: string }) {
  return (
    <Badge variant="outline" className={cn("border-chart-4 bg-chart-4/15 text-foreground", className)} data-testid="reallocate-badge">
      <ShuffleIcon /> Reallocate
    </Badge>
  )
}

/** Owner avatar + name, or an explicit Unassigned badge. */
export function OwnerChip({ ownerId, compact }: { ownerId: string | null; compact?: boolean }) {
  const { memberById } = useProject()
  const m = memberById(ownerId)
  if (!m) return <Badge variant="outline" className="border-dashed text-muted-foreground">Unassigned</Badge>
  const name = m.display_name || m.email
  return (
    <span className="inline-flex items-center gap-1.5">
      <UserAvatar name={name} />
      {!compact && <span className="truncate text-sm">{name}</span>}
    </span>
  )
}

/** Due date in the viewer's zone, with a tooltip showing the owner's local time. */
export function DueBadge({ task }: { task: Task }) {
  const { viewerTz, memberById } = useProject()
  if (!task.due_at) return <span className="text-sm text-muted-foreground">No due date</span>
  const state = dueState(task.due_at, task.status === "done")
  const owner = memberById(task.owner_id)
  const ownerTz = owner?.timezone
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            data-testid="due-badge"
            data-state-due={state}
            className={cn(
              "inline-flex cursor-default items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap",
              state === "overdue" && "bg-destructive/15 text-destructive",
              state === "due_soon" && "bg-chart-4/25 text-foreground",
              (state === "upcoming" || state === "done") && "bg-muted text-muted-foreground"
            )}
          />
        }
      >
        {state === "overdue" ? <AlertTriangleIcon className="size-3" /> : <ClockIcon className="size-3" />}
        {formatInZone(task.due_at, viewerTz)}
        {state === "overdue" && <span className="sr-only"> (overdue)</span>}
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        <span>Your time: {formatInZone(task.due_at, viewerTz, { withZone: true })}</span>
        {owner && ownerTz && (
          <span>
            {owner.display_name || owner.email}&apos;s time: {formatInZone(task.due_at, ownerTz, { withZone: true })}
          </span>
        )}
        <span className="opacity-70">
          {state === "overdue" ? "Overdue " : "Due "}
          {relativeFromNow(task.due_at)}
        </span>
      </TooltipContent>
    </Tooltip>
  )
}

export function BlockedFlag({ task }: { task: Task }) {
  const { openBlockers } = useProject()
  const open = openBlockers(task.id)
  if (task.status !== "blocked" && open.length === 0) return null
  const text =
    task.status === "blocked"
      ? `Blocked: ${task.blocked_reason ?? ""}`
      : `Waiting on ${open.length} upstream task(s): ${open.map((t) => t.title).join(", ")}`
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span data-testid="blocked-flag" className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-1.5 py-0.5 text-[11px] font-semibold text-destructive" />}
      >
        <LinkIcon className="size-3" />
        {task.status === "blocked" ? "Blocked" : `${open.length} blocker${open.length > 1 ? "s" : ""}`}
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{text}</TooltipContent>
    </Tooltip>
  )
}
