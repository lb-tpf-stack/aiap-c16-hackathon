"use client"

import { NotebookPenIcon, BellIcon, BellRingIcon, Building2Icon, CircleAlertIcon, LayoutDashboardIcon, ListChecksIcon, ListTodoIcon, TargetIcon, UsersIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { NavMain } from "@/components/nav-main"
import { NavUser } from "@/components/nav-user"
import { useProject } from "@/components/project/project-context"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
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
  const { project, unreadCount, me, orgName, isOrgOwner, isBlocked, tasks, pendingReviews } = useProject()
  const router = useRouter()
  const base = `/p/${project.id}`
  const blockedCount = tasks.filter(isBlocked).length

  const items = [
    { title: "Overview", url: base, icon: <LayoutDashboardIcon /> },
    { title: "My Tasks", url: `${base}/my-tasks`, icon: <ListTodoIcon /> },
    { title: "All Tasks", url: `${base}/tasks`, icon: <ListChecksIcon /> },
    { title: "Objectives & Alignment", url: `${base}/objectives`, icon: <TargetIcon /> },
    { title: "NotesBuddy", url: `${base}/notes`, icon: <NotebookPenIcon />, badge: pendingReviews || undefined },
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
