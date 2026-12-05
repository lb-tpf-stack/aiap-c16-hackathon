"use client"

import { PlusIcon, SearchIcon } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useMemo, useState } from "react"

import { BlockedFlag, DueBadge, OwnerChip, ReallocateBadge } from "@/components/project/badges"
import { OwnerSelect, PrioritySelect, StatusSelect } from "@/components/project/inline-selects"
import { NewTaskDialog } from "@/components/project/new-task-dialog"
import { useProject } from "@/components/project/project-context"
import { TaskDrawer } from "@/components/project/task-drawer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { dueState } from "@/lib/time"
import { STATUSES, type Task } from "@/lib/types"

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const

export interface TaskTableProps {
  /** Fixed filters for a view, e.g. My Tasks or Blocked Items. */
  preset?: { ownerId?: string; blockedOnly?: boolean }
  emptyText?: string
}

export function TaskTable({ preset, emptyText = "No tasks match these filters." }: TaskTableProps) {
  const { tasks, loading, members, objectives, objectiveOf, milestoneOf, isBlocked, can, me } = useProject()
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const openTaskId = params.get("task")

  const [q, setQ] = useState("")
  const [owner, setOwner] = useState(params.get("owner") ?? "all")
  const [status, setStatus] = useState(params.get("status") ?? "open")
  const [objective, setObjective] = useState("all")
  // "due_soon" and "overdue" use the same dueState() check as the Overview cards, so the list matches their counts.
  const [due, setDue] = useState(params.get("due") ?? "all")
  const [blocked, setBlocked] = useState(preset?.blockedOnly ? "blocked" : "all")
  const [creating, setCreating] = useState(false)

  const rows = useMemo(() => {
    const ownerFilter = preset?.ownerId ?? owner
    const needle = q.trim().toLowerCase()
    return tasks
      .filter((t) => (ownerFilter === "all" ? true : ownerFilter === "unassigned" ? !t.owner_id : ownerFilter === "reallocate" ? t.needs_reallocation : t.owner_id === ownerFilter))
      .filter((t) => (status === "all" ? true : status === "open" ? t.status !== "done" : t.status === status))
      .filter((t) => (objective === "all" ? true : objectiveOf(t)?.id === objective))
      .filter((t) => (due === "all" ? true : dueState(t.due_at, t.status === "done") === due))
      .filter((t) => (blocked === "all" ? true : blocked === "blocked" ? isBlocked(t) : !isBlocked(t)))
      .filter((t) => !needle || t.title.toLowerCase().includes(needle))
      .sort((a, b) => {
        const ab = Number(isBlocked(b)) - Number(isBlocked(a))
        if (ab) return ab
        const pr = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]
        if (pr) return pr
        return (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999")
      })
  }, [tasks, preset?.ownerId, owner, status, objective, due, blocked, q, objectiveOf, isBlocked])

  function openTask(t: Task | null) {
    const sp = new URLSearchParams(params.toString())
    if (t) sp.set("task", t.id)
    else sp.delete("task")
    router.replace(`${pathname}${sp.size ? `?${sp}` : ""}`, { scroll: false })
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search tasks" placeholder="Search tasks" className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!preset?.ownerId && (
          <NativeSelect aria-label="Filter by owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <NativeSelectOption value="all">All owners</NativeSelectOption>
            <NativeSelectOption value="unassigned">Unassigned</NativeSelectOption>
            <NativeSelectOption value="reallocate">Needs reallocation</NativeSelectOption>
            <NativeSelectOption value={me.id}>Me</NativeSelectOption>
            {members
              .filter((m) => m.id !== me.id)
              .map((m) => (
                <NativeSelectOption key={m.id} value={m.id}>
                  {m.display_name || m.email}
                </NativeSelectOption>
              ))}
          </NativeSelect>
        )}
        <NativeSelect aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <NativeSelectOption value="open">All open</NativeSelectOption>
          <NativeSelectOption value="all">All statuses</NativeSelectOption>
          {STATUSES.map((s) => (
            <NativeSelectOption key={s.value} value={s.value}>
              {s.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Filter by objective" value={objective} onChange={(e) => setObjective(e.target.value)}>
          <NativeSelectOption value="all">All objectives</NativeSelectOption>
          {objectives.map((o) => (
            <NativeSelectOption key={o.id} value={o.id}>
              {o.title}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Filter by due date" value={due} onChange={(e) => setDue(e.target.value)}>
          <NativeSelectOption value="all">Any due date</NativeSelectOption>
          <NativeSelectOption value="due_soon">Due in 48 hours</NativeSelectOption>
          <NativeSelectOption value="overdue">Overdue</NativeSelectOption>
        </NativeSelect>
        {!preset?.blockedOnly && (
          <NativeSelect aria-label="Filter by blocked state" value={blocked} onChange={(e) => setBlocked(e.target.value)}>
            <NativeSelectOption value="all">Blocked or not</NativeSelectOption>
            <NativeSelectOption value="blocked">Blocked only</NativeSelectOption>
            <NativeSelectOption value="clear">Not blocked</NativeSelectOption>
          </NativeSelect>
        )}
        {can("create_tasks") && (
          <Button onClick={() => setCreating(true)}>
            <PlusIcon /> New task
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead className="min-w-64">Task</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Due</TableHead>
              <TableHead className="hidden lg:table-cell">Objective</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={6}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!loading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  {emptyText}
                </TableCell>
              </TableRow>
            )}
            {rows.map((t) => (
              <TableRow key={t.id} data-testid="task-row" data-task-title={t.title} data-blocked={isBlocked(t) || undefined}>
                <TableCell className="max-w-96">
                  <button type="button" className="flex flex-col items-start gap-0.5 text-left" onClick={() => openTask(t)}>
                    <span className="flex items-center gap-2 font-medium hover:text-primary hover:underline">
                      {t.title} <BlockedFlag task={t} /> {t.needs_reallocation && <ReallocateBadge />}
                    </span>
                    <span className="text-xs text-muted-foreground">{milestoneOf(t)?.title}</span>
                  </button>
                </TableCell>
                <TableCell>
                  <StatusSelect task={t} />
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <OwnerChip ownerId={t.owner_id} compact />
                    <OwnerSelect task={t} />
                  </div>
                </TableCell>
                <TableCell>
                  <PrioritySelect task={t} />
                </TableCell>
                <TableCell>
                  <DueBadge task={t} />
                </TableCell>
                <TableCell className="hidden max-w-56 truncate text-sm text-muted-foreground lg:table-cell">{objectiveOf(t)?.title}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">
        {rows.length} task{rows.length === 1 ? "" : "s"}. Updates from teammates appear live.
      </p>

      <NewTaskDialog open={creating} onOpenChange={setCreating} />
      <TaskDrawer taskId={openTaskId} onClose={() => openTask(null)} />
    </div>
  )
}
