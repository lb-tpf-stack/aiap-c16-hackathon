"use client"

import { useRouter } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { deliverPendingEmails } from "@/app/actions"
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js"

import { getSupabaseBrowser } from "@/lib/supabase/client"
import { ACTIVE_STATUSES, type Milestone, type Objective, type Permission, type Profile, type Project, type ProjectRole, type Task, type TaskDependency } from "@/lib/types"

export interface MemberInfo extends Profile {
  role: ProjectRole | null
  isOrgOwner: boolean
}

export interface ProjectData {
  project: Project
  me: Profile
  orgName: string
  isOrgOwner: boolean
  permissions: Permission[]
  members: MemberInfo[]
  roles: ProjectRole[]
  objectives: Objective[]
  milestones: Milestone[]
}

interface Ctx extends ProjectData {
  viewerTz: string
  tasks: Task[]
  deps: TaskDependency[]
  loading: boolean
  unreadCount: number
  setUnreadCount: (n: number) => void
  memberById: (id: string | null | undefined) => MemberInfo | undefined
  can: (p: Permission) => boolean
  canEditTask: (t: Task) => boolean
  openBlockers: (taskId: string) => Task[]
  isBlocked: (t: Task) => boolean
  milestoneOf: (t: Task) => Milestone | undefined
  objectiveOf: (t: Task) => Objective | undefined
  /** opts.openBlockers: the open blockers to check a move to Done against, when the caller has just changed them. */
  updateTask: (id: string, patch: Partial<Task>, opts?: { openBlockers?: Task[] }) => Promise<boolean>
  createTask: (input: Partial<Task> & { title: string; milestone_id: string }) => Promise<Task | null>
  deleteTask: (id: string) => Promise<boolean>
  addDependency: (taskId: string, blockedBy: string) => Promise<boolean>
  removeDependency: (taskId: string, blockedBy: string) => Promise<boolean>
  refreshStructure: () => void
  /** Re-reads tasks and blockers (for changes made outside this provider, e.g. approving a meeting action). */
  reloadTasks: () => Promise<void>
}

const ProjectCtx = createContext<Ctx | null>(null)

export function useProject() {
  const c = useContext(ProjectCtx)
  if (!c) throw new Error("useProject must be used inside ProjectProvider")
  return c
}

/** Turns database errors into messages people can act on. */
export function friendlyError(message: string): string {
  if (message.includes("tasks_active_needs_owner")) return "Assign an owner before moving this task into an active status."
  if (message.includes("tasks_blocked_needs_reason")) return "Give a reason when marking a task Blocked."
  if (message.includes("row-level security")) return "You don't have permission to do that in this project."
  if (message.includes("Owner must be a member of this project")) return "That person can't own tasks in this project."
  return message
}

