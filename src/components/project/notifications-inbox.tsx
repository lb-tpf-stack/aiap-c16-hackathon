"use client"

import { AtSignIcon, CheckCheckIcon, NotebookPenIcon, UserCheckIcon } from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"

import { useProject } from "@/components/project/project-context"
import { UserAvatar } from "@/components/project/user-avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { formatInZone, relativeFromNow } from "@/lib/time"
import type { Notification } from "@/lib/types"
import { cn } from "@/lib/utils"

export function NotificationsInbox() {
  const { me, memberById, viewerTz, setUnreadCount } = useProject()
  const supabase = getSupabaseBrowser()
  const [items, setItems] = useState<Notification[] | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("notifications").select("*").eq("user_id", me.id).order("created_at", { ascending: false }).limit(100)
    if (error) toast.error(error.message)
    const rows = (data as Notification[]) ?? []
    setItems(rows)
    setUnreadCount(rows.filter((n) => !n.read_at).length)
  }, [supabase, me.id, setUnreadCount])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const ch = supabase
      .channel(`inbox:${me.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${me.id}` }, () => void load())
      .subscribe()
    return () => {
      void supabase.removeChannel(ch)
    }
  }, [supabase, me.id, load])

  async function markRead(ids: string[]) {
    if (!ids.length) return
    const now = new Date().toISOString()
    setItems((prev) => prev?.map((n) => (ids.includes(n.id) ? { ...n, read_at: now } : n)) ?? null)
    const { error } = await supabase.from("notifications").update({ read_at: now }).in("id", ids)
    if (error) toast.error(error.message)
    void load()
  }

  const unread = items?.filter((n) => !n.read_at) ?? []

  return (
    <div className="grid max-w-3xl gap-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{unread.length} unread · mentions, assignments and meeting actions to review</p>
        <Button variant="outline" size="sm" disabled={!unread.length} onClick={() => void markRead(unread.map((n) => n.id))}>
          <CheckCheckIcon /> Mark all read
        </Button>
      </div>
      {items === null && <Skeleton className="h-24 w-full" />}
      {items?.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">You are all caught up.</CardContent>
        </Card>
      )}
      <ul className="grid gap-2">
        {items?.map((n) => {
          const actor = memberById(n.actor_id)
          const actorName = actor?.display_name || actor?.email || "A teammate"
          return (
            <li key={n.id} data-testid="notification" data-unread={!n.read_at || undefined}>
              <Card className={cn("py-3", !n.read_at && "border-primary/50 bg-primary/5")}>
                <CardContent className="flex items-start gap-3 px-4">
                  <UserAvatar name={actorName} className="size-8" />
                  <div className="grid flex-1 gap-0.5 text-sm">
                    {n.kind === "actions_to_review" ? (
                      <p>
                        <NotebookPenIcon className="mr-1 inline size-3.5 text-primary" />
                        <span className="font-medium">{actorName}</span> shared meeting notes with actions to review:{" "}
                        <Link
                          href={`/p/${n.project_id}/notes?meeting=${n.data?.meeting_id ?? ""}`}
                          className="font-medium text-primary hover:underline"
                          onClick={() => !n.read_at && void markRead([n.id])}
                        >
                          {n.data?.title ?? "a meeting"}
                        </Link>
                      </p>
                    ) : (
                      <p>
                      {n.kind === "mention" ? <AtSignIcon className="mr-1 inline size-3.5 text-primary" /> : <UserCheckIcon className="mr-1 inline size-3.5 text-primary" />}
                      <span className="font-medium">{actorName}</span> {n.kind === "mention" ? "mentioned you on" : "assigned you"}{" "}
                      <Link
                        href={`/p/${n.project_id}/tasks?task=${n.task_id}`}
                        className="font-medium text-primary hover:underline"
                        onClick={() => !n.read_at && void markRead([n.id])}
                      >
                        {n.data?.title ?? "a task"}
                      </Link>
                    </p>
                    )}
                    {n.data?.excerpt && <p className="text-muted-foreground">&ldquo;{n.data.excerpt}&rdquo;</p>}
                    <span className="text-xs text-muted-foreground" title={formatInZone(n.created_at, viewerTz, { withZone: true })}>
                      {relativeFromNow(n.created_at)}
                    </span>
                  </div>
                  {!n.read_at && (
                    <Button variant="ghost" size="sm" onClick={() => void markRead([n.id])}>
                      Mark read
                    </Button>
                  )}
                </CardContent>
              </Card>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
