# Roles and permissions

_Last updated: 4 Dec 2026, 18:35 UTC_

> **Status: built in [PR #4](https://github.com/lb-tpf-stack/aiap-c16-hackathon/pull/4), not merged yet.** This page describes Proddle once PR #4 is merged and `supabase/scripts/roles-and-allocation-setup-hosted.sql` has been run on the live database. Until then, https://proddle.vercel.app still uses the old roles listed at the end of this page.

The role model follows Ankur's decisions of 4 Dec 2026 (see [decisions.md](decisions.md)). Defined in `supabase/migrations/003_roles_and_auto_allocation.sql`.

## The roles

Roles are per project. **Each person holds exactly one role in each project.**

| Role | Who | What they can do |
| --- | --- | --- |
| **Organisation Owner** | The person who signed the organisation up | Sees every project in the organisation. Added automatically to every new project with the locked **Viewer** role (view and comment). The only person who can delete a project or delete the organisation (both need the name typed to confirm, on the organisation page). Can create projects and invite Project Managers. |
| **Project Manager** | The Project Owner (was "Project Admin"); locked role | Runs the project: invites people, adds custom roles, allocates and reassigns work, edits any task, manages objectives and milestones. Can create new projects and becomes their Project Manager. Receives NotesBuddy actions tagged **Reallocate**. |
| **AI & Frontend Developer** | Team role | Builds the user interface and AI features |
| **Backend Developer** | Team role | Builds APIs, data and infrastructure |
| **QA/Tester** | Team role | Tests features and reports defects |
| **Business Analyst** | Team role | Gathers requirements and writes specifications |
| **Research & Development** | Team role | Researches and prototypes new ideas |

All five team roles have the same permissions: view, comment and @mention, create tasks, edit their own tasks (including moving them to Done), unassign themselves, and add or remove blockers. The Viewer role is reserved for the Organisation Owner and cannot be used in invitations. Project Managers can still create custom roles.

## Rules

1. **One role per user per project.**
2. **People see only the projects they belong to.** Only the Organisation Owner sees every project.
3. **Anyone in a project with a team role or Project Manager role can create a task.** The Organisation Owner, as Viewer, cannot unless given another role.
4. **Team members move their own tasks through to Done, and can unassign themselves.** An unassigned task goes back to Backlog, because an active task must have an owner.
5. **Only the Project Manager reassigns tasks** to someone else.
6. **NotesBuddy allocates meeting actions by role** and balances work; doubtful ones go to the Project Manager tagged Reallocate. See [notesbuddy.md](notesbuddy.md).

## Permission matrix

| Action | Org Owner (Viewer) | Project Manager | Team roles |
| --- | --- | --- | --- |
| See every project in the organisation | Yes | No | No |
| View the project, comment, @mention | Yes | Yes | Yes |
| Create tasks | No | Yes | Yes |
| Edit own task, move it to Done | n/a | Yes | Yes |
| Unassign self from own task | n/a | Yes | Yes |
| Add or remove blockers | No | Yes | Yes |
| Edit any task; assign or reassign others | No | Yes | No |
| Manage objectives and milestones | No | Yes | No |
| Invite people; add custom roles | No | Yes | No |
| Create a project | Yes | Yes | No |
| Delete a project | Yes (only) | No | No |
| Delete the organisation | Yes (only) | No | No |

## How existing projects are converted

Migration 003 moves existing projects onto the new roles: Project Admin → Project Manager, Lead → Business Analyst, Contributor → Backend Developer, Viewer (not the owner) → AI & Frontend Developer. The Organisation Owner becomes Viewer, unless they are the project's only Project Manager. The hosted setup script also removes the old demo "QA Reviewer" role in favour of QA/Tester.

## Interpretations to check (from PR #4)

- Someone clearly named in the meeting takes precedence over balancing work by role.
- The five team roles keep "add and remove blockers".
- The Organisation Owner as Viewer can still comment.

## Before PR #4 (the live app today)

| Role | Permissions |
| --- | --- |
| Project Admin (locked) | All permissions |
| Lead | View, comment, create tasks, edit own and any task, assign owners, manage dependencies, manage objectives and milestones |
| Contributor | View, comment, create tasks, edit own tasks, manage dependencies |
| Viewer | View and comment |

The organisation owner held every permission on every project, and only the owner could create projects.