export function ProjectProvider({ data, children }: { data: ProjectData; children: React.ReactNode }) {
  const router = useRouter()
  const supabase = getSupabaseBrowser()
  const [tasks, setTasks] = useState<Task[]>([])
  const [deps, setDeps] = useState<TaskDependency[]>([])
  const [loading, setLoading] = useState(true)
  const [unreadCount, setUnreadCount] = useState(0)
  const tasksRef = useRef<Task[]>([])
  useEffect(() => {
    tasksRef.current = tasks
  }, [tasks])
  const projectId = data.project.id
  const viewerTz = data.me.timezone || "UTC"

  const load = useCallback(async () => {
    const [t, d, n] = await Promise.all([
      supabase.from("tasks").select("*").eq("project_id", projectId).order("created_at"),
      supabase.from("task_dependencies").select("task_id, blocked_by_task_id, project_id").eq("project_id", projectId),
      supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", data.me.id).is("read_at", null),
    ])
    if (t.error) toast.error(t.error.message)
    setTasks((t.data as Task[]) ?? [])
    setDeps((d.data as TaskDependency[]) ?? [])
    setUnreadCount(n.count ?? 0)
    setLoading(false)
  }, [supabase, projectId, data.me.id])

  useEffect(() => {
    // Initial fetch of live data for this project.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const channel = supabase
      .channel(`project:${projectId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `project_id=eq.${projectId}` }, (payload: RealtimePostgresChangesPayload<Task>) => {
        if (payload.eventType === "DELETE") {
          const oldId = (payload.old as { id: string }).id
          setTasks((prev) => prev.filter((x) => x.id !== oldId))
        } else {
          const row = payload.new as Task
          setTasks((prev) => (prev.some((x) => x.id === row.id) ? prev.map((x) => (x.id === row.id ? row : x)) : [...prev, row]))
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "task_dependencies", filter: `project_id=eq.${projectId}` }, () => {
        void supabase
          .from("task_dependencies")
          .select("task_id, blocked_by_task_id, project_id")
          .eq("project_id", projectId)
          .then(({ data: rows }: { data: unknown }) => setDeps((rows as TaskDependency[]) ?? []))
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${data.me.id}` }, (payload: RealtimePostgresChangesPayload<{ kind: string; data: { title?: string } }>) => {
        setUnreadCount((c) => c + 1)
        const n = payload.new as { kind: string; data: { title?: string } }
        toast.info(
          n.kind === "mention"
            ? `You were mentioned on "${n.data?.title ?? "a task"}"`
            : n.kind === "actions_to_review"
              ? `Meeting actions to review: "${n.data?.title ?? "a meeting"}"`
              : `You were assigned "${n.data?.title ?? "a task"}"`
        )
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [supabase, projectId, data.me.id, load])

  const perms = useMemo(() => new Set<Permission>(data.permissions), [data.permissions])
  const can = useCallback((p: Permission) => perms.has(p), [perms])
  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members])
  const memberById = useCallback((id: string | null | undefined) => (id ? memberMap.get(id) : undefined), [memberMap])

  const canEditTask = useCallback(
    (t: Task) =>
      perms.has("edit_any_task") ||
      (perms.has("edit_own_tasks") && (t.owner_id === data.me.id || t.created_by === data.me.id)) ||
      (perms.has("create_tasks") && !t.owner_id),
    [perms, data.me.id]
  )

  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])
  const openBlockers = useCallback(
    (taskId: string) =>
      deps
        .filter((d) => d.task_id === taskId)
        .map((d) => taskMap.get(d.blocked_by_task_id))
        .filter((t): t is Task => Boolean(t) && t!.status !== "done"),
    [deps, taskMap]
  )
  const isBlocked = useCallback((t: Task) => t.status === "blocked" || (t.status !== "done" && openBlockers(t.id).length > 0), [openBlockers])

  const msMap = useMemo(() => new Map(data.milestones.map((m) => [m.id, m])), [data.milestones])
  const objMap = useMemo(() => new Map(data.objectives.map((o) => [o.id, o])), [data.objectives])
  const milestoneOf = useCallback((t: Task) => msMap.get(t.milestone_id), [msMap])
  const objectiveOf = useCallback((t: Task) => objMap.get(msMap.get(t.milestone_id)?.objective_id ?? ""), [msMap, objMap])

  const updateTask = useCallback(
    async (id: string, patch: Partial<Task>, opts?: { openBlockers?: Task[] }) => {
      const before = tasksRef.current.find((t) => t.id === id)
      if (!before) return false
      // Unassigning an active task sends it back to the Backlog (the database does the same).
      if (patch.owner_id === null && before.owner_id && ACTIVE_STATUSES.includes(patch.status ?? before.status)) {
        patch = { ...patch, status: "backlog" }
      }
      const next = { ...before, ...patch }
      // A new owner clears the Reallocate tag; the database does this itself.
      if (patch.owner_id !== undefined && patch.owner_id !== before.owner_id && patch.needs_reallocation === undefined) next.needs_reallocation = false
      if (ACTIVE_STATUSES.includes(next.status) && !next.owner_id) {
        toast.error("Assign an owner before moving this task into an active status.")
        return false
      }
      if (patch.status === "done" && before.status !== "done") {
        const open = opts?.openBlockers ?? openBlockers(id)
        if (open.length) {
          toast.error(`Can't mark Done yet: ${open.length} upstream blocker(s) still open (${open.map((o) => `"${o.title}"`).join(", ")}).`)
          return false
        }
      }
      setTasks((prev) => prev.map((t) => (t.id === id ? next : t))) // optimistic
      const { data: row, error } = await supabase.from("tasks").update(patch).eq("id", id).select("*").single()
      if (error) {
        setTasks((prev) => prev.map((t) => (t.id === id ? before : t)))
        toast.error(friendlyError(error.message))
        return false
      }
      setTasks((prev) => prev.map((t) => (t.id === id ? (row as Task) : t)))
      if (patch.owner_id && patch.owner_id !== data.me.id) void deliverPendingEmails()
      return true
    },
    [supabase, openBlockers, data.me.id]
  )

  const createTask = useCallback(
    async (input: Partial<Task> & { title: string; milestone_id: string }) => {
      const { data: row, error } = await supabase
        .from("tasks")
        .insert({ ...input, project_id: projectId })
        .select("*")
        .single()
      if (error) {
        toast.error(friendlyError(error.message))
        return null
      }
      setTasks((prev) => (prev.some((t) => t.id === row.id) ? prev : [...prev, row as Task]))
      if (input.owner_id && input.owner_id !== data.me.id) void deliverPendingEmails()
      return row as Task
    },
    [supabase, projectId, data.me.id]
  )

  const deleteTask = useCallback(
    async (id: string) => {
      const { error } = await supabase.from("tasks").delete().eq("id", id)
      if (error) {
        toast.error(friendlyError(error.message))
        return false
      }
      setTasks((prev) => prev.filter((t) => t.id !== id))
      return true
    },
    [supabase]
  )

  const addDependency = useCallback(
    async (taskId: string, blockedBy: string) => {
      const { error } = await supabase.from("task_dependencies").insert({ task_id: taskId, blocked_by_task_id: blockedBy, project_id: projectId })
      if (error) {
        toast.error(friendlyError(error.message))
        return false
      }
      setDeps((prev) => [...prev, { task_id: taskId, blocked_by_task_id: blockedBy, project_id: projectId }])
      return true
    },
    [supabase, projectId]
  )

  const removeDependency = useCallback(
    async (taskId: string, blockedBy: string) => {
      const { error } = await supabase.from("task_dependencies").delete().eq("task_id", taskId).eq("blocked_by_task_id", blockedBy)
      if (error) {
        toast.error(friendlyError(error.message))
        return false
      }
      setDeps((prev) => prev.filter((d) => !(d.task_id === taskId && d.blocked_by_task_id === blockedBy)))
      return true
    },
    [supabase]
  )

  const value: Ctx = {
    ...data,
    viewerTz,
    tasks,
    deps,
    loading,
    unreadCount,
    setUnreadCount,
    memberById,
    can,
    canEditTask,
    openBlockers,
    isBlocked,
    milestoneOf,
    objectiveOf,
    updateTask,
    createTask,
    deleteTask,
    addDependency,
    removeDependency,
    refreshStructure: () => router.refresh(),
    reloadTasks: load,
  }
  return <ProjectCtx.Provider value={value}>{children}</ProjectCtx.Provider>
}
