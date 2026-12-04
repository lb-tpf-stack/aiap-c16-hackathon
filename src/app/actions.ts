"use server"

import { siteUrl } from "@/lib/env"
import { sendEmail } from "@/lib/email"
import { getSupabaseAdmin } from "@/lib/supabase/admin"
import { getSupabaseServer } from "@/lib/supabase/server"

export interface InviteResult {
  ok: boolean
  error?: string
  link?: string
  emailed?: boolean
  emailNote?: string
}

/** Creates a project invitation (permission checks run in the database) and emails the link. */
export async function createInvite(projectId: string, email: string, roleId: string): Promise<InviteResult> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase.rpc("create_invitation", { p_project: projectId, p_email: email, p_role: roleId })
  if (error) return { ok: false, error: error.message }
  const row = Array.isArray(data) ? data[0] : data
  if (!row?.token) return { ok: false, error: "Invitation was not created" }

  const link = `${siteUrl()}/invite/${row.token}`
  const { data: preview } = await supabase.rpc("get_invitation", { p_token: row.token })
  const p = Array.isArray(preview) ? preview[0] : preview
  const result = await sendEmail({
    to: email.trim().toLowerCase(),
    subject: `You're invited to ${p?.project_name ?? "a project"} on Proddle`,
    heading: `Join ${p?.project_name ?? "your team"} on Proddle`,
    body: `${p?.invited_by_name ?? "A teammate"} invited you to ${p?.project_name ?? "a project"} at ${p?.org_name ?? "their organisation"} as ${p?.role_name ?? "a member"}. The link expires in 7 days.`,
    ctaLabel: "Accept invitation",
    ctaUrl: link,
  })
  return { ok: true, link, emailed: result.sent, emailNote: result.reason }
}

/**
 * Emails any in-app notifications that have not been emailed yet (mentions and assignments).
 * Called after actions that create notifications. Uses the service-role key, server only.
 */
export async function deliverPendingEmails(): Promise<{ sent: number; skipped?: string }> {
  const supabase = await getSupabaseServer()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { sent: 0, skipped: "not signed in" }

  const admin = getSupabaseAdmin()
  if (!admin) return { sent: 0, skipped: "SUPABASE_SERVICE_ROLE_KEY is not configured" }
  if (!process.env.RESEND_API_KEY) return { sent: 0, skipped: "RESEND_API_KEY is not configured" }

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const { data: pending, error } = await admin
    .from("notifications")
    .select("id, kind, data, project_id, task_id, actor_id, user_id")
    .is("emailed_at", null)
    .gte("created_at", since)
    .limit(50)
  if (error || !pending?.length) return { sent: 0 }

  const ids = Array.from(new Set(pending.flatMap((n) => [n.user_id, n.actor_id]).filter(Boolean))) as string[]
  const { data: people } = await admin.from("profiles").select("id, email, display_name").in("id", ids)
  const byId = new Map((people ?? []).map((p) => [p.id, p]))

  let sent = 0
  for (const n of pending) {
    // Claim the row first so concurrent calls never double-send.
    const { data: claimed } = await admin
      .from("notifications")
      .update({ emailed_at: new Date().toISOString() })
      .eq("id", n.id)
      .is("emailed_at", null)
      .select("id")
    if (!claimed?.length) continue

    const to = byId.get(n.user_id)
    const actor = n.actor_id ? byId.get(n.actor_id) : undefined
    if (!to?.email) continue
    const who = actor?.display_name || actor?.email || "A teammate"
    const title = (n.data as { title?: string })?.title ?? "a task"
    const excerpt = (n.data as { excerpt?: string })?.excerpt
    const url =
      n.kind === "actions_to_review"
        ? `${siteUrl()}/p/${n.project_id}/notes?meeting=${(n.data as { meeting_id?: string })?.meeting_id ?? ""}`
        : `${siteUrl()}/p/${n.project_id}/tasks?task=${n.task_id}`
    const res = await sendEmail(
      n.kind === "actions_to_review"
        ? { to: to.email, subject: `Meeting actions to review: "${title}"`, heading: "Actions waiting for your review", body: excerpt ?? `Suggested actions from "${title}" need your review.`, ctaLabel: "Review actions", ctaUrl: url }
        : n.kind === "mention"
        ? { to: to.email, subject: `${who} mentioned you on "${title}"`, heading: `${who} mentioned you`, body: excerpt ? `"${excerpt}"` : `On "${title}".`, ctaLabel: "Open task", ctaUrl: url }
        : { to: to.email, subject: `${who} assigned you "${title}"`, heading: "You have a new task", body: `${who} made you the owner of "${title}".`, ctaLabel: "Open task", ctaUrl: url }
    )
    if (res.sent) sent++
    else await admin.from("notifications").update({ emailed_at: null }).eq("id", n.id)
  }
  return { sent }
}
