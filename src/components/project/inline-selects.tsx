"use client"

import { useState } from "react"

import { BlockedReasonDialog } from "@/components/project/blocked-reason-dialog"
import { useProject } from "@/components/project/project-context"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { PRIORITIES, STATUSES, type Task, type TaskPriority, type TaskStatus } from "@/lib/types"

/** Pass draft to hold the change until the caller saves it (task drawer); without it the change is saved at once. */
type Draft<T> = { value: T; onChange: (patch: Partial<Task>) => void }

export function StatusSelect({
  task,
  size = "sm",
  draft,
  openBlockerCount,
}: {
  task: Task
  size?: "sm" | "default"
  draft?: Draft<TaskStatus>
  /** Open blockers to count, when the caller has unsaved blocker changes. */
  openBlockerCount?: number
}) {
  const { updateTask, canEditTask, openBlockers } = useProject()
  const [askReason, setAskReason] = useState(false)
  const disabled = !canEditTask(task)
  const openCount = openBlockerCount ?? openBlockers(task.id).length
  const value = draft ? draft.value : task.status
  const apply = (patch: Partial<Task>) => (draft ? draft.onChange(patch) : void updateTask(task.id, patch))
  return (
    <>
      <NativeSelect
        size={size}
        aria-label={`Status of ${task.title}`}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value as TaskStatus
          if (v === "blocked") setAskReason(true)
          else apply({ status: v })
        }}
      >
        {STATUSES.map((s) => (
          <NativeSelectOption key={s.value} value={s.value} disabled={s.value === "done" && openCount > 0 && task.status !== "done"}>
            {s.label}
            {s.value === "done" && openCount > 0 && task.status !== "done" ? ` (${openCount} blocker${openCount > 1 ? "s" : ""} open)` : ""}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <BlockedReasonDialog
        open={askReason}
        onCancel={() => setAskReason(false)}
        onConfirm={(reason) => {
          setAskReason(false)
          apply({ status: "blocked", blocked_reason: reason })
        }}
      />
    </>
  )
}

export function OwnerSelect({ task, size = "sm", draft }: { task: Task; size?: "sm" | "default"; draft?: Draft<string | null> }) {
  const { members, me, can, updateTask, canEditTask } = useProject()
  const canAssign = can("assign_tasks")
  // Only the Project Manager reassigns. Others can claim an unowned task or unassign themselves.
  const mine = task.owner_id === me.id
  const disabled = !canEditTask(task) || (!canAssign && task.owner_id !== null && !mine)
  // The Organisation Owner (Viewer) does not take tasks.
  const options = members.filter((m) => m.role && !m.role.is_viewer).filter((m) => canAssign || m.id === me.id || m.id === task.owner_id)
  return (
    <NativeSelect
      size={size}
      aria-label={`Owner of ${task.title}`}
      value={(draft ? draft.value : task.owner_id) ?? ""}
      disabled={disabled}
      onChange={(e) => {
        const patch = { owner_id: e.target.value || null }
        if (draft) draft.onChange(patch)
        else void updateTask(task.id, patch)
      }}
    >
      <NativeSelectOption value="">Unassigned</NativeSelectOption>
      {options.map((m) => (
        <NativeSelectOption key={m.id} value={m.id}>
          {m.display_name || m.email}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}

export function PrioritySelect({ task, size = "sm", draft }: { task: Task; size?: "sm" | "default"; draft?: Draft<TaskPriority> }) {
  const { updateTask, canEditTask } = useProject()
  return (
    <NativeSelect
      size={size}
      aria-label={`Priority of ${task.title}`}
      value={draft ? draft.value : task.priority}
      disabled={!canEditTask(task)}
      onChange={(e) => {
        const patch = { priority: e.target.value as TaskPriority }
        if (draft) draft.onChange(patch)
        else void updateTask(task.id, patch)
      }}
    >
      {PRIORITIES.map((p) => (
        <NativeSelectOption key={p.value} value={p.value}>
          {p.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
