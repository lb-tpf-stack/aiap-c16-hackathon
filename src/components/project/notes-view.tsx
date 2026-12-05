"use client"

import { FileTextIcon, Loader2Icon, NotebookPenIcon, RotateCwIcon, UploadIcon } from "lucide-react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import { createMeetingNotes, processMeeting } from "@/app/p/[projectId]/notes/actions"
import { PriorityBadge, ReallocateBadge } from "@/components/project/badges"
import { useProject } from "@/components/project/project-context"
import { TaskDrawer } from "@/components/project/task-drawer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { DateTimePicker } from "@/components/ui/date-time-picker"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { MAX_TRANSCRIPT_CHARS, normaliseText, vttToText } from "@/lib/notesbuddy/transcript"
import { getSupabaseBrowser } from "@/lib/supabase/client"
import { formatInZone, zonedLocalToUtcIso } from "@/lib/time"
import type { Meeting, MeetingAction, MeetingSource } from "@/lib/types"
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

  const tasksByMeeting = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of actions) if (a.task_id) map.set(a.meeting_id, (map.get(a.meeting_id) ?? 0) + 1)
    return map
  }, [actions])

  const selected = meetings?.find((m) => m.id === selectedId) ?? null
  const select = (id: string) => router.replace(`/p/${project.id}/notes?meeting=${id}`, { scroll: false })
  // "Open task" shows the task drawer here, so closing it leaves the user on NotesBuddy.
  const openTaskId = params.get("task")
  const closeTask = () => {
    const sp = new URLSearchParams(params.toString())
    sp.delete("task")
    router.replace(`/p/${project.id}/notes${sp.size ? `?${sp}` : ""}`, { scroll: false })
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <NotebookPenIcon className="size-5 text-primary" /> NotesBuddy
          </h2>
          <p className="text-sm text-muted-foreground">
            Paste or upload a meeting transcript. NotesBuddy writes the summary and decisions, and turns each action into a task for the right person by role. When it is unsure, the Project Manager gets the task tagged Reallocate.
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
              const created = tasksByMeeting.get(m.id) ?? 0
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
                    {created > 0 && <Badge variant="secondary">{created} task{created === 1 ? "" : "s"}</Badge>}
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
      <TaskDrawer taskId={openTaskId} onClose={closeTask} />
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
  const { me, viewerTz, memberById, reloadTasks } = useProject()
  const supabase = getSupabaseBrowser()
  const [retrying, setRetrying] = useState(false)
  const [transcript, setTranscript] = useState<string | null>(null)
  const author = meeting.created_by ? memberById(meeting.created_by) : undefined
  const allocated = actions.filter((a) => a.status === "allocated" || a.status === "approved").length
  const reallocate = actions.filter((a) => a.allocation === "reallocate").length

  async function showTranscript() {
    const { data } = await supabase.from("meetings").select("transcript").eq("id", meeting.id).single()
    setTranscript(data?.transcript ?? "")
  }

  async function retry() {
    setRetrying(true)
    const res = await processMeeting(meeting.id)
    setRetrying(false)
    if (res.ok) toast.success(`NotesBuddy created ${res.actions ?? 0} task(s) for the team`)
    else toast.error(res.error ?? "Could not process the meeting")
    onChange()
    await reloadTasks()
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
            <CardTitle className="text-base">Actions</CardTitle>
            <CardDescription>
              {actions.length === 0
                ? "NotesBuddy found no follow-up actions."
                : `${allocated} of ${actions.length} became tasks for the team.${reallocate ? ` ${reallocate} went to the Project Manager to reallocate.` : ""}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {actions.map((a) => (
              <ActionRow key={a.id} action={a} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function ActionRow({ action }: { action: MeetingAction }) {
  const { project, milestones, viewerTz, memberById } = useProject()
  const assignee = action.assigned_to ? memberById(action.assigned_to) : undefined
  const assigneeName = assignee ? assignee.display_name || assignee.email : null
  const ms = milestones.find((m) => m.id === action.suggested_milestone_id)
  const how =
    action.allocation === "named"
      ? "named in the meeting"
      : action.allocation === "role"
        ? `${action.needed_role ?? "role"} with the fewest open tasks`
        : action.allocation === "reallocate"
          ? action.needed_role
            ? `no one available for ${action.needed_role}`
            : "no clear role"
          : null

  return (
    <div className="grid gap-1 rounded-lg border p-3 text-sm" data-testid="meeting-action" data-status={action.status} data-allocation={action.allocation ?? undefined}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{action.title}</span>
        <PriorityBadge priority={action.priority} />
        {action.needed_role && <Badge variant="outline">{action.needed_role}</Badge>}
        {action.allocation === "reallocate" && <ReallocateBadge />}
        {action.status === "pending" && <Badge variant="secondary">Not allocated yet</Badge>}
        {action.status === "rejected" && <Badge variant="outline">Rejected</Badge>}
      </div>
      {action.details && <p className="text-xs text-muted-foreground">{action.details}</p>}
      <p className="text-xs text-muted-foreground">
        {action.status === "allocated" || action.status === "approved" ? (
          <>
            {assigneeName ? (
              <>
                Assigned to <span className="font-medium text-foreground">{assigneeName}</span>
                {how ? ` (${how})` : ""}
              </>
            ) : (
              "Added to the Backlog"
            )}
          </>
        ) : action.status === "pending" ? (
          "Waiting for a milestone in this project before it can become a task."
        ) : (
          "Not turned into a task."
        )}
        {ms ? ` · Milestone: ${ms.title}` : ""}
        {action.suggested_due_at ? ` · Due ${formatInZone(action.suggested_due_at, viewerTz)}` : ""}
      </p>
      {action.task_id && (
        <Link
          href={`/p/${project.id}/notes?meeting=${action.meeting_id}&task=${action.task_id}`}
          scroll={false}
          className="text-xs font-medium text-primary hover:underline">
          Open task
        </Link>
      )}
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
      toast.success(`NotesBuddy created ${res.actions ?? 0} task(s) for the team`)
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
              <DateTimePicker id="nb_when" value={heldAt} onChange={setHeldAt} />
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
