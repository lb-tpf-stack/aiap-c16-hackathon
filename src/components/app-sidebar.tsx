"use client"

import { NotebookPenIcon, BellIcon, BellRingIcon, Building2Icon, CircleAlertIcon, FolderPlusIcon, LayoutDashboardIcon, ListChecksIcon, ListTodoIcon, Loader2Icon, TargetIcon, UsersIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"

import { NavMain } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import { useProject } from "@/components/project/project-context"
import { friendlyError } from "@/components/project/project-context"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function AppSidebar({ projects, ...props }: React.ComponentProps<typeof Sidebar> & { projects: { id: string; name: string }[] }) {
  const { project, unreadCount, me, orgName, isOrgOwner, isBlocked, tasks, can } = useProject()
  const router = useRouter()
  const base = `/p/${project.id}`
  const blockedCount = tasks.filter(isBlocked).length
  const reallocateCount = can("assign_tasks") ? tasks.filter((t) => t.needs_reallocation).length : 0

  const items = [
    { title: "Overview", url: base, icon: <LayoutDashboardIcon /> },
    { title: "My Tasks", url: `${base}/my-tasks`, icon: <ListTodoIcon /> },
    { title: "All Tasks", url: `${base}/tasks`, icon: <ListChecksIcon />, badge: reallocateCount || undefined },
    { title: "Objectives & Alignment", url: `${base}/objectives`, icon: <TargetIcon /> },
    { title: "NotesBuddy", url: `${base}/notes`, icon: <NotebookPenIcon /> },
    { title: "Blocked Items", url: `${base}/blocked`, icon: <CircleAlertIcon />, badge: blockedCount || undefined },
    { title: "Notifications", url: `${base}/notifications`, icon: <BellIcon />, badge: unreadCount || undefined },
    { title: "Members & Roles", url: `${base}/members`, icon: <UsersIcon /> },
  ]

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className="data-[slot=sidebar-menu-button]:p-1.5!" render={<Link href={base} />}>
              <BellRingIcon className="size-5! text-primary" />
              <span className="text-base font-semibold">Proddle</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="px-2 pt-1">
          <p className="mb-1 truncate text-xs text-muted-foreground">{orgName}</p>
          {projects.length > 1 ? (
            <NativeSelect
              aria-label="Switch project"
              value={project.id}
              className="w-full"
              onChange={(e) => {
                router.push(`/p/${e.target.value}`)
              }}
            >
              {projects.map((p) => (
                <NativeSelectOption key={p.id} value={p.id}>
                  {p.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <p className="truncate text-sm font-medium">{project.name}</p>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={items} />
        {!isOrgOwner && can("manage_roles") && <NewProjectButton orgId={project.org_id} />}
        {isOrgOwner && (
          <SidebarGroup className="mt-auto">
            <SidebarGroupLabel>Organisation</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton render={<Link href="/org" />}>
                    <Building2Icon />
                    <span>All projects</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={{ name: me.display_name || me.email, email: me.email, timezone: me.timezone || "UTC" }} />
      </SidebarFooter>
    </Sidebar>
  )
}

/** Project Managers can start another project in their organisation. They become its PM and the owner is added as Viewer. */
function NewProjectButton({ orgId }: { orgId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [busy, setBusy] = useState(false)

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { data, error } = await getSupabaseBrowser().rpc("create_project", { p_org: orgId, p_name: name.trim(), p_description: description.trim() || null })
    setBusy(false)
    if (error) return toast.error(friendlyError(error.message))
    toast.success(`Project "${name.trim()}" created`)
    setOpen(false)
    setName("")
    setDescription("")
    router.push(`/p/${data as string}`)
    router.refresh()
  }

  return (
    <SidebarGroup className="mt-auto">
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => setOpen(true)}>
              <FolderPlusIcon />
              <span>New project</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={create} className="grid gap-4">
            <DialogHeader>
              <DialogTitle>New project</DialogTitle>
              <DialogDescription>You become its Project Manager. The organisation owner is added as Viewer.</DialogDescription>
            </DialogHeader>
            <div className="grid gap-2">
              <Label htmlFor="np_name">Name</Label>
              <Input id="np_name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="np_desc">Description</Label>
              <Textarea id="np_desc" value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={busy || !name.trim()}>
                {busy && <Loader2Icon className="animate-spin" />}
                Create project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </SidebarGroup>
  )
}
