# NotesBuddy (AI meeting notes)

_Last updated: 4 Dec 2026, 18:35 UTC_

NotesBuddy turns a meeting transcript into a summary, decisions and action items, and turns every action into a Proddle task allocated to the right person by role. It has its own page in the project sidebar.

> **Status: automatic allocation is built in [PR #4](https://github.com/lb-tpf-stack/aiap-c16-hackathon/pull/4), not merged yet.** The live app still uses the review-and-approve flow described at the end of this page until PR #4 is merged and the hosted setup script is run.

## How it works (after PR #4)

1. Anyone in the project who can create tasks pastes a transcript or uploads a `.txt` or `.vtt` file. Long transcripts are split into parts. No audio, speech-to-text, calendar or meeting bots.
2. Claude writes a summary, the decisions made and the actions. For each action it returns a title, details, a due date, a milestone, a priority, any person clearly named as taking it, and the **role needed**, picked from the project's roles.
3. **There is no approval step.** Each action becomes a To Do task straight away, allocated in this order:
   1. A team member clearly named in the meeting gets it.
   2. Otherwise, the member with the needed role who has the **fewest open tasks** gets it, so work is balanced between people with the same role.
   3. Otherwise (no clear role, or nobody holds it), it goes to the **Project Manager** in Backlog, tagged **Reallocate**.
4. The Reallocate tag shows on the NotesBuddy page, in the task list (with a filter), in the task drawer (a banner with a "Keep with me" button) and as a count in the Project Manager's sidebar. Reassigning the task clears the tag.
5. Any assignee can unassign themselves; the task goes back to Backlog for the Project Manager to reassign.

Model: Claude Opus 5.5 by default; the live app is set to `NOTESBUDDY_MODEL=claude-haiku-5-5`. Needs `ANTHROPIC_API_KEY` in Vercel. It assumes everyone consented to the recording before it was transcribed.

Migration 003 also allocates any actions that were still waiting for review under the old flow.

## Demo data

The seeded project **Pulse Analytics** (organisation Lumen Labs) has one member per role and a processed "Pulse sprint planning" meeting that shows all three allocation paths: a named person (Sofia, Research & Development), allocation by role, and one action with no owning role that goes to the Project Manager tagged Reallocate. Logins are in the [README](../README.md#run-it-locally).

## Before PR #4 (the live app today)

Actions waited for someone with *Review meeting actions* (Project Admins) to edit, approve or reject them. Approving created an unowned Backlog task; the suggested owner was only written into the task description. That permission is removed by migration 003.

## Not planned before the 5 Dec 2026 demo (roadmap)

Audio upload or recording with speech-to-text, Google or Outlook calendar sync, a bot that joins Zoom, Meet or Teams calls, Apple Calendar.

Working notes and the full analysis: [NotesBuddy brainstorm doc](https://claude.ai/artifact/JmmwbkqdPDDavo7NjXy8Z8).
