"use client"

import { AlertTriangleIcon, CircleAlertIcon, ClockIcon, ListChecksIcon } from "lucide-react"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"

import { BlockedFlag, DueBadge, OwnerChip } from "@/components/project/badges"
import { objectiveProgress } from "@/components/project/progress-utils"
import { useProject } from "@/components/project/project-context"
import { UserAvatar } from "@/components/project/user-avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { dueState, formatInZone } from "@/lib/time"
import type { Task } from "@/lib/types"

export function Overview() {
  const { tasks, project, isBlocked, objectives, milestones, members, me, loading } = useProject()
  const base = `/p/${project.id}`
  const open = tasks.filter((t) => t.status !== "done")
  const overdue = open.filter((t) => dueState(t.due_at, false) === "overdue")
  const dueSoon = open.filter((t) => dueState(t.due_at, false) === "due_soon")
  const blocked = open.filter(isBlocked)
  const unassigned = open.filter((t) => !t.owner_id)
  const mine = open.filter((t) => t.owner_id === me.id)

  const attention = useMemo(() => {
    const seen = new Set<string>()
    const list: { task: Task; why: string }[] = []
    const add = (t: Task, why: string) => {
      if (seen.has(t.id)) return
      seen.add(t.id)
      list.push({ task: t, why })
    }
    blocked.forEach((t) => add(t, t.status === "blocked" ? "Blocked" : "Waiting on blockers"))
    overdue.forEach((t) => add(t, "Overdue"))
    unassigned.forEach((t) => add(t, "No owner"))
    return list
  }, [blocked, overdue, unassigned])

  const cards = [
    { label: "Open tasks", value: open.length, note: `${mine.length} owned by you`, icon: <ListChecksIcon />, href: `${base}/tasks?status=open` },
    { label: "Due in 48 hours", value: dueSoon.length, note: "Across every time zone", icon: <ClockIcon />, href: `${base}/tasks?status=open&due=due_soon` },
    { label: "Overdue", value: overdue.length, note: "Past due in UTC terms", icon: <AlertTriangleIcon />, href: `${base}/tasks?status=open&due=overdue` },
    { label: "Blocked", value: blocked.length, note: "Marked blocked or waiting", icon: <CircleAlertIcon />, href: `${base}/blocked` },
  ]

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-1 gap-4 *:data-[slot=card]:bg-linear-to-t *:data-[slot=card]:from-primary/5 *:data-[slot=card]:to-card *:data-[slot=card]:shadow-xs sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="@container/card" data-testid={`stat-${c.label}`}>
            <CardHeader>
              <CardDescription>{c.label}</CardDescription>
              <CardTitle className="text-3xl font-semibold tabular-nums">{loading ? "–" : c.value}</CardTitle>
              <CardAction className="text-muted-foreground [&_svg]:size-5">{c.icon}</CardAction>
            </CardHeader>
            <CardFooter className="justify-between text-sm text-muted-foreground">
              <span>{c.note}</span>
              <Link href={c.href} className="text-primary hover:underline">
                View
              </Link>
            </CardFooter>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3" data-testid="needs-attention">
          <CardHeader>
            <CardTitle>Blocked / Needs attention</CardTitle>
            <CardDescription>Blocked work first, then overdue, then tasks nobody owns.</CardDescription>
            <CardAction>
              <Badge variant={attention.length ? "destructive" : "secondary"}>{attention.length}</Badge>
            </CardAction>
          </CardHeader>
          <CardContent>
            {attention.length === 0 ? (
              <p className="text-sm text-muted-foreground">All clear. Nothing is blocked, overdue or unowned.</p>
            ) : (
              <ul className="grid gap-2">
                {attention.slice(0, 8).map(({ task, why }) => (
                  <li key={task.id} className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm">
                    <Badge variant={why === "No owner" ? "outline" : "destructive"}>{why}</Badge>
                    <Link href={`${base}/tasks?task=${task.id}`} className="font-medium hover:text-primary hover:underline">
                      {task.title}
                    </Link>
                    <BlockedFlag task={task} />
                    <span className="ml-auto flex items-center gap-2">
                      <OwnerChip ownerId={task.owner_id} compact />
                      <DueBadge task={task} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Objectives</CardTitle>
            <CardDescription>Progress rolls up from task status.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {objectives.length === 0 && <p className="text-sm text-muted-foreground">No objectives yet.</p>}
            {objectives.map((o) => {
              const p = objectiveProgress(tasks, milestones, o.id)
              return (
                <Link key={o.id} href={`${base}/objectives`} className="grid gap-1.5">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="font-medium">{o.title}</span>
                    <span className="text-muted-foreground tabular-nums">{p.percent}%</span>
                  </div>
                  <Progress value={p.percent} aria-label={`${o.title} progress`} />
                  <span className="text-xs text-muted-foreground">
                    {p.done} of {p.total} tasks done
                  </span>
                </Link>
              )
            })}
          </CardContent>
        </Card>
      </div>

      <TeamClocks members={members} />
    </div>
  )
}

function TeamClocks({ members }: { members: ReturnType<typeof useProject>["members"] }) {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    // Clock starts after hydration so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNow(new Date())
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])
  const people = members.filter((m) => m.role || m.isOrgOwner)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Team time</CardTitle>
        <CardDescription>Local time for everyone on this project, so you know who is online.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {people.map((m) => {
          const tz = m.timezone || "UTC"
          const hour = now ? Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(now)) : 12
          const working = hour >= 9 && hour < 18
          return (
            <div key={m.id} className="flex items-center gap-2 rounded-md border p-2 text-sm">
              <UserAvatar name={m.display_name || m.email} className="size-8" />
              <div className="grid min-w-0">
                <span className="truncate font-medium">{m.display_name || m.email}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {m.role?.name ?? "Org owner"} · {tz.replace(/_/g, " ")}
                </span>
              </div>
              <div className="ml-auto text-right">
                <div className="tabular-nums">{now ? formatInZone(now.toISOString(), tz).split(", ")[1] : "--:--"}</div>
                <Badge variant={working ? "secondary" : "outline"} className="text-[10px]">
                  {working ? "Working hours" : "Off hours"}
                </Badge>
              </div>
            </div>
          )
        })}
      </CardContent>
    </Card>
  )
}
