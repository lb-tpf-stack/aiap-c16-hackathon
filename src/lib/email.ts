import "server-only"

export interface EmailResult {
  sent: boolean
  reason?: string
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)
}

/**
 * Sends an email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 * When RESEND_API_KEY is not set, nothing is sent and the caller is told why.
 */
export async function sendEmail(opts: { to: string; subject: string; heading: string; body: string; ctaLabel: string; ctaUrl: string }): Promise<EmailResult> {
  const key = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM || "Proddle <onboarding@resend.dev>"
  if (!key) return { sent: false, reason: "RESEND_API_KEY is not configured" }

  const html = `<div style="font-family:Open Sans,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f1419">
  <h2 style="margin:0 0 12px">${escapeHtml(opts.heading)}</h2>
  <p style="line-height:1.5;margin:0 0 20px">${escapeHtml(opts.body)}</p>
  <a href="${opts.ctaUrl}" style="display:inline-block;background:#1e9df1;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(opts.ctaLabel)}</a>
  <p style="color:#536471;font-size:12px;margin-top:24px">Sent by Proddle. If you did not expect this email you can ignore it.</p>
</div>`

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [opts.to], subject: opts.subject, html }),
    })
    if (!res.ok) return { sent: false, reason: `Resend returned ${res.status}: ${(await res.text()).slice(0, 200)}` }
    return { sent: true }
  } catch (e) {
    return { sent: false, reason: e instanceof Error ? e.message : "Network error" }
  }
}
