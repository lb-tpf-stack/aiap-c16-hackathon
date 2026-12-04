"use server"

import { deliverPendingEmails } from "@/app/actions"
import { analyzeTranscript, NotesBuddyError } from "@/lib/notesbuddy/analyze"
import { MAX_TRANSCRIPT_CHARS, MIN_TRANSCRIPT_CHARS, normaliseText } from "@/lib/notesbuddy/transcript"
import { getSupabaseServer } from "@/lib/supabase/server"
import { utcIsoToZonedLocal, zonedLocalToUtcIso } from "@/lib/time"
import type { MeetingSource } from "@/lib/types"

export interface MeetingResult {
  ok: boolean
  meetingId?: string
  actions?: number
  error?: string
}

const DUE_TIME = "17:00" // suggested due dates land at 5 PM in the uploader's time zone

/** Saves a transcript, runs NotesBuddy on it, stores the summary and decisions, and turns actions into allocated tasks. */
export async function createMeetingNotes(input: {
  projectId: string
  title: string
  heldAt: string
  source: MeetingSource
  transcript: string
}): Promise<MeetingResult> {
  const transcript = normaliseText(input.transcript)
  if (transcript.length < MIN_TRANSCRIPT_CHARS) return { ok: false, error: "The transcript is too short to summarise." }
  if (transcript.length > MAX_TRANSCRIPT_CHARS) return { ok: false, error: "The transcript is too long (2 million characters at most)." }
  if (!["paste", "txt", "vtt"].includes(input.source)) return { ok: false, error: "Unsupported transcript type." }

  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "Please sign in again." }

  const { data: meeting, error } = await supabase
    .from("meetings")
    .insert({
      project_id: input.projectId,
      title: input.title.trim() || "Untitled meeting",
      held_at: input.heldAt,
      source: input.source,
      transcript,
      created_by: user.id,
    })
    .select("id")
    .single()
  if (error || !meeting) {
    return { ok: false, error: error?.code === "42501" ? "You need permission to create tasks to add meeting notes." : (error?.message ?? "Could not save the meeting.") }
  }
  return processMeeting(meeting.id)
}

/** Runs (or re-runs) the AI step for a meeting the current user uploaded. */
export async function processMeeting(meetingId: string): Promise<MeetingResult> {
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: "Please sign in again." }

  const { data: meeting } = await supabase.from("meetings").select("*").eq("id", meetingId).maybeSingle()
  if (!meeting) return { ok: false, error: "Meeting not found." }
  if (meeting.created_by !== user.id) return { ok: false, error: "Only the person who added these notes can process them." }
  if (meeting.status === "ready") return { ok: true, meetingId }
  if (meeting.status === "failed") {
    await supabase.from("meetings").update({ status: "processing", error: null }).eq("id", meetingId)
  }

  const [{ data: me }, { data: project }, { data: members }, { data: milestones }] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase.from("projects").select("name").eq("id", meeting.project_id).single(),
    supabase
      .from("project_members")
      .select("user_id, profiles!project_members_user_id_fkey(display_name, email), project_roles(name, is_viewer)")
      .eq("project_id", meeting.project_id),
    supabase.from("milestones").select("id, title").eq("project_id", meeting.project_id).order("created_at"),
  ])
  const { data: roleRows } = await supabase.from("project_roles").select("name, is_viewer").eq("project_id", meeting.project_id).order("created_at")
  const tz = me?.timezone || "UTC"
  type Row = {
    user_id: string
    profiles: { display_name: string | null; email: string } | null
    project_roles: { name: string; is_viewer: boolean } | null
  }
  // The Organisation Owner (Viewer) does not take work, so they are not offered to the AI.
  const people = ((members as unknown as Row[]) ?? [])
    .filter((m) => !m.project_roles?.is_viewer)
    .map((m) => ({
      id: m.user_id,
      name: m.profiles?.display_name || m.profiles?.email || "",
      role: m.project_roles?.name ?? "",
    }))
  const roles = (roleRows ?? []).filter((r) => !r.is_viewer).map((r) => r.name)

  try {
    const result = await analyzeTranscript(meeting.transcript, {
      projectName: project?.name ?? "",
      meetingTitle: meeting.title,
      meetingDate: utcIsoToZonedLocal(meeting.held_at, tz).slice(0, 10),
      team: people.filter((p) => p.name).map((p) => (p.role ? `${p.name} (${p.role})` : p.name)),
      roles,
      milestones: (milestones ?? []).map((m) => m.title),
    })

    const byName = new Map(people.map((p) => [p.name.toLowerCase(), p.id]))
    const byRole = new Map(roles.map((r) => [r.toLowerCase(), r]))
    // Tolerate "Priya Nair (Business Analyst)" coming back as an owner name.
    const ownerId = (name: string | null) => (name ? (byName.get(name.replace(/\s*\(.*\)\s*$/, "").trim().toLowerCase()) ?? null) : null)
    const byMilestone = new Map((milestones ?? []).map((m) => [m.title.toLowerCase(), m.id]))
    const rows = result.actions
      .filter((a) => a.title.trim())
      .map((a, i) => ({
        meeting_id: meetingId,
        project_id: meeting.project_id,
        position: i,
        title: a.title.trim().slice(0, 300),
        details: a.details.trim() || null,
        suggested_owner_name: a.owner_name?.trim() || null,
        suggested_owner_id: ownerId(a.owner_name),
        needed_role: a.role ? (byRole.get(a.role.trim().toLowerCase()) ?? a.role.trim().slice(0, 60)) : null,
        suggested_due_at: a.due_date && /^\d{4}-\d{2}-\d{2}$/.test(a.due_date) ? zonedLocalToUtcIso(`${a.due_date}T${DUE_TIME}`, tz) : null,
        suggested_milestone_id: a.milestone ? (byMilestone.get(a.milestone.trim().toLowerCase()) ?? null) : null,
        priority: a.priority,
      }))
    if (rows.length) {
      const { error: insertError } = await supabase.from("meeting_actions").insert(rows)
      if (insertError) throw new Error(insertError.message)
    }
    const { error: updateError } = await supabase
      .from("meetings")
      .update({ status: "ready", summary: result.summary, decisions: result.decisions, processed_at: new Date().toISOString() })
      .eq("id", meetingId)
    if (updateError) throw new Error(updateError.message)

    if (rows.length) {
      // Straight to the team: each action becomes a task for the right person (or the Project Manager to reallocate).
      const { error: allocateError } = await supabase.rpc("allocate_meeting_actions", { p_meeting: meetingId })
      if (allocateError) console.error("NotesBuddy allocation failed", allocateError)
      await deliverPendingEmails()
    }
    return { ok: true, meetingId, actions: rows.length }
  } catch (e) {
    const message = e instanceof NotesBuddyError ? e.message : "Something went wrong while processing the transcript. Please try again."
    if (!(e instanceof NotesBuddyError)) console.error("NotesBuddy processing failed", e)
    await supabase.from("meeting_actions").delete().eq("meeting_id", meetingId)
    await supabase.from("meetings").update({ status: "failed", error: message }).eq("id", meetingId)
    return { ok: false, meetingId, error: message }
  }
}
