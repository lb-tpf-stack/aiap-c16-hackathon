# Roles and permissions

_Last updated: 4 Dec 2026, 18:10 UTC_

Proddle is changing its role model. This page shows **what is built today** and **what is planned**, so nobody mistakes one for the other. The planned model comes from Ankur's decisions on 4 Dec 2026 (see [decisions.md](decisions.md)).

> **Status: planned, not yet built.** The live app at https://proddle.vercel.app still uses the four roles in "Built today" below. This page will be updated when the change is merged.

## Built today

Roles are per project. Each person holds exactly one role in each project. Roles are permission levels, not job functions.

| Role | Permissions |
| --- | --- |
| Project Admin (locked) | All 11 permissions |
| Lead | View, comment, create tasks, edit own and any task, assign owners, manage dependencies, manage objectives and milestones |
| Contributor | View, comment, create tasks, edit own tasks, manage dependencies |
| Viewer | View and comment |

The 11 permissions are: View the project; Comment and @mention; Create tasks; Edit tasks they own or created; Edit and delete any task; Assign and reassign owners; Add and remove blockers; Manage objectives and milestones; Invite and manage members; Create and edit roles; Review meeting actions (added by NotesBuddy). Defined in `supabase/migrations/001_initial_schema.sql` and `002_notesbuddy.sql`.

Today the **organisation owner** sees every project in the organisation and holds every permission on them. Only the owner can create projects. People see only the projects they belong to (enforced by Row-Level Security). There is no "delete organisation" feature.

## Planned (decided 4 Dec 2026, not built)

### The roles

| Role | Who | What they can do |
| --- | --- | --- |
| **Organisation Owner** | One per organisation | The only person who can delete projects and delete the organisation account. The only person who can see more than one project. Added automatically to every new project with the **Viewer** role by default. |
| **Project Manager** | The Project Owner (replaces Project Admin) | Project Manager and admin. Admin tasks, task allocation, adding new types of user (custom roles), inviting employees to the project, reassigning tasks. Receives NotesBuddy actions tagged **Reallocate**. |
| **AI & Frontend Developer** | Team role | See below |
| **Backend Developer** | Team role | See below |
| **QA/Tester** | Team role | See below |
| **Business Analyst** | Team role | See below |
| **Research & Development** | Team role | See below |

These replace Project Admin, Lead, Contributor and Viewer.

### Rules

1. **One role per user per project.**
2. **Users see only the work of their own project(s).** Only the Organisation Owner sees multiple projects.
3. **Anyone in a project can create a task.**
4. **Team roles** can create tasks, progress their own tasks through to Done, and unassign themselves from their own tasks.
5. **Only the Project Manager reassigns tasks.** Any user can unassign themselves from their own task.
6. **NotesBuddy allocates meeting actions by role**, balancing work equally between people with the same role. If the allocation is in doubt, the task goes to the Project Manager tagged **Reallocate**. See [notesbuddy.md](notesbuddy.md).

### Permission matrix (planned)

| Action | Org Owner | Project Manager | Team roles |
| --- | --- | --- | --- |
| See more than one project | Yes | No | No |
| View the project | Yes | Yes | Yes |
| Create tasks | No (Viewer by default) | Yes | Yes |
| Move own task to Done | n/a | Yes | Yes |
| Unassign self from own task | n/a | Yes | Yes |
| Assign or reassign others' tasks | No | Yes | No |
| Invite people, add custom roles | No | Yes | No |
| Delete a project | Yes (only) | No | No |
| Delete the organisation | Yes (only) | No | No |

Cells marked "n/a" assume the Organisation Owner holds no tasks while Viewer. The Org Owner row reflects the "Viewer by default" decision; whether the owner can raise their own role in a project is not yet decided.

### Still open

- Whether the Project Manager still approves each NotesBuddy action before it becomes a task (recommendation: yes, approve then auto-allocate).
- Who creates projects. Ankur's answer is "the Project Owner", meaning the Project Manager. The exact mechanism (for example, the Organisation Owner allowing someone to create projects) is still to confirm.
- Whether "Reallocate" is a single flag or a general task-tag feature (default: one flag, cleared when the Project Manager reassigns).
- Whether team roles keep edit rights on comments, dependencies and objectives that today's Contributor has.
- How the demo accounts map to the new roles (proposal in [notesbuddy.md](notesbuddy.md#demo-data-proposal)).

### Impact when built

- A new database migration will be needed; like NotesBuddy, it will have to be run on the live Supabase database after merge.
- The demo accounts' roles will change; logins and passwords stay the same.
- The 28 automated tests will need updating.
