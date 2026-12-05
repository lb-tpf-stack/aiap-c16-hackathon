# Decision log

Decisions Ankur has made about Proddle, newest first. Times are UTC. "Built" says where the decision is in the code. "PR #4" means built in [PR #4](https://github.com/lb-tpf-stack/aiap-c16-hackathon/pull/4), merged to `main` on 4 Dec 2026 at 21:59 UTC. "Built, not merged" and "In progress" mean the change is not on `main` or live yet.

| Date and time | Decision | Built |
| --- | --- | --- |
| 4 Dec 2026, ~23:08 | Profile settings: change password (then sign out to the login page), colour theme choice, Dashboard and Save buttons. Task editor holds changes until Save is pressed. | In progress |
| 4 Dec 2026, ~22:53 | Sign-in page: grey out and disable Sign up and Magic link; new accounts only through invite links (`NEXT_PUBLIC_OPEN_SIGNUP=true` reopens them). Fix the loop that sent a new owner back to "Create your organisation". | Yes (PR #5, merged 5 Dec 01:17 UTC) |
| 4 Dec 2026, 18:08 | NotesBuddy drops the approval step ("straight to the team"): actions become tasks straight away and are allocated automatically (named person, then least-busy member of the needed role, then Project Manager + Reallocate). | PR #4 |
| 4 Dec 2026, 18:02 | Projects are created by the Project Owner, who is the Project Manager (the Organisation Owner can also create them). | PR #4 |
| 4 Dec 2026, 18:02 | Team roles can unassign themselves from a task and progress their own task through to Done. Only the Project Manager can reassign tasks. | PR #4 |
| 4 Dec 2026, 18:02 | NotesBuddy first tries to balance work equally between people with the same role. If in doubt, it assigns to the Project Manager with the Reallocate tag. | PR #4 |
| 4 Dec 2026, 18:02 | Only one role per user per project. | Yes (already true) |
| 4 Dec 2026, 17:57 | New roles replace all previous roles: Organisation Owner, Project Manager, AI & Frontend Developer, Backend Developer, QA/Tester, Business Analyst, Research & Development. | PR #4 |
| 4 Dec 2026, 17:57 | Only the Organisation Owner can remove projects and delete the organisation account. | PR #4 (delete organisation added; both need the name typed) |
| 4 Dec 2026, 17:57 | Users can only see the work of their own project. Only the Organisation Owner sees multiple projects, as a Viewer by default, and is added automatically to each new project. | PR #4 |
| 4 Dec 2026, 17:57 | Anyone in the project can create a task. | PR #4 (all team roles and the PM; the owner as Viewer cannot) |
| 4 Dec 2026, 17:57 | NotesBuddy analyses the transcript, summarises, creates action items and allocates them by role; doubtful allocations go to the Project Manager tagged "Reallocate". | PR #4 |
| 4 Dec 2026, ~15:00 | App renamed from Nudge to Proddle; new URL https://proddle.vercel.app. Demo logins use `@proddle.test`. | Yes |
| 4 Dec 2026 | NotesBuddy: transcript input only (paste, `.txt`, `.vtt`); AI summary and actions; Project Manager approves each action before it becomes a task; consent assumed. | Yes (approval step replaced in PR #4) |
| 4 Dec 2026 | Four tweakcn colour themes with a 4-way switch replace light/dark mode. | Yes |
| 4 Dec 2026 | Multi-tenant: one organisation per person, many projects; invites expire after 7 days; email via Resend; fictional seed data; automated end-to-end tests and GitHub CI. | Yes |

Demo deadline: Saturday 5 Dec 2026.
