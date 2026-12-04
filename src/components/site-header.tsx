"use client"

import { usePathname } from "next/navigation"

import { useProject } from "@/components/project/project-context"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { formatInZone } from "@/lib/time"
import { useEffect, useState } from "react"

const TITLES: Record<string, string> = {
  "": "Overview",
  "my-tasks": "My Tasks",
  tasks: "All Tasks",
  objectives: "Objectives & Alignment",
  blocked: "Blocked Items",
  notifications: "Notifications",
  notes: "NotesBuddy",
  members: "Members & Roles",
}

export function SiteHeader() {
  const pathname = usePathname()
  const { project, viewerTz } = useProject()
  const seg = pathname.split("/")[3] ?? ""
  const [now, setNow] = useState<string | null>(null)
  useEffect(() => {
    const tick = () => setNow(formatInZone(new Date().toISOString(), viewerTz, { withZone: true }))
    tick()
    const id = setInterval(tick, 30000)
    return () => clearInterval(id)
  }, [viewerTz])
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-2 h-4 data-vertical:self-auto" />
        <h1 className="truncate text-base font-medium">{TITLES[seg] ?? project.name}</h1>
        <span className="ml-auto hidden pr-36 text-xs text-muted-foreground sm:inline">{now}</span>
      </div>
    </header>
  )
}
