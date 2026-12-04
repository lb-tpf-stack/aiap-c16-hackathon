import { notFound, redirect } from "next/navigation"

import { AppSidebar } from "@/components/app-sidebar"
import { ProjectProvider, type MemberInfo, type ProjectData } from "@/components/project/project-context"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { getSupabaseServer } from "@/lib/supabase/server"
import type { Milestone, Objective, Permission, Profile, Project, ProjectRole } from "@/lib/types"

const ALL_PERMISSIONS: Permission[] = [
  "view",
  "comment",
  "create_tasks",
  "edit_own_tasks",
  "edit_any_task",
  "assign_tasks",
  "manage_dependencies",
  "manage_objectives",
  "manage_members",
  "manage_roles",
  "review_actions",
]

export default async function ProjectLayout({ children, params }: LayoutProps<"/p/[projectId]">) {
  const { projectId } = await params
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) notFound()
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect(`/login?next=/p/${projectId}`)

  const { data: me } = await supabase.from("profiles").select("id, email, display_name, timezone, avatar_url").eq("id", user.id).single()
  if (!me?.timezone) redirect(`/onboarding?next=/p/${projectId}`)

  const { data: project } = await supabase.from("projects").select("id, org_id, name, description").eq("id", projectId).maybeSingle()
  if (!project) notFound()

  const [{ data: org }, { data: orgMembers }, { data: roles }, { data: members }, { data: objectives }, { data: milestones }, { data: myProjects }] =
    await Promise.all([
      supabase.from("organizations").select("name").eq("id", project.org_id).single(),
      supabase.from("organization_members").select("user_id, role").eq("org_id", project.org_id),
      supabase.from("project_roles").select("*").eq("project_id", projectId).order("created_at"),
      supabase.from("project_members").select("user_id, role_id").eq("project_id", projectId),
      supabase.from("objectives").select("*").eq("project_id", projectId).order("created_at"),
      supabase.from("milestones").select("*").eq("project_id", projectId).order("created_at"),
      supabase.from("projects").select("id, name").order("created_at"),
    ])

  const ownerIds = new Set((orgMembers ?? []).filter((m) => m.role === "owner").map((m) => m.user_id))
  const isOrgOwner = ownerIds.has(user.id)
  const memberIds = Array.from(new Set([...(members ?? []).map((m) => m.user_id), ...ownerIds]))
  const { data: profiles } = await supabase.from("profiles").select("id, email, display_name, timezone, avatar_url").in("id", memberIds)

  const roleById = new Map((roles as ProjectRole[] | null ?? []).map((r) => [r.id, r]))
  const memberList: MemberInfo[] = (profiles as Profile[] | null ?? []).map((p) => {
    const pm = (members ?? []).find((m) => m.user_id === p.id)
    return { ...p, role: pm ? roleById.get(pm.role_id) ?? null : null, isOrgOwner: ownerIds.has(p.id) }
  })
  memberList.sort((a, b) => (a.display_name ?? a.email).localeCompare(b.display_name ?? b.email))

  const myRole = memberList.find((m) => m.id === user.id)?.role
  const permissions: Permission[] = isOrgOwner || myRole?.is_admin ? ALL_PERMISSIONS : ((myRole?.permissions ?? []) as Permission[])

  const { count: pendingReviews } = permissions.includes("review_actions")
    ? await supabase.from("meeting_actions").select("id", { count: "exact", head: true }).eq("project_id", projectId).eq("status", "pending")
    : { count: 0 }

  const data: ProjectData = {
    project: project as Project,
    me: me as Profile,
    orgName: org?.name ?? "",
    isOrgOwner,
    permissions,
    members: memberList,
    roles: (roles as ProjectRole[]) ?? [],
    objectives: (objectives as Objective[]) ?? [],
    milestones: (milestones as Milestone[]) ?? [],
    pendingReviews: pendingReviews ?? 0,
  }

  return (
    <ProjectProvider data={data}>
      <SidebarProvider
        style={
          {
            "--sidebar-width": "calc(var(--spacing) * 64)",
            "--header-height": "calc(var(--spacing) * 12)",
          } as React.CSSProperties
        }
      >
        <AppSidebar variant="inset" projects={myProjects ?? []} />
        <SidebarInset>
          <SiteHeader />
          <div className="flex flex-1 flex-col">
            <div className="@container/main flex flex-1 flex-col gap-4 p-4 lg:p-6">{children}</div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </ProjectProvider>
  )
}
