import type { Milestone, Task } from "@/lib/types"

export interface Progress {
  done: number
  total: number
  percent: number
}

export function progressOf(tasks: Task[]): Progress {
  const total = tasks.length
  const done = tasks.filter((t) => t.status === "done").length
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 }
}

export function milestoneProgress(tasks: Task[], milestoneId: string): Progress {
  return progressOf(tasks.filter((t) => t.milestone_id === milestoneId))
}

export function objectiveProgress(tasks: Task[], milestones: Milestone[], objectiveId: string): Progress {
  const ids = new Set(milestones.filter((m) => m.objective_id === objectiveId).map((m) => m.id))
  return progressOf(tasks.filter((t) => ids.has(t.milestone_id)))
}
