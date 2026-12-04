"use client"

import { ArrowRightIcon, BellRingIcon, FolderPlusIcon, Loader2Icon, LogOutIcon, MailPlusIcon, Trash2Icon, UserCogIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { createInvite } from "@/app/actions"
import { CopyLink } from "@/components/common/copy-link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { getSupabaseBrowser } from "@/lib/supabase/client"

export interface OrgProject {
  id: string
  name: string
  description: string | null
  adminRoleId: string | null
  memberCount: number
  admins: { id: string; name: string; email: string }[]
  pendingAdminInvites: { id: string; email: string; expires_at: string }[]
}

export function OrgDashboard({ orgId, orgName, projects, me }: { orgId: string; orgName: string; projects: OrgProject[]; me: string }) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [busy, setBusy] = useState(false)

  async function createProject(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { error } = await getSupabaseBrowser().rpc("create_project", { p_org: orgId, p_name: name, p_description: description || null })
    setBusy(false)
    if (error) return toast.error(error.message)
    toast.success(`Project "${name}" created`)
    setCreating(false)
    setName("")
    setDescription("")
    router.refresh()
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-5xl flex-col gap-6 p-4 md:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3 pr-36">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <BellRingIcon className="size-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold">{orgName}</h1>
            <p className="text-sm text-muted-foreground">Organisation owner</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link href="/settings" />}>
            <UserCogIcon /> Profile
          </Button>
          <form action="/auth/signout" method="post">
            <Button variant="ghost" type="submit">
              <LogOutIcon /> Sign out
            </Button>
          </form>
        </div>
      </header>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Projects</h2>
        <Button onClick={() => setCreating(true)}>
          <FolderPlusIcon /> New project
        </Button>
      </div>

      {projects.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Create your first project</CardTitle>
            <CardDescription>Then invite a Project Manager to run it. They invite the rest of the team and assign roles.</CardDescription>
          </CardHeader>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {projects.map((p) => (
          <ProjectCard key={p.id} project={p} me={me} />
        ))}
      </div>

      <Card className="mt-6 border-destructive/40" data-testid="danger-zone">
        <CardHeader>
          <CardTitle className="text-destructive">Danger zone</CardTitle>
          <CardDescription>Only you, the organisation owner, can delete projects or the whole organisation. This cannot be undone.</CardDescription>
        </CardHeader>
        <CardFooter>
          <ConfirmDelete
            label="Delete organisation"
            title={`Delete ${orgName}?`}
            description="This deletes every project, task, meeting and membership in the organisation. Type the organisation name to confirm."
            confirmText={orgName}
            onConfirm={async () => {
              const { error } = await getSupabaseBrowser().rpc("delete_organization", { p_org: orgId, p_confirm_name: orgName })
              if (error) {
                toast.error(error.message)
                return false
              }
              toast.success("Organisation deleted")
              router.push("/onboarding")
              router.refresh()
              return true
            }}
          />
        </CardFooter>
      </Card>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <form onSubmit={createProject} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>New project</DialogTitle>
              <DialogDescription>Default roles are created with it: Project Manager, AI & Frontend Developer, Backend Developer, QA/Tester, Business Analyst and Research & Development. You are added as Viewer.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="project_name">Name</Label>
              <Input id="project_name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="project_desc">Description</Label>
              <Textarea id="project_desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy}>
                {busy && <Loader2Icon className="animate-spin" />}
                Create project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ProjectCard({ project, me }: { project: OrgProject; me: string }) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [busy, setBusy] = useState(false)
  const [lastLink, setLastLink] = useState<string | null>(null)

  async function invite(e: React.FormEvent) {
    e.preventDefault()
    if (!project.adminRoleId) return
    setBusy(true)
    const res = await createInvite(project.id, email, project.adminRoleId)
    setBusy(false)
    if (!res.ok) return toast.error(res.error)
    setLastLink(res.link ?? null)
    toast.success(res.emailed ? `Invitation emailed to ${email}` : `Invitation created. Email not sent: ${res.emailNote}. Copy the link instead.`)
    setEmail("")
    router.refresh()
  }

  return (
    <Card data-testid={`project-card-${project.name}`}>
      <CardHeader>
        <CardTitle>{project.name}</CardTitle>
        {project.description && <CardDescription>{project.description}</CardDescription>}
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <div>
          <p className="mb-1 font-medium">Project Managers</p>
          {project.admins.length === 0 && project.pendingAdminInvites.length === 0 && <p className="text-muted-foreground">None yet. Invite one below.</p>}
          <ul className="grid gap-1">
            {project.admins.map((a) => (
              <li key={a.id} className="flex items-center gap-2">
                {a.name} {a.id === me && <Badge variant="secondary">you</Badge>}
              </li>
            ))}
            {project.pendingAdminInvites.map((i) => (
              <li key={i.id} className="flex items-center gap-2 text-muted-foreground">
                {i.email} <Badge variant="outline">invited</Badge>
              </li>
            ))}
          </ul>
        </div>
        <form onSubmit={invite} className="flex gap-2">
          <Input
            type="email"
            required
            placeholder="employee@company.com"
            aria-label={`Invite Project Manager to ${project.name}`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={busy}>
            {busy ? <Loader2Icon className="animate-spin" /> : <MailPlusIcon />}
            Invite PM
          </Button>
        </form>
        {lastLink && <CopyLink link={lastLink} />}
      </CardContent>
      <CardFooter className="justify-between gap-2">
        <span className="text-xs text-muted-foreground">{project.memberCount} member(s)</span>
        <span className="flex gap-1">
          <ConfirmDelete
            label="Delete"
            compact
            title={`Delete ${project.name}?`}
            description="This deletes the project with all its tasks, objectives, meetings and memberships. Type the project name to confirm."
            confirmText={project.name}
            onConfirm={async () => {
              const { error } = await getSupabaseBrowser().from("projects").delete().eq("id", project.id)
              if (error) {
                toast.error(error.message)
                return false
              }
              toast.success(`Project "${project.name}" deleted`)
              router.refresh()
              return true
            }}
          />
          <Button variant="ghost" size="sm" render={<Link href={`/p/${project.id}`} />}>
            Open <ArrowRightIcon />
          </Button>
        </span>
      </CardFooter>
    </Card>
  )
}

function ConfirmDelete({
  label,
  title,
  description,
  confirmText,
  onConfirm,
  compact,
}: {
  label: string
  title: string
  description: string
  confirmText: string
  onConfirm: () => Promise<boolean>
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  return (
    <>
      <Button variant={compact ? "ghost" : "destructive"} size={compact ? "sm" : "default"} onClick={() => setOpen(true)}>
        <Trash2Icon /> {label}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (!o) setTyped("")
        }}
      >
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              const ok = await onConfirm()
              setBusy(false)
              if (ok) setOpen(false)
            }}
          >
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="confirm_name">Type &quot;{confirmText}&quot;</Label>
              <Input id="confirm_name" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={busy || typed !== confirmText}>
                {busy && <Loader2Icon className="animate-spin" />}
                Delete permanently
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
