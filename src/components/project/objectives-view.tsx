"use client"

import { FlagIcon, Loader2Icon, PlusIcon, TargetIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"

import { OwnerChip } from "@/components/project/badges"
import { milestoneProgress, objectiveProgress } from "@/components/project/progress-utils"
import { friendlyError, useProject } from "@/components/project/project-context"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Progress } from "@/components/ui/progress"
import { Textarea } from "@/components/ui/textarea"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { formatInZone, zonedLocalToUtcIso } from "@/lib/time"

type Draft = { kind: "objective" } | { kind: "milestone"; objectiveId: string }

export function ObjectivesView() {
  const { objectives, milestones, tasks, can, project, viewerTz, isBlocked } = useProject()
  const [draft, setDraft] = useState<Draft | null>(null)
  const base = `/p/${project.id}`

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Objectives → milestones → tasks. Percentages update live as tasks move to Done.</p>
        {can("manage_objectives") && (
          <Button onClick={() => setDraft({ kind: "objective" })}>
            <PlusIcon /> New objective
          </Button>
        )}
      </div>

      {objectives.length === 0 && (
        <Card>
          <CardHeader>
            <CardTitle>No objectives yet</CardTitle>
            <CardDescription>Start with the outcome your team is working toward, then break it into milestones.</CardDescription>
          </CardHeader>
        </Card>
      )}

      {objectives.map((o) => {
        const op = objectiveProgress(tasks, milestones, o.id)
        const ms = milestones.filter((m) => m.objective_id === o.id)
        return (
          <Card key={o.id} data-testid="objective-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TargetIcon className="size-5 text-primary" /> {o.title}
              </CardTitle>
              <CardDescription>
                {o.description} {o.due_at && <>· Target {formatInZone(o.due_at, viewerTz)}</>}
              </CardDescription>
              <CardAction className="flex items-center gap-2">
                <OwnerChip ownerId={o.owner_id} />
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-1.5">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Objective progress</span>
                  <span className="tabular-nums" data-testid="objective-percent">
                    {op.percent}%
                  </span>
                </div>
                <Progress value={op.percent} aria-label={`${o.title} progress`} />
                <span className="text-xs text-muted-foreground">
                  {op.done} of {op.total} tasks done across {ms.length} milestone{ms.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {ms.map((m) => {
                  const mp = milestoneProgress(tasks, m.id)
                  const mt = tasks.filter((t) => t.milestone_id === m.id)
                  const blocked = mt.filter(isBlocked).length
                  return (
                    <div key={m.id} className="grid gap-2 rounded-lg border p-3" data-testid="milestone-card">
                      <div className="flex items-start gap-2">
                        <FlagIcon className="mt-0.5 size-4 text-muted-foreground" />
                        <div className="grid flex-1">
                          <span className="font-medium">{m.title}</span>
                          <span className="text-xs text-muted-foreground">{m.due_at ? `Due ${formatInZone(m.due_at, viewerTz)}` : "No due date"}</span>
                        </div>
                        <OwnerChip ownerId={m.owner_id} compact />
                      </div>
                      <Progress value={mp.percent} aria-label={`${m.title} progress`} />
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>
                          {mp.done}/{mp.total} done · {mp.percent}%
                        </span>
                        {blocked > 0 && <span className="text-destructive">{blocked} blocked</span>}
                      </div>
                      <ul className="grid gap-1 text-sm">
                        {mt.slice(0, 5).map((t) => (
                          <li key={t.id} className="flex items-center gap-2">
                            <span className={`size-1.5 rounded-full ${t.status === "done" ? "bg-chart-2" : isBlocked(t) ? "bg-destructive" : "bg-primary"}`} />
                            <Link href={`${base}/tasks?task=${t.id}`} className={`truncate hover:underline ${t.status === "done" ? "text-muted-foreground line-through" : ""}`}>
                              {t.title}
                            </Link>
                          </li>
                        ))}
                        {mt.length > 5 && <li className="text-xs text-muted-foreground">+{mt.length - 5} more</li>}
                      </ul>
                    </div>
                  )
                })}
                {can("manage_objectives") && (
                  <Button variant="outline" className="h-auto min-h-20 border-dashed" onClick={() => setDraft({ kind: "milestone", objectiveId: o.id })}>
                    <PlusIcon /> Add milestone
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}

      <GoalDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  )
}

function GoalDialog({ draft, onClose }: { draft: Draft | null; onClose: () => void }) {
  const { project, members, me, viewerTz, refreshStructure } = useProject()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [owner, setOwner] = useState(me.id)
  const [due, setDue] = useState("")
  const [busy, setBusy] = useState(false)
  const kind = draft?.kind ?? "objective"

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    setBusy(true)
    const row = {
      project_id: project.id,
      title: title.trim(),
      description: description.trim() || null,
      owner_id: owner || null,
      due_at: due ? zonedLocalToUtcIso(due, viewerTz) : null,
      created_by: me.id,
    }
    const supabase = getSupabaseBrowser()
    const { error } =
      draft.kind === "objective"
        ? await supabase.from("objectives").insert(row)
        : await supabase.from("milestones").insert({ ...row, objective_id: draft.objectiveId })
    setBusy(false)
    if (error) return toast.error(friendlyError(error.message))
    toast.success(draft.kind === "objective" ? "Objective created" : "Milestone created")
    setTitle("")
    setDescription("")
    setDue("")
    onClose()
    refreshStructure()
  }

  return (
    <Dialog open={Boolean(draft)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{kind === "objective" ? "New objective" : "New milestone"}</DialogTitle>
            <DialogDescription>{kind === "objective" ? "An outcome the whole team is aligned on." : "A checkpoint toward the objective. Tasks link to milestones."}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="g_title">Title</Label>
            <Input id="g_title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="g_desc">Description</Label>
            <Textarea id="g_desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="g_owner">Owner</Label>
              <NativeSelect id="g_owner" value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full">
                <NativeSelectOption value="">No owner</NativeSelectOption>
                {members.map((m) => (
                  <NativeSelectOption key={m.id} value={m.id}>
                    {m.display_name || m.email}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="g_due">Target date</Label>
              <DateTimePicker id="g_due" value={due} onChange={setDue} />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2Icon className="animate-spin" />}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
