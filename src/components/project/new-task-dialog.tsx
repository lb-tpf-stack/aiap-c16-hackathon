"use client"

import { Loader2Icon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { useProject } from "@/components/project/project-context"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { zonedLocalToUtcIso } from "@/lib/time"
import { ACTIVE_STATUSES, PRIORITIES, STATUSES, type TaskPriority, type TaskStatus } from "@/lib/types"

export function NewTaskDialog({ open, onOpenChange, defaultMilestoneId }: { open: boolean; onOpenChange: (o: boolean) => void; defaultMilestoneId?: string }) {
  const { objectives, milestones, members, me, can, createTask, viewerTz } = useProject()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [milestoneId, setMilestoneId] = useState(defaultMilestoneId ?? "")
  const [ownerId, setOwnerId] = useState(me.id)
  const [status, setStatus] = useState<TaskStatus>("todo")
  const [priority, setPriority] = useState<TaskPriority>("medium")
  const [due, setDue] = useState("")
  const [busy, setBusy] = useState(false)

  const canAssign = can("assign_tasks")
  const assignable = members.filter((m) => m.role || m.isOrgOwner)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!milestoneId) return toast.error("Pick a milestone. Every task rolls up to an objective.")
    if (ACTIVE_STATUSES.includes(status) && !ownerId) return toast.error("Active tasks need an owner. Pick one, or use Backlog.")
    setBusy(true)
    const row = await createTask({
      title: title.trim(),
      description: description.trim() || null,
      milestone_id: milestoneId,
      owner_id: ownerId || null,
      status,
      priority,
      due_at: due ? zonedLocalToUtcIso(due, viewerTz) : null,
    })
    setBusy(false)
    if (row) {
      toast.success("Task created")
      setTitle("")
      setDescription("")
      setDue("")
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New task</DialogTitle>
            <DialogDescription>Every task has one owner and links to a milestone.</DialogDescription>
          </DialogHeader>
          {milestones.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This project has no milestones yet. {can("manage_objectives") ? "Create an objective and a milestone first, under Objectives & Alignment." : "Ask your Project Manager to add one."}
            </p>
          ) : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="nt_title">Title</Label>
                <Input id="nt_title" required value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="nt_desc">Description</Label>
                <Textarea id="nt_desc" value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="nt_ms">Milestone</Label>
                <NativeSelect id="nt_ms" required value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} className="w-full">
                  <NativeSelectOption value="">Choose a milestone</NativeSelectOption>
                  {objectives.map((o) => (
                    <NativeSelectOptGroup key={o.id} label={o.title}>
                      {milestones
                        .filter((m) => m.objective_id === o.id)
                        .map((m) => (
                          <NativeSelectOption key={m.id} value={m.id}>
                            {m.title}
                          </NativeSelectOption>
                        ))}
                    </NativeSelectOptGroup>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="grid gap-2">
                  <Label htmlFor="nt_owner">Owner</Label>
                  <NativeSelect id="nt_owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="w-full">
                    <NativeSelectOption value="">Unassigned</NativeSelectOption>
                    {(canAssign ? assignable : assignable.filter((m) => m.id === me.id)).map((m) => (
                      <NativeSelectOption key={m.id} value={m.id}>
                        {m.display_name || m.email}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="nt_status">Status</Label>
                  <NativeSelect id="nt_status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} className="w-full">
                    {STATUSES.filter((s) => s.value !== "blocked" && s.value !== "done").map((s) => (
                      <NativeSelectOption key={s.value} value={s.value}>
                        {s.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="nt_priority">Priority</Label>
                  <NativeSelect id="nt_priority" value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} className="w-full">
                    {PRIORITIES.map((p) => (
                      <NativeSelectOption key={p.value} value={p.value}>
                        {p.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="nt_due">Due ({viewerTz.replace(/_/g, " ")})</Label>
                  <DateTimePicker id="nt_due" value={due} onChange={setDue} />
                </div>
              </div>
            </>
          )}
          <DialogFooter>
            <Button type="submit" disabled={busy || milestones.length === 0}>
              {busy && <Loader2Icon className="animate-spin" />}
              Create task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
