"use client"

import { CheckIcon, FileTextIcon, Loader2Icon, NotebookPenIcon, RotateCwIcon, UploadIcon, XIcon } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { createMeetingNotes, processMeeting } from "@/app/p/[projectId]/notes/actions"
import { PriorityBadge } from "@/components/project/badges"
import { friendlyError, useProject } from "@/components/project/project-context"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { MAX_TRANSCRIPT_CHARS, normaliseText, vttToText } from "@/lib/notesbuddy/transcript"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { formatInZone, utcIsoToZonedLocal, zonedLocalToUtcIso } from "@/lib/time"
import { PRIORITIES, type Meeting, type MeetingAction, type MeetingSource, type TaskPriority } from "@/lib/types"
import { cn } from "@/lib/utils"

type MeetingRow = Omit<Meeting, "transcript">

export function NotesView() {
  const { project, can, viewerTz } = useProject()
  const supabase = getSupabaseBrowser()
  const router = useRouter()
  const params = useSearchParams()
  const [meetings, setMeetings] = useState<MeetingRow[] | null>(null)
  const [actions, setActions] = useState<MeetingAction[]>([])
  const [open, setOpen] = useState(false)
  const selectedId = params.get("meeting") ?? meetings?.[0]?.id ?? null

  const load = useCallback(async () => {
    const [m, a] = await Promise.all([
      supabase
        .from("meetings")
        .select("id, project_id, title, held_at, source, status, summary, decisions, error, created_by, created_at, processed_at")
        .eq("project_id", project.id)
        .order("held_at", { ascending: false }),
      supabase.from("meeting_actions").select("*").eq("project_id", project.id).order("position"),
    ])
    if (m.error) toast.error(m.error.message)
    setMeetings((m.data as MeetingRow[]) ?? [])
    setActions((a.data as MeetingAction[]) ?? [])
  }, [supabase, project.id])

  useEffect(() => {
    // Initial fetch; later updates arrive through the realtime channel below.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
    const channel = supabase
      .channel(`notes:${project.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "meetings", filter: `project_id=eq.${project.id}` }, () => void load())
      .on("postgres_changes", { event: "*", schema: "public", table: "meeting_actions", filter: `project_id=eq.${project.id}` }, () => void load())
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [supabase, project.id, load])

  const pendingByMeeting = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of actions) if (a.status === "pending") map.set(a.meeting_id, (map.get(a.meeting_id) ?? 0) + 1)
    return map
  }, [actions])

  const selected = meetings?.find((m) => m.id === selectedId) ?? null
  const select = (id: string) => router.replace(`/p/${project.id}/notes?meeting=${id}`, { scroll: false })

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <NotebookPenIcon className="size-5 text-primary" /> NotesBuddy
          </h2>
          <p className="text-sm text-muted-foreground">
            Paste or upload a meeting transcript. NotesBuddy writes the summary, decisions and suggested actions. A Project Admin approves each action before it becomes a task.
          </p>
        </div>
        {can("create_tasks") && (
          <Button onClick={() => setOpen(true)}>
            <UploadIcon /> Add meeting notes
          </Button>
        )}
      </div>

      {meetings === null ? (
        <Skeleton className="h-40 w-full" />
      ) : meetings.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No meetings yet. {can("create_tasks") ? "Add a transcript to get started." : "Someone with permission to create tasks can add one."}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <nav aria-label="Meetings" className="grid content-start gap-2">
            {meetings.map((m) => {
              const pending = pendingByMeeting.get(m.id) ?? 0
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => select(m.id)}
                  aria-current={m.id === selectedId || undefined}
                  className={cn(
                    "grid gap-1 rounded-lg border bg-card p-3 text-left text-sm transition-colors hover:bg-accent",
                    m.id === selectedId && "border-primary ring-1 ring-primary"
                  )}
                >
                  <span className="font-medium">{m.title}</span>
                  <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {formatInZone(m.held_at, viewerTz)}
                    <MeetingStatus status={m.status} />
                    {pending > 0 && <Badge variant="secondary">{pending} to review</Badge>}
                  </span>
                </button>
              )
            })}
          </nav>
          {selected ? (
            <MeetingDetail meeting={selected} actions={actions.filter((a) => a.meeting_id === selected.id)} onChange={load} />
          ) : (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">Choose a meeting.</CardContent>
            </Card>
          )}
        </div>
      )}

      <AddNotesDialog
        open={open}
        onOpenChange={setOpen}
        onCreated={(id) => {
          void load()
          select(id)
        }}
      />
    </div>
  )
}

function MeetingStatus({ status }: { status: Meeting["status"] }) {
  if (status === "ready") return null
  return status === "processing" ? (
    <Badge variant="outline">
      <Loader2Icon className="animate-spin" /> Processing
    </Badge>
  ) : (
    <Badge variant="destructive">Failed</Badge>
  )
}

function MeetingDetail({ meeting, actions, onChange }: { meeting: MeetingRow; actions: MeetingAction[]; onChange: () => void }) {
  const { me, viewerTz, can, memberById } = useProject()
  const supabase = getSupabaseBrowser()
  const [retrying, setRetrying] = useState(false)
  const [transcript, setTranscript] = useState<string | null>(null)
  const author = meeting.created_by ? memberById(meeting.created_by) : undefined
  const reviewer = can("review_actions")
  const pending = actions.filter((a) => a.status === "pending").length

  async function showTranscript() {
    const { data } = await supabase.from("meetings").select("transcript").eq("id", meeting.id).single()
    setTranscript(data?.transcript ?? "")
  }

  async function retry() {
    setRetrying(true)
    const res = await processMeeting(meeting.id)
    setRetrying(false)
    if (res.ok) toast.success(`NotesBuddy found ${res.actions ?? 0} action(s)`)
    else toast.error(res.error ?? "Could not process the meeting")
    onChange()
  }

  return (
    <div className="grid min-w-0 content-start gap-4" data-testid="meeting-detail">
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{meeting.title}</CardTitle>
          <CardDescription>
            {formatInZone(meeting.held_at, viewerTz, { withZone: true })} · added by {author?.display_name || author?.email || "a teammate"} ·{" "}
            {meeting.source === "vtt" ? ".vtt file" : meeting.source === "txt" ? ".txt file" : "pasted text"}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm">
          {meeting.status === "processing" && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" /> NotesBuddy is reading the transcript. This usually takes under a minute.
            </p>
          )}
          {meeting.status === "failed" && (
            <div className="grid gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p role="alert">{meeting.error ?? "Processing failed."}</p>
              {meeting.created_by === me.id && (
                <Button size="sm" variant="outline" className="justify-self-start" onClick={retry} disabled={retrying}>
                  {retrying ? <Loader2Icon className="animate-spin" /> : <RotateCwIcon />} Try again
                </Button>
              )}
            </div>
          )}
          {meeting.summary && (
            <section className="grid gap-1">
              <h3 className="font-medium">Summary</h3>
              <p className="whitespace-pre-line text-muted-foreground" data-testid="meeting-summary">
                {meeting.summary}
              </p>
            </section>
          )}
          {meeting.status === "ready" && (
            <section className="grid gap-1">
              <h3 className="font-medium">Decisions</h3>
              {meeting.decisions.length ? (
                <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                  {meeting.decisions.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">No decisions recorded.</p>
              )}
            </section>
          )}
          <div>
            {transcript === null ? (
              <Button variant="link" className="h-auto p-0" onClick={showTranscript}>
                <FileTextIcon /> Show transcript
              </Button>
            ) : (
              <pre className="max-h-72 overflow-auto rounded-md border bg-muted/40 p-3 text-xs whitespace-pre-wrap">{transcript}</pre>
            )}
          </div>
        </CardContent>
      </Card>

      {meeting.status === "ready" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Suggested actions</CardTitle>
            <CardDescription>
              {actions.length === 0
                ? "NotesBuddy found no follow-up actions."
                : reviewer
                  ? `${pending} waiting for your review. Approved actions become Backlog tasks so the team can assign or take them.`
                  : `${pending} waiting for a Project Admin to review.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {actions.map((a) => (
              <ActionRow key={a.id} action={a} canReview={reviewer} onChange={onChange} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function ActionRow({ action, canReview, onChange }: { action: MeetingAction; canReview: boolean; onChange: () => void }) {
  const { project, objectives, milestones, viewerTz, memberById, reloadTasks } = useProject()
  const supabase = getSupabaseBrowser()
  const router = useRouter()
  const [title, setTitle] = useState(action.title)
  const [milestoneId, setMilestoneId] = useState(action.suggested_milestone_id ?? "")
  const [priority, setPriority] = useState<TaskPriority>(action.priority)
  const [due, setDue] = useState(action.suggested_due_at ? utcIsoToZonedLocal(action.suggested_due_at, viewerTz) : "")
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null)
  const owner = action.suggested_owner_id ? memberById(action.suggested_owner_id) : undefined
  const reviewerPerson = action.reviewed_by ? memberById(action.reviewed_by) : undefined
  const id = action.id.slice(0, 8)

  async function review(approve: boolean) {
    if (approve && !milestoneId) return toast.error("Choose a milestone before approving.")
    setBusy(approve ? "approve" : "reject")
    const { error } = await supabase.rpc("review_meeting_action", {
      p_action: action.id,
      p_approve: approve,
      p_title: approve ? title : null,
      p_milestone: approve ? milestoneId : null,
      p_priority: approve ? priority : null,
      p_due_at: approve && due ? zonedLocalToUtcIso(due, viewerTz) : null,
    })
    setBusy(null)
    if (error) return toast.error(friendlyError(error.message))
    toast.success(approve ? "Approved: added to the Backlog" : "Action rejected")
    onChange()
    if (approve) await reloadTasks()
    router.refresh() // updates the sidebar's review count
  }

  const suggestion = (
    <p className="text-xs text-muted-foreground">
      Suggested owner:{" "}
      {action.suggested_owner_name ? (
        <>
          {action.suggested_owner_name}
          {!owner && " (not on this project)"}
        </>
      ) : (
        "none"
      )}
      {action.details ? ` · ${action.details}` : ""}
    </p>
  )

  if (action.status !== "pending" || !canReview) {
    const ms = milestones.find((m) => m.id === action.suggested_milestone_id)
    return (
      <div className="grid gap-1 rounded-lg border p-3 text-sm" data-testid="meeting-action" data-status={action.status}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{action.title}</span>
          <PriorityBadge priority={action.priority} />
          {action.status === "approved" && <Badge>Approved</Badge>}
          {action.status === "rejected" && <Badge variant="outline">Rejected</Badge>}
          {action.status === "pending" && <Badge variant="secondary">Waiting for review</Badge>}
        </div>
        {suggestion}
        <p className="text-xs text-muted-foreground">
          {ms ? `Milestone: ${ms.title}` : "No milestone yet"}
          {action.suggested_due_at ? ` · Due ${formatInZone(action.suggested_due_at, viewerTz)}` : ""}
          {reviewerPerson && action.reviewed_at
            ? ` · ${action.status === "approved" ? "Approved" : "Rejected"} by ${reviewerPerson.display_name || reviewerPerson.email}`
            : ""}
        </p>
        {action.task_id && (
          <Link href={`/p/${project.id}/tasks?task=${action.task_id}`} className="text-xs font-medium text-primary hover:underline">
            Open task
          </Link>
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-3 rounded-lg border p-3 text-sm" data-testid="meeting-action" data-status="pending">
      <div className="grid gap-1.5">
        <Label htmlFor={`ma_title_${id}`}>Action</Label>
        <Input id={`ma_title_${id}`} value={title} onChange={(e) => setTitle(e.target.value)} />
        {suggestion}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`ma_ms_${id}`}>Milestone</Label>
          <NativeSelect id={`ma_ms_${id}`} value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} className="w-full">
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
        <div className="grid gap-1.5">
          <Label htmlFor={`ma_pr_${id}`}>Priority</Label>
          <NativeSelect id={`ma_pr_${id}`} value={priority} onChange={(e) => setPriority(e.target.value as TaskPriority)} className="w-full">
            {PRIORITIES.map((p) => (
              <NativeSelectOption key={p.value} value={p.value}>
                {p.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`ma_due_${id}`}>Due ({viewerTz.replace(/_/g, " ")})</Label>
          <Input id={`ma_due_${id}`} type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => review(true)} disabled={busy !== null || !title.trim()}>
          {busy === "approve" ? <Loader2Icon className="animate-spin" /> : <CheckIcon />} Approve
        </Button>
        <Button size="sm" variant="outline" onClick={() => review(false)} disabled={busy !== null}>
          {busy === "reject" ? <Loader2Icon className="animate-spin" /> : <XIcon />} Reject
        </Button>
      </div>
    </div>
  )
}

function AddNotesDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const { project, viewerTz } = useProject()
  const [title, setTitle] = useState("")
  const [heldAt, setHeldAt] = useState("")
  const [mode, setMode] = useState<"paste" | "file">("paste")
  const [pasted, setPasted] = useState("")
  const [file, setFile] = useState<{ name: string; source: MeetingSource; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const text = mode === "paste" ? normaliseText(pasted) : (file?.text ?? "")
  const source: MeetingSource = mode === "paste" ? "paste" : (file?.source ?? "txt")

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (!f) return setFile(null)
    const ext = f.name.toLowerCase().split(".").pop()
    if (ext !== "txt" && ext !== "vtt") {
      e.target.value = ""
      return toast.error("Only .txt and .vtt transcripts are supported.")
    }
    if (f.size > MAX_TRANSCRIPT_CHARS * 2) {
      e.target.value = ""
      return toast.error("That file is too large.")
    }
    const raw = await f.text()
    const parsed = ext === "vtt" ? vttToText(raw) : normaliseText(raw)
    setFile({ name: f.name, source: ext, text: parsed })
    if (!title) setTitle(f.name.replace(/\.(txt|vtt)$/i, "").replace(/[_-]+/g, " "))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (text.length < 20) return toast.error("Add a transcript first.")
    setBusy(true)
    const res = await createMeetingNotes({
      projectId: project.id,
      title,
      heldAt: heldAt ? zonedLocalToUtcIso(heldAt, viewerTz) : new Date().toISOString(),
      source,
      transcript: text,
    })
    setBusy(false)
    if (res.meetingId) onCreated(res.meetingId)
    if (!res.ok) {
      toast.error(res.error ?? "NotesBuddy could not process the transcript.")
      // Keep the form if nothing was saved; otherwise the meeting page shows the error and a retry.
      if (!res.meetingId) return
    } else {
      toast.success(`NotesBuddy found ${res.actions ?? 0} action(s) for review`)
    }
    setTitle("")
    setHeldAt("")
    setPasted("")
    setFile(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add meeting notes</DialogTitle>
            <DialogDescription>Paste the transcript or upload a .txt or .vtt file. Only share transcripts that everyone in the meeting agreed to record.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="nb_title">Meeting title</Label>
              <Input id="nb_title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Weekly launch sync" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="nb_when">When ({viewerTz.replace(/_/g, " ")})</Label>
              <Input id="nb_when" type="datetime-local" value={heldAt} onChange={(e) => setHeldAt(e.target.value)} />
            </div>
          </div>
          <Tabs value={mode} onValueChange={(v) => setMode(v as "paste" | "file")}>
            <TabsList>
              <TabsTrigger value="paste">Paste text</TabsTrigger>
              <TabsTrigger value="file">Upload .txt / .vtt</TabsTrigger>
            </TabsList>
            <TabsContent value="paste" className="grid gap-2 pt-2">
              <Label htmlFor="nb_text">Transcript</Label>
              <Textarea
                id="nb_text"
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                className="max-h-80 min-h-48 font-mono text-xs"
                placeholder={"Priya: I'll add release branches to the symbols job by Friday.\nMarcus: Great, then we can submit the beta."}
              />
            </TabsContent>
            <TabsContent value="file" className="grid gap-2 pt-2">
              <Label htmlFor="nb_file">Transcript file</Label>
              <Input id="nb_file" type="file" accept=".txt,.vtt,text/plain,text/vtt" onChange={onFile} />
              {file && (
                <p className="text-xs text-muted-foreground">
                  {file.name}: {file.text.length.toLocaleString()} characters{file.source === "vtt" ? " after removing timestamps" : ""}.
                </p>
              )}
            </TabsContent>
          </Tabs>
          <DialogFooter className="items-center gap-3">
            {busy && <span className="text-xs text-muted-foreground">Reading the transcript. This can take up to a minute.</span>}
            <Button type="submit" disabled={busy || text.length < 20}>
              {busy ? <Loader2Icon className="animate-spin" /> : <NotebookPenIcon />} Summarise with NotesBuddy
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
