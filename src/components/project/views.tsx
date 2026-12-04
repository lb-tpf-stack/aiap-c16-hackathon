"use client"

import { useProject } from "@/components/project/project-context"
import { TaskTable } from "@/components/project/task-table"

export function MyTasks() {
  const { me } = useProject()
  return <TaskTable preset={{ ownerId: me.id }} emptyText="Nothing on your plate. Claim an unassigned task from All Tasks." />
}

export function BlockedItems() {
  return (
    <div className="grid gap-2">
      <p className="text-sm text-muted-foreground">
        Tasks marked Blocked, plus tasks waiting on upstream work that is not done. Unblock these first: someone in another time zone may be waiting.
      </p>
      <TaskTable preset={{ blockedOnly: true }} emptyText="Nothing is blocked right now." />
    </div>
  )
}
