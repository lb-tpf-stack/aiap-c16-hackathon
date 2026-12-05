import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { OrgDashboard, type OrgProject } from "@/components/org/org-dashboard"
import { getSupabaseServer } from "@/lib/supabase/server"

export const metadata: Metadata = { title: "Organisation" }

export default async function OrgPage() {
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect("/login")
  const { data: membership, error: memberError } = await supabase.from("organization_members").select("org_id, role").eq("user_id", user.id).maybeSingle()
  if (memberError) throw new Error(memberError.message)
  if (!membership) redirect("/onboarding")
  if (membership.role !== "owner") redirect("/app")

  const [{ data: org }, { data: projects }, { data: roles }, { data: members }, { data: invites }, { data: profiles }] = await Promise.all([
    supabase.from("organizations").select("id, name").eq("id", membership.org_id).single(),
    supabase.from("projects").select("id, name, description, created_at").eq("org_id", membership.org_id).order("created_at"),
    supabase.from("project_roles").select("id, project_id, name, is_admin"),
    supabase.from("project_members").select("project_id, user_id, role_id"),
    supabase.from("invitations").select("id, project_id, email, role_id, expires_at, accepted_at, revoked_at").is("accepted_at", null).is("revoked_at", null),
    supabase.from("profiles").select("id, display_name, email"),
  ])

  const byId = new Map((profiles ?? []).map((p) => [p.id, p]))
  const list: OrgProject[] = (projects ?? []).map((p) => {
    const adminRole = (roles ?? []).find((r) => r.project_id === p.id && r.is_admin)
    const pm = (members ?? []).filter((m) => m.project_id === p.id)
    return {
      id: p.id,
      name: p.name,
      description: p.description,
      adminRoleId: adminRole?.id ?? null,
      memberCount: pm.length,
      admins: pm
        .filter((m) => m.role_id === adminRole?.id)
        .map((m) => byId.get(m.user_id))
        .filter(Boolean)
        .map((u) => ({ id: u!.id, name: u!.display_name || u!.email, email: u!.email })),
      pendingAdminInvites: (invites ?? [])
        .filter((i) => i.project_id === p.id && i.role_id === adminRole?.id && new Date(i.expires_at) > new Date())
        .map((i) => ({ id: i.id, email: i.email, expires_at: i.expires_at })),
    }
  })

  return <OrgDashboard orgId={membership.org_id} orgName={org?.name ?? "Organisation"} projects={list} me={user.id} />
}
