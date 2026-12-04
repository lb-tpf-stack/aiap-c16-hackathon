"use client"

import { Loader2Icon, LockIcon, MailPlusIcon, PencilIcon, PlusIcon, Trash2Icon, UserMinusIcon, XIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { createInvite } from "@/app/actions"
import { CopyLink } from "@/components/common/copy-link"
import { friendlyError, useProject } from "@/components/project/project-context"
import { UserAvatar } from "@/components/project/user-avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { formatInZone } from "@/lib/time"
import type { Invitation, Permission, ProjectRole } from "@/lib/types"

export const PERMISSION_LABELS: { key: Permission; label: string }[] = [
  { key: "view", label: "View the project" },
  { key: "comment", label: "Comment and @mention" },
  { key: "create_tasks", label: "Create tasks" },
  { key: "edit_own_tasks", label: "Edit tasks they own or created" },
  { key: "edit_any_task", label: "Edit and delete any task" },
  { key: "assign_tasks", label: "Assign and reassign owners" },
  { key: "manage_dependencies", label: "Add and remove blockers" },
  { key: "manage_objectives", label: "Manage objectives and milestones" },
  { key: "manage_members", label: "Invite and manage members" },
  { key: "manage_roles", label: "Create and edit roles" },
]

export function MembersView() {
  const { can } = useProject()
  return (
    <Tabs defaultValue="members" className="max-w-4xl">
      <TabsList>
        <TabsTrigger value="members">Members</TabsTrigger>
        {can("manage_members") && <TabsTrigger value="invites">Invitations</TabsTrigger>}
        <TabsTrigger value="roles">Roles</TabsTrigger>
      </TabsList>
      <TabsContent value="members">
        <MembersTab />
      </TabsContent>
      {can("manage_members") && (
        <TabsContent value="invites">
          <InvitesTab />
        </TabsContent>
      )}
      <TabsContent value="roles">
        <RolesTab />
      </TabsContent>
    </Tabs>
  )
}

function MembersTab() {
  const { members, roles, can, me, project, refreshStructure, viewerTz } = useProject()
  const supabase = getSupabaseBrowser()
  const canManage = can("manage_members")
  const canAdmin = can("manage_roles")

  async function changeRole(userId: string, roleId: string) {
    const { error } = await supabase.from("project_members").update({ role_id: roleId }).eq("project_id", project.id).eq("user_id", userId)
    if (error) return toast.error(friendlyError(error.message))
    toast.success("Role updated")
    refreshStructure()
  }
  async function remove(userId: string) {
    const { error } = await supabase.from("project_members").delete().eq("project_id", project.id).eq("user_id", userId)
    if (error) return toast.error(friendlyError(error.message))
    toast.success("Removed from project")
    refreshStructure()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>People on this project</CardTitle>
        <CardDescription>Each person&apos;s role decides what they can do here. Times shown are their local time now.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {members.map((m) => {
            const name = m.display_name || m.email
            const isAdminRole = m.role?.is_admin
            return (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3" data-testid="member-row">
                <UserAvatar name={name} className="size-9" />
                <div className="grid min-w-0 flex-1">
                  <span className="truncate font-medium">
                    {name} {m.id === me.id && <Badge variant="secondary">you</Badge>} {m.isOrgOwner && <Badge variant="outline">Org owner</Badge>}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {m.email} · {(m.timezone || "UTC").replace(/_/g, " ")} · {formatInZone(new Date().toISOString(), m.timezone || "UTC").split(", ")[1]} local
                  </span>
                </div>
                {m.role ? (
                  canManage && m.id !== me.id && !m.isOrgOwner && (!isAdminRole || canAdmin) ? (
                    <NativeSelect aria-label={`Role of ${name}`} value={m.role.id} onChange={(e) => void changeRole(m.id, e.target.value)}>
                      {roles
                        .filter((r) => !r.is_viewer && (!r.is_admin || canAdmin))
                        .map((r) => (
                          <NativeSelectOption key={r.id} value={r.id}>
                            {r.name}
                          </NativeSelectOption>
                        ))}
                    </NativeSelect>
                  ) : (
                    <Badge variant={isAdminRole ? "default" : "secondary"}>{m.role.name}</Badge>
                  )
                ) : (
                  <Badge variant="outline">Not a member (owner access)</Badge>
                )}
                {m.role && canManage && m.id !== me.id && !m.isOrgOwner && (!isAdminRole || canAdmin) && (
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${name}`} onClick={() => void remove(m.id)}>
                    <UserMinusIcon />
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">Viewing as {viewerTz.replace(/_/g, " ")}.</p>
      </CardContent>
    </Card>
  )
}

function InvitesTab() {
  const { roles, can, project } = useProject()
  const supabase = getSupabaseBrowser()
  const canAdmin = can("manage_roles")
  const assignable = roles.filter((r) => !r.is_viewer && (!r.is_admin || canAdmin))
  const [email, setEmail] = useState("")
  const [roleId, setRoleId] = useState(assignable.find((r) => !r.is_admin)?.id ?? assignable[0]?.id ?? "")
  const [busy, setBusy] = useState(false)
  const [invites, setInvites] = useState<Invitation[]>([])
  const [origin, setOrigin] = useState("")

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("invitations")
      .select("id, token, email, role_id, created_at, expires_at, accepted_at, revoked_at")
      .eq("project_id", project.id)
      .order("created_at", { ascending: false })
    setInvites((data as Invitation[]) ?? [])
  }, [supabase, project.id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin)
    void load()
  }, [load])

  async function invite(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await createInvite(project.id, email, roleId)
    setBusy(false)
    if (!res.ok) return toast.error(res.error)
    toast.success(res.emailed ? `Invitation emailed to ${email}` : `Invitation created. Email not sent (${res.emailNote}). Share the link below.`)
    setEmail("")
    void load()
  }

  async function revoke(id: string) {
    const { error } = await supabase.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id)
    if (error) return toast.error(error.message)
    void load()
  }

  const roleName = (id: string) => roles.find((r) => r.id === id)?.name ?? "Unknown role"
  const pending = invites.filter((i) => !i.accepted_at && !i.revoked_at && new Date(i.expires_at) > new Date())

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Invite someone</CardTitle>
          <CardDescription>They get an email with a link that expires in 7 days. A person can belong to only one organisation.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={invite} className="flex flex-wrap gap-2">
            <Input type="email" required aria-label="Email to invite" placeholder="colleague@company.com" value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-56 flex-1" />
            <NativeSelect aria-label="Role for the invitee" value={roleId} onChange={(e) => setRoleId(e.target.value)}>
              {assignable.map((r) => (
                <NativeSelectOption key={r.id} value={r.id}>
                  {r.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <Button type="submit" disabled={busy || !roleId}>
              {busy ? <Loader2Icon className="animate-spin" /> : <MailPlusIcon />}
              Send invite
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Pending invitations</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {pending.length === 0 && <p className="text-sm text-muted-foreground">No pending invitations.</p>}
          {pending.map((i) => (
            <div key={i.id} className="grid gap-2 rounded-md border p-3" data-testid="pending-invite">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{i.email}</span>
                <Badge variant="secondary">{roleName(i.role_id)}</Badge>
                <span className="text-xs text-muted-foreground">expires {new Date(i.expires_at).toLocaleDateString("en-GB")}</span>
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => void revoke(i.id)}>
                  <XIcon /> Revoke
                </Button>
              </div>
              {origin && <CopyLink link={`${origin}/invite/${i.token}`} />}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

function RolesTab() {
  const { roles, members, can, project, refreshStructure } = useProject()
  const [editing, setEditing] = useState<ProjectRole | "new" | null>(null)
  const supabase = getSupabaseBrowser()
  const canManage = can("manage_roles")

  async function remove(r: ProjectRole) {
    if (members.some((m) => m.role?.id === r.id)) return toast.error("Move members off this role before deleting it.")
    const { error } = await supabase.from("project_roles").delete().eq("id", r.id)
    if (error) return toast.error(friendlyError(error.message))
    toast.success(`Role "${r.name}" deleted`)
    refreshStructure()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Roles</CardTitle>
        <CardDescription>Project Manager and Viewer are locked. Viewer is kept for the organisation owner. Other roles can be edited, and Project Managers can create new ones.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {roles.map((r) => (
          <div key={r.id} className="grid gap-2 rounded-md border p-3" data-testid="role-row">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{r.name}</span>
              {(r.is_admin || r.is_viewer) && (
                <Badge variant="outline">
                  <LockIcon /> locked
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">{members.filter((m) => m.role?.id === r.id).length} member(s)</span>
              {canManage && !r.is_admin && !r.is_viewer && (
                <span className="ml-auto flex gap-1">
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}>
                    <PencilIcon />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${r.name}`} onClick={() => void remove(r)}>
                    <Trash2Icon />
                  </Button>
                </span>
              )}
            </div>
            {r.description && <p className="text-sm text-muted-foreground">{r.description}</p>}
            <div className="flex flex-wrap gap-1">
              {(r.is_admin ? PERMISSION_LABELS.map((p) => p.key) : r.permissions).map((p) => (
                <Badge key={p} variant="secondary" className="font-normal">
                  {PERMISSION_LABELS.find((x) => x.key === p)?.label ?? p}
                </Badge>
              ))}
            </div>
          </div>
        ))}
        {canManage && (
          <Button variant="outline" className="justify-self-start" onClick={() => setEditing("new")}>
            <PlusIcon /> New role
          </Button>
        )}
      </CardContent>
      <RoleDialog
        key={editing === null ? "closed" : editing === "new" ? "new" : editing.id}
        role={editing}
        projectId={project.id}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null)
          refreshStructure()
        }}
      />
    </Card>
  )
}

