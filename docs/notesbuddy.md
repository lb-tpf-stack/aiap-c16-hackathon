# NotesBuddy (AI meeting notes)

_Last updated: 4 Dec 2026, 18:10 UTC_

NotesBuddy turns a meeting transcript into a summary, decisions and action items, and turns approved actions into Proddle tasks. It has its own page in the project sidebar.

## Built today (live on https://proddle.vercel.app)

1. Anyone with the *Create tasks* permission pastes a transcript or uploads a `.txt` or `.vtt` file. Long transcripts are split into parts. No audio, speech-to-text, calendar or meeting bots.
2. Claude writes a summary, the decisions made and suggested actions. Each action has a title, details, a suggested owner **name** (matched against team names only, not roles), a due date, a milestone and a priority.
3. Everyone holding *Review meeting actions* (Project Admins, plus any role granted it) gets an in-app notification, and an email when Resend is set up.
4. A reviewer edits, approves or rejects each action. Approving needs a milestone and creates a Backlog task **with no owner**; the suggested owner is only written into the task description.
5. Members then assign the task (needs *Assign and reassign owners*) or take it themselves.

Model: Claude Opus 5.5 by default; the live app is set to `NOTESBUDDY_MODEL=claude-haiku-5-5`. Needs `ANTHROPIC_API_KEY` in Vercel. It assumes everyone consented to the recording before it was transcribed.

## Planned (decided 4 Dec 2026, not built)

- The AI analyses the transcript, summarises it, creates action items and **automatically allocates each action to a project team member based on their role** (see [roles-and-permissions.md](roles-and-permissions.md)).
- When several people share the needed role, work is **balanced equally** between them.
- When the allocation is in doubt (no clear role, or nobody holds that role), the task is assigned to the **Project Manager** with the tag **Reallocate**. Only the Project Manager reassigns it.
- Any assignee can unassign themselves; the task then needs a new owner from the Project Manager.

Draft allocation order from the build plan (not yet confirmed by Ankur in this exact form):

1. A member clearly named in the meeting as taking the action.
2. Otherwise, the member of the needed role with the fewest open tasks.
3. Otherwise (no role identified, or no member with that role), the Project Manager, tagged Reallocate.

### Open

- Whether the Project Manager still approves each action before it becomes a task (recommendation: approve, then auto-allocate).
- Whether "Reallocate" is a single flag or general tags.

### Demo data proposal

Not confirmed. Amelia = Organisation Owner, Marcus = Project Manager, Priya = Business Analyst, Kenji = Backend Developer, Lucas = AI & Frontend Developer, pending invite Nadia = QA/Tester. Nobody holds Research & Development, so those actions demonstrate the Reallocate path.

## Not planned before the 5 Dec 2026 demo (roadmap)

Audio upload or recording with speech-to-text, Google or Outlook calendar sync, a bot that joins Zoom, Meet or Teams calls, Apple Calendar.

Working notes and the full analysis: [NotesBuddy brainstorm doc](https://claude.ai/artifact/JmmwbkqdPDDavo7NjXy8Z8).
