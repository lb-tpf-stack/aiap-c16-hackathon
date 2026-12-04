"use client"

import { useState } from "react"

import { BlockedReasonDialog } from "@/components/project/blocked-reason-dialog"
import { useProject } from "@/components/project/project-context"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { PRIORITIES, STATUSES, type Task, type TaskPriority, type TaskStatus } from "@/lib/types"

export function StatusSelect({ task, size = "sm" }: { task: Task; size?: "sm" | "default" }) {
  const { updateTask, canEditTask, openBlockers } = useProject()
  const [askReason, setAskReason] = useState(false)
  const disabled = !canEditTask(task)
  const open = openBlockers(task.id)
  return (
    <>
      <NativeSelect
        size={size}
        aria-label={`Status of ${task.title}`}
        value={task.status}
        disabled={disabled}
        onChange={(e) => {
          const v = e.target.value as TaskStatus
          if (v === "blocked") setAskReason(true)
          else void updateTask(task.id, { status: v })
        }}
      >
        {STATUSES.map((s) => (
          <NativeSelectOption key={s.value} value={s.value} disabled={s.value === "done" && open.length > 0 && task.status !== "done"}>
            {s.label}
            {s.value === "done" && open.length > 0 && task.status !== "done" ? ` (${open.length} blocker${open.length > 1 ? "s" : ""} open)` : ""}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <BlockedReasonDialog
        open={askReason}
        onCancel={() => setAskReason(false)}
        onConfirm={(reason) => {
          setAskReason(false)
          void updateTask(task.id, { status: "blocked", blocked_reason: reason })
        }}
      />
    </>
  )
}

export function OwnerSelect({ task, size = "sm" }: { task: Task; size?: "sm" | "default" }) {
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
      value={task.owner_id ?? ""}
      disabled={disabled}
      onChange={(e) => void updateTask(task.id, { owner_id: e.target.value || null })}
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

export function PrioritySelect({ task, size = "sm" }: { task: Task; size?: "sm" | "default" }) {
  const { updateTask, canEditTask } = useProject()
  return (
    <NativeSelect
      size={size}
      aria-label={`Priority of ${task.title}`}
      value={task.priority}
      disabled={!canEditTask(task)}
      onChange={(e) => void updateTask(task.id, { priority: e.target.value as TaskPriority })}
    >
      {PRIORITIES.map((p) => (
        <NativeSelectOption key={p.value} value={p.value}>
          {p.label}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  )
}