function RoleDialog({ role, projectId, onClose, onSaved }: { role: ProjectRole | "new" | null; projectId: string; onClose: () => void; onSaved: () => void }) {
  const existing = role && role !== "new" ? role : null
  const [name, setName] = useState(existing?.name ?? "")
  const [description, setDescription] = useState(existing?.description ?? "")
  const [perms, setPerms] = useState<Set<Permission>>(new Set(existing?.permissions ?? ["view", "comment"]))
  const [busy, setBusy] = useState(false)

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const supabase = getSupabaseBrowser()
    const values = { name: name.trim(), description: description.trim() || null, permissions: Array.from(perms) }
    const { error } = existing
      ? await supabase.from("project_roles").update(values).eq("id", existing.id)
      : await supabase.from("project_roles").insert({ ...values, project_id: projectId })
    setBusy(false)
    if (error) return toast.error(error.message.includes("duplicate") ? "A role with that name already exists." : friendlyError(error.message))
    toast.success(existing ? "Role updated" : "Role created")
    onSaved()
  }

  return (
    <Dialog open={role !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{existing ? `Edit ${existing.name}` : "New role"}</DialogTitle>
            <DialogDescription>Pick what people with this role can do in this project.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="role_name">Role name</Label>
            <Input id="role_name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="role_desc">Description</Label>
            <Input id="role_desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Permissions</legend>
            {PERMISSION_LABELS.map((p) => (
              <label key={p.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-(--primary)"
                  checked={perms.has(p.key)}
                  disabled={p.key === "view"}
                  onChange={(e) =>
                    setPerms((prev) => {
                      const next = new Set(prev)
                      if (e.target.checked) next.add(p.key)
                      else next.delete(p.key)
                      return next
                    })
                  }
                />
                {p.label}
              </label>
            ))}
          </fieldset>
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2Icon className="animate-spin" />}
              Save role
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
