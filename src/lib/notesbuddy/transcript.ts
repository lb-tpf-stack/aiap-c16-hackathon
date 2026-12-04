/** Transcript helpers for NotesBuddy. Pure functions, safe on client and server. */

export const MAX_TRANSCRIPT_CHARS = 2_000_000
export const MIN_TRANSCRIPT_CHARS = 20
/** About 75k tokens per chunk: long meetings are split so no single request is huge. */
export const CHUNK_CHARS = 300_000

const TIMING = /^\s*(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{3}\s+-->\s+(\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{3}/

/**
 * Turns a WebVTT file into plain "Speaker: text" lines.
 * Drops the header, NOTE/STYLE/REGION blocks, cue ids and timings, and merges
 * consecutive cues from the same speaker.
 */
export function vttToText(vtt: string): string {
  const blocks = vtt.replace(/\r\n?/g, "\n").replace(/^﻿/, "").split(/\n{2,}/)
  const lines: { speaker: string | null; text: string }[] = []
  for (const block of blocks) {
    const rows = block.split("\n").filter((r) => r.trim() !== "")
    if (!rows.length) continue
    if (/^WEBVTT\b/.test(rows[0]) || /^(NOTE|STYLE|REGION)\b/.test(rows[0])) continue
    const timingIdx = rows.findIndex((r) => TIMING.test(r))
    if (timingIdx === -1) continue
    const text = rows.slice(timingIdx + 1).join(" ")
    if (!text.trim()) continue
    // <v Speaker Name>text</v>, or "Speaker: text"
    const voice = text.match(/<v(?:\.[^\s>]+)*\s+([^>]+)>/)
    let speaker: string | null = voice ? voice[1].trim() : null
    let body = text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()
    if (!speaker) {
      const colon = body.match(/^([A-Z][\w .'-]{0,40}):\s+(.*)$/)
      if (colon) {
        speaker = colon[1].trim()
        body = colon[2]
      }
    }
    const last = lines[lines.length - 1]
    if (last && last.speaker === speaker) last.text += " " + body
    else lines.push({ speaker, text: body })
  }
  return lines.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text)).join("\n")
}

/** Normalises pasted or .txt transcripts: unify newlines, trim trailing spaces, collapse blank runs. */
export function normaliseText(text: string): string {
  return text
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Splits a transcript into chunks on line boundaries, each at most `size` characters. */
export function chunkTranscript(text: string, size = CHUNK_CHARS): string[] {
  if (text.length <= size) return [text]
  const chunks: string[] = []
  let current = ""
  for (const line of text.split("\n")) {
    if (current && current.length + line.length + 1 > size) {
      chunks.push(current)
      current = ""
    }
    if (line.length > size) {
      for (let i = 0; i < line.length; i += size) chunks.push(line.slice(i, i + size))
      continue
    }
    current = current ? `${current}\n${line}` : line
  }
  if (current) chunks.push(current)
  return chunks
}
