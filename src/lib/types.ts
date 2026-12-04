export type TaskStatus = "backlog" | "todo" | "in_progress" | "blocked" | "in_review" | "done"
export type TaskPriority = "low" | "medium" | "high" | "urgent"

export const STATUSES: { value: TaskStatus; label: string }[] = [
  { value: "backlog", label: "Backlog" },
  { value: "todo", label: "To Do" },
  { value: "in_progress", label: "In Progress" },
  { value: "blocked", label: "Blocked" },
  { value: "in_review", label: "In Review" },
  { value: "done", label: "Done" },
]
export const PRIORITIES: { value: TaskPriority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
]
/** Statuses that require an owner (enforced in the database too). */
export const ACTIVE_STATUSES: TaskStatus[] = ["todo", "in_progress", "blocked", "in_review"]

export const statusLabel = (s: TaskStatus) => STATUSES.find((x) => x.value === s)?.label ?? s
export const priorityLabel = (p: TaskPriority) => PRIORITIES.find((x) => x.value === p)?.label ?? p

export type Permission =
  | "view"
  | "comment"
  | "create_tasks"
  | "edit_own_tasks"
  | "edit_any_task"
  | "assign_tasks"
  | "manage_dependencies"
  | "manage_objectives"
  | "manage_members"
  | "manage_roles"

export interface Profile {
  id: string
  email: string
  display_name: string | null
  timezone: string | null
  avatar_url: string | null
}

export interface Project {
  id: string
  org_id: string
  name: string
  description: string | null
}

export interface ProjectRole {
  id: string
  project_id: string
  name: string
  description: string | null
  permissions: Permission[]
  /** The locked Project Manager role. */
  is_admin: boolean
  /** The locked Viewer role, reserved for the Organisation Owner. */
  is_viewer: boolean
}

export interface ProjectMember {
  project_id: string
  user_id: string
  role_id: string
}

export interface Objective {
  id: string
  project_id: string
  title: string
  description: string | null
  owner_id: string | null
  due_at: string | null
}

export interface Milestone {
  id: string
  objective_id: string
  project_id: string
  title: string
  description: string | null
  owner_id: string | null
  due_at: string | null
}

export interface Task {
  id: string
  project_id: string
  milestone_id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: TaskPriority
  owner_id: string | null
  due_at: string | null
  blocked_reason: string | null
  /** "Reallocate" tag: NotesBuddy was unsure who should own it, so the Project Manager has it for now. */
  needs_reallocation: boolean
  created_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
}

export interface TaskDependency {
  task_id: string
  blocked_by_task_id: string
  project_id: string
}

export interface TaskComment {
  id: string
  task_id: string
  parent_id: string | null
  author_id: string | null
  body: string
  created_at: string
}

export interface TaskActivity {
  id: number
  task_id: string
  actor_id: string | null
  kind: string
  data: Record<string, unknown>
  created_at: string
}

export interface Notification {
  id: string
  user_id: string
  project_id: string | null
  task_id: string | null
  comment_id: string | null
  actor_id: string | null
  kind: "mention" | "assigned" | string
  data: { title?: string; excerpt?: string; meeting_id?: string; count?: number }
  read_at: string | null
  created_at: string
}

export interface Invitation {
  id: string
  token: string
  email: string
  role_id: string
  created_at: string
  expires_at: string
  accepted_at: string | null
  revoked_at: string | null
}

export type MeetingSource = "paste" | "txt" | "vtt"

export interface Meeting {
  id: string
  project_id: string
  title: string
  held_at: string
  source: MeetingSource
  transcript: string
  status: "processing" | "ready" | "failed"
  summary: string | null
  decisions: string[]
  error: string | null
  created_by: string | null
  created_at: string
  processed_at: string | null
}

export interface MeetingAction {
  id: string
  meeting_id: string
  project_id: string
  position: number
  title: string
  details: string | null
  suggested_owner_name: string | null
  suggested_owner_id: string | null
  suggested_due_at: string | null
  suggested_milestone_id: string | null
  priority: TaskPriority
  /** "allocated" since automatic allocation; "approved"/"rejected" are from the earlier review flow. */
  status: "pending" | "allocated" | "approved" | "rejected"
  needed_role: string | null
  assigned_to: string | null
  allocation: "named" | "role" | "reallocate" | null
  reviewed_by: string | null
  reviewed_at: string | null
  task_id: string | null
  created_at: string
}
