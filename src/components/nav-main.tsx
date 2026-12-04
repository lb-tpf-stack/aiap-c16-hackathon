"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

import { NewTaskDialog } from "@/components/project/new-task-dialog"
import { useProject } from "@/components/project/project-context"
import { CirclePlusIcon } from "lucide-react"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export function NavMain({ items }: { items: { title: string; url: string; icon?: React.ReactNode; badge?: number }[] }) {
  const pathname = usePathname()
  const { can } = useProject()
  const [open, setOpen] = useState(false)
  return (
    <SidebarGroup>
      <SidebarGroupContent className="flex flex-col gap-2">
        {can("create_tasks") && (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip="New task"
                onClick={() => setOpen(true)}
                className="min-w-8 bg-primary text-primary-foreground duration-200 ease-linear hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground"
              >
                <CirclePlusIcon />
                <span>New task</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
        <SidebarMenu>
          {items.map((item) => (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton tooltip={item.title} isActive={pathname === item.url} render={<Link href={item.url} />}>
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
              {item.badge ? <SidebarMenuBadge data-testid={`badge-${item.title}`}>{item.badge}</SidebarMenuBadge> : null}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
      <NewTaskDialog open={open} onOpenChange={setOpen} />
    </SidebarGroup>
  )
}
