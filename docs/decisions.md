# Decision log

Decisions Ankur has made about Proddle, newest first. Times are UTC. "Built" says whether the decision is in the code on `main`.

| Date and time | Decision | Built |
| --- | --- | --- |
| 4 Dec 2026, 18:02 | Projects are created by the Project Owner, who is the Project Manager. | No |
| 4 Dec 2026, 18:02 | Team roles can unassign themselves from a task and progress their own task through to Done. Only the Project Manager can reassign tasks. | No |
| 4 Dec 2026, 18:02 | NotesBuddy first tries to balance work equally between people with the same role. If in doubt, it assigns to the Project Manager with the Reallocate tag. | No |
| 4 Dec 2026, 18:02 | Only one role per user per project. | Yes (already true) |
| 4 Dec 2026, 17:57 | New roles replace all previous roles: Organisation Owner, Project Manager, AI & Frontend Developer, Backend Developer, QA/Tester, Business Analyst, Research & Development. | No |
| 4 Dec 2026, 17:57 | Only the Organisation Owner can remove projects and delete the organisation account. | Partly (only the owner deletes projects today; deleting the organisation does not exist) |
| 4 Dec 2026, 17:57 | Users can only see the work of their own project. Only the Organisation Owner sees multiple projects, as a Viewer by default, and is added automatically to each new project. | Partly (visibility is enforced; the owner is not a Viewer and is not added as a member) |
| 4 Dec 2026, 17:57 | Anyone in the project can create a task. | Partly (Viewer cannot today) |
| 4 Dec 2026, 17:57 | NotesBuddy analyses the transcript, summarises, creates action items and allocates them by role; doubtful allocations go to the Project Manager tagged "Reallocate". | Partly (summary and actions are built; allocation is not) |
| 4 Dec 2026, ~15:00 | App renamed from Nudge to Proddle; new URL https://proddle.vercel.app. Demo logins use `@proddle.test`. | Yes |
| 4 Dec 2026 | NotesBuddy: transcript input only (paste, `.txt`, `.vtt`); AI summary and actions; Project Manager approves each action before it becomes a task; consent assumed. | Yes |
| 4 Dec 2026 | Four tweakcn colour themes with a 4-way switch replace light/dark mode. | Yes |
| 4 Dec 2026 | Multi-tenant: one organisation per person, many projects; invites expire after 7 days; email via Resend; fictional seed data; automated end-to-end tests and GitHub CI. | Yes |

Demo deadline: Saturday 5 Dec 2026.
