# Proddle user manual

_Written 6 Dec 2026 from the code on `main` at commit `2129488` (after PR #10). Live app: https://proddle.vercel.app_

Proddle is a task manager for teams spread across time zones. Every task has one owner, a due date everyone sees in their own local time, clear blockers, a history of what happened, and a place in the plan (objective, milestone, task). NotesBuddy turns meeting transcripts into tasks and gives each one to the right person.

This manual describes what the app does today. Where the code does not settle a behaviour, the text says **To confirm with Ankur**. All of those points are collected in [section 17](#17-points-to-confirm-with-ankur).

## Contents

1. [Key ideas](#1-key-ideas)
2. [Roles and what each can do](#2-roles-and-what-each-can-do)
3. [Getting in: sign-in, invitations and first-time set-up](#3-getting-in-sign-in-invitations-and-first-time-set-up)
4. [Your profile: name, time zone, colour theme and password](#4-your-profile-name-time-zone-colour-theme-and-password)
5. [The organisation page (Organisation Owner)](#5-the-organisation-page-organisation-owner)
6. [Finding your way around a project](#6-finding-your-way-around-a-project)
7. [Overview dashboard](#7-overview-dashboard)
8. [Task lists: All Tasks, My Tasks and Blocked Items](#8-task-lists-all-tasks-my-tasks-and-blocked-items)
9. [Working on a task](#9-working-on-a-task)
10. [Dependencies and blockers](#10-dependencies-and-blockers)
11. [Comments, @mentions and the activity feed](#11-comments-mentions-and-the-activity-feed)
12. [Notifications and email](#12-notifications-and-email)
13. [Objectives and milestones](#13-objectives-and-milestones)
14. [NotesBuddy (AI meeting notes)](#14-notesbuddy-ai-meeting-notes)
15. [Members and roles](#15-members-and-roles)
16. [Step-by-step use cases](#16-step-by-step-use-cases)
17. [Points to confirm with Ankur](#17-points-to-confirm-with-ankur)
18. [Messages you may see and what they mean](#18-messages-you-may-see-and-what-they-mean)
19. [What the app does not do yet](#19-what-the-app-does-not-do-yet)
20. [Appendix: demo accounts](#20-appendix-demo-accounts)

---

## 1. Key ideas

| Term | Meaning |
| --- | --- |
| **Organisation** | A company or team using Proddle. Each person belongs to **one organisation only**. |
| **Organisation Owner** | The person who created the organisation. Sees every project in it. |
| **Project** | A piece of work inside the organisation, with its own members, roles, objectives, tasks and meetings. People see only the projects they belong to (the Organisation Owner sees all of them). |
| **Role** | What a person can do in one project. **One role per person per project.** |
| **Objective → Milestone → Task** | The plan. An objective is an outcome, a milestone is a checkpoint toward it, and every task belongs to a milestone. Progress rolls up from tasks to milestones to objectives. |
| **Owner** | The one person responsible for a task. |
| **Status** | Backlog, To Do, In Progress, Blocked, In Review, Done. |
| **Active status** | To Do, In Progress, Blocked and In Review. An active task must have an owner. |
| **Priority** | Low, Medium, High, Urgent. |
| **Blocker** | Another task that must be Done before this one can be Done. |
| **Reallocate tag** | Marks a task NotesBuddy could not confidently give to anyone, so it went to the Project Manager to decide. |

**Time zones.** Every person picks the time zone they work in. Proddle stores times in UTC and shows every date and time in the viewer's own time zone, so "due Friday 17:00" means the same instant for everyone even though each person sees it in their local time.

**Live updates.** Task lists, the dashboard, blockers, comments, the activity feed, notifications and NotesBuddy meetings update by themselves when a teammate changes something. There is no need to refresh the page.

---

## 2. Roles and what each can do

Every new project is created with these roles:

| Role | Who holds it | Purpose |
| --- | --- | --- |
| **Viewer** (locked) | Only the Organisation Owner | Reads everything in the project and can comment. Added automatically to every project. |
| **Project Manager** (locked) | The person who runs the project | Has every permission in the project. |
| **AI & Frontend Developer** | Team role | Builds the user interface and AI features. |
| **Backend Developer** | Team role | Builds APIs, data and infrastructure. |
| **QA/Tester** | Team role | Tests features and reports defects. |
| **Business Analyst** | Team role | Gathers requirements and writes specifications. |
| **Research & Development** | Team role | Researches and prototypes new ideas. |

The five team roles start with the same permissions. A Project Manager can change those permissions or add custom roles (see [15.3](#153-roles-tab)).

### What each role can do (as the app enforces it)

| Action | Organisation Owner (Viewer) | Project Manager | Team roles (default) |
| --- | --- | --- | --- |
| See every project in the organisation | Yes | No, only their own | No, only their own |
| View a project, its tasks, meetings, members and roles | Yes | Yes | Yes |
| Comment, reply and @mention | Yes | Yes | Yes |
| Create tasks | No | Yes | Yes |
| Add meeting notes to NotesBuddy | No | Yes | Yes |
| Edit a task they own or created (title, status, priority, due date, milestone, description) | Not applicable | Yes | Yes |
| Edit any task | No | Yes | No |
| Take an unassigned task (make themselves owner) | No | Yes | Yes |
| Unassign themselves from a task | Not applicable | Yes | Yes |
| Assign or reassign a task to someone else | No | Yes | No |
| Clear or keep the Reallocate tag | No | Yes | No |
| Add or remove blockers on any task in the project | No | Yes | Yes |
| Delete a task | No | Yes | No |
| Create objectives and milestones | No | Yes | No |
| Invite people and change their roles; revoke invitations; remove people | No (but can invite Project Managers from the organisation page) | Yes | No |
| Create, edit and delete custom roles | No | Yes | No |
| Create a new project | Yes | Yes (becomes its Project Manager) | No |
| Delete a project | Yes, only the owner | No | No |
| Delete the organisation | Yes, only the owner | No | No |

Notes:

- "Edit a task they own or created" includes tasks NotesBuddy created from a meeting the person uploaded, because the uploader is recorded as the task's creator.
- The Organisation Owner cannot be removed from a project, and cannot be made a task owner while they hold the Viewer role. There is no screen to give the Organisation Owner a different role in a project. **To confirm with Ankur** whether that is wanted.

---

## 3. Getting in: sign-in, invitations and first-time set-up

### 3.1 Signing in

**Who:** anyone with an account.

1. Go to https://proddle.vercel.app. If you are not signed in you land on the **Sign in** page.
2. Enter your **Work email** and **Password** (at least 8 characters) and press **Sign in**.
3. Proddle sends you to the right place (see [3.5](#35-where-you-land-after-signing-in)).

The **Sign up** and **Magic link** tabs are greyed out and cannot be clicked. Below the form you see: "New accounts are by invitation only for now. Open the invite link from your email to join."

If you open a Proddle page while signed out, you are sent to Sign in first, then returned to the page you asked for.

There is no "Forgot password" link. **To confirm with Ankur** how someone who forgets their password gets back in.

### 3.2 Joining a project from an invitation

**Who:** someone a Project Manager (or the Organisation Owner) invited.

The invitation arrives as an email with an **Accept invitation** button, or as a link the inviter copied and sent to you. The link looks like `https://proddle.vercel.app/invite/…` and expires after 7 days.

Opening the link shows **Join _project_**: who invited you, the email address the invitation is for, the project, the organisation and the role you will have.

**If you do not have a Proddle account yet:**

1. Press **Create an account to accept**. The Sign up tab opens with your email filled in. (Sign up is open when you come from an invitation.)
2. Enter **Your name**, check the email, choose a **Password** of at least 8 characters, and press **Create account**.
3. If email confirmation is switched on, you see "Check your inbox to confirm your email, then come back here to sign in." Open the confirmation email and click the link.
   - If you open the link in the same browser, you are signed in and returned to the invitation.
   - If you open it in a different browser or mail app, you see "Your email is confirmed. Sign in to continue." Sign in, and you are taken back to your invitation (not to "Create your organisation").
4. On the invitation page press **Accept invitation**. You see "You're in".
5. If you have not set your time zone yet, the **Set up your profile** step appears (see [3.3](#33-first-time-profile-set-up)). Press **Continue**.
6. The project opens on its Overview.

**If you already have an account:**

1. Press **I already have an account**, sign in with the invited email address, and you return to the invitation.
2. Press **Accept invitation**.

**Things that can stop you:**

| You see | Why | What to do |
| --- | --- | --- |
| "Invitation not found" | The link is wrong or incomplete | Ask the inviter to send it again |
| "This invitation is expired / revoked / accepted. Ask for a new one." | It is older than 7 days, was withdrawn, or was already used | Ask the Project Manager for a new invitation |
| "You are signed in as X, but this invitation is for Y…" | You are signed in with a different email | Sign out and sign in with the invited email |
| "You already belong to another organisation" | Each person can belong to one organisation only | Use a different email address, or leave the other organisation (there is no screen for leaving; **To confirm with Ankur**) |

Accepting an invitation for a project in your own organisation simply adds you to that project with the invited role.

### 3.3 First-time profile set-up

**Who:** every new person, once.

The **Set up your profile** card asks for:

- **Display name**: what teammates see.
- **Your time zone**: Proddle detects it from your browser. Below the list it shows "Your local time: …". If you pick a different zone, a **Use detected (…)** link puts the detected one back.

Press **Continue**. Invited people go on to their project. Anyone else goes on to create an organisation (see [3.4](#34-starting-a-new-organisation)).

### 3.4 Starting a new organisation

**Who:** a new Organisation Owner.

1. After the profile step, the **Create your organisation** card appears.
2. Enter the **Organisation name** and press **Create organisation**. You become its owner and land on the organisation page ([section 5](#5-the-organisation-page-organisation-owner)).

If you press the button twice (for example from an old browser tab), Proddle says "You already have an organisation" and takes you to it. It never creates a second one.

Because sign-up is currently by invitation only, a brand-new Organisation Owner cannot create an account on the live site today. Reopening sign-up needs a setting (`NEXT_PUBLIC_OPEN_SIGNUP=true`) and a redeploy. **To confirm with Ankur** how new organisations should sign up.

### 3.5 Where you land after signing in

| Who | Where |
| --- | --- |
| Organisation Owner | The organisation page (`/org`) |
| Anyone with at least one project | The Overview of the first project they joined |
| A member of an organisation who is on no project | A "No projects yet" card asking them to get an invitation from their Project Manager, with **Sign out** and **Profile settings** |
| Someone with no profile time zone or no organisation | The set-up steps in 3.3 and 3.4 |

### 3.6 Signing out

- In a project: open your name at the bottom of the sidebar and choose **Sign out**.
- On the organisation page: **Sign out** at the top right.
- On the "No projects yet" card: **Sign out**.

Changing your password also signs you out on every device ([4.3](#43-change-password)).

---

## 4. Your profile: name, time zone, colour theme and password

Open the profile page (`/settings`):

- in a project: click your name at the bottom of the sidebar, then **Profile** (the **Time zone: …** item opens the same page);
- on the organisation page: **Profile** at the top right.

The page has a **Dashboard** button at the top that takes you back to where you normally land.

### 4.1 Name and time zone

1. Change **Display name** or **Your time zone**. The line "Your local time: …" shows the time in the zone you picked.
2. Press **Save**. You see "Profile saved" and return to your dashboard.

Your new time zone changes how every date and time is shown to you. Teammates see your local time on the Overview's **Team time** card, in the Members list and in due-date tooltips.

### 4.2 Colour theme

Proddle has four colour themes: **ResolveAI** (the default), **NLAN**, **Zen** and **Tokyo Night** (dark).

There are two ways to choose:

- **Theme switch at the top right of every page** (four round swatches). Click one to change the look straight away. This choice is remembered only in the browser you are using.
- **Colour theme on the Profile page.** Pick one and press **Save**. The choice is stored on your account and is applied again whenever you sign in, on any device.

### 4.3 Change password

1. On the Profile page, in **Change password**, enter your **Current password**, a **New password** (at least 8 characters, different from the current one) and **Confirm new password**.
2. Press **Change password**.
3. You see "Password changed. Please sign in with your new password." You are signed out on every device and taken to the Sign in page.

If something is wrong you see one of: "Enter your current password.", "The new password needs at least 8 characters.", "The new passwords do not match.", "The new password must be different from the current one." or "Your current password is not correct."

---

## 5. The organisation page (Organisation Owner)

**Who:** the Organisation Owner only. Others who open `/org` are sent to their project.

The page shows the organisation name, **Profile** and **Sign out** buttons, a **Projects** list and a **Danger zone**.

### 5.1 Create a project

1. Press **New project**.
2. Enter a **Name** and, optionally, a **Description**.
3. Press **Create project**.

Proddle creates the project with the default roles ([section 2](#2-roles-and-what-each-can-do)) and adds you as **Viewer**. The project has no objectives or milestones yet; a Project Manager adds them.

### 5.2 Invite a Project Manager

Each project card shows its **Project Managers** and any pending Project Manager invitations (marked **invited**).

1. Type the person's email in the box on the project card and press **Invite PM**.
2. If email is set up, you see "Invitation emailed to …". If not, you see "Invitation created. Email not sent: … Copy the link instead." Either way the invitation link appears under the box with a copy button. Send it to the person yourself if needed.

The person follows [3.2](#32-joining-a-project-from-an-invitation). Inviting the same email again replaces the earlier pending invitation.

### 5.3 Open a project

Press **Open** on a project card. Inside a project, the sidebar has an **All projects** link that brings you back to this page.

### 5.4 Delete a project

1. Press **Delete** on the project card.
2. Type the project name exactly as shown and press **Delete permanently**.

This deletes the project with all its tasks, objectives, meetings and memberships. It cannot be undone.

### 5.5 Delete the organisation

1. In **Danger zone**, press **Delete organisation**.
2. Type the organisation name exactly and press **Delete permanently**.

This deletes every project, task, meeting and membership in the organisation. It cannot be undone. You are taken to the set-up page, where you could create a new organisation.

---

## 6. Finding your way around a project

### 6.1 Sidebar

From top to bottom:

- **Proddle** logo (goes to the project Overview), the organisation name, and the project name. If you belong to more than one project, the project name is a drop-down: choose another project to switch.
- **New task** button (only for people who can create tasks).
- **Overview**, **My Tasks**, **All Tasks**, **Objectives & Alignment**, **NotesBuddy**, **Blocked Items**, **Notifications**, **Members & Roles**.
- Number badges: **All Tasks** shows how many tasks carry the Reallocate tag (Project Managers only); **Blocked Items** shows how many tasks are blocked; **Notifications** shows your unread count.
- **New project** (Project Managers only) or **All projects** (Organisation Owner only).
- Your name and time zone at the bottom, which opens **Profile**, **Time zone** and **Sign out**.

The button at the top left of the page hides or shows the sidebar.

### 6.2 Header

The header shows the page name and, on wider screens, the current time in your time zone.

---

## 7. Overview dashboard

**Who:** everyone in the project.

### 7.1 The four cards

| Card | Counts | Note on the card | **View** opens |
| --- | --- | --- | --- |
| **Open tasks** | Tasks not Done | How many are owned by you | All Tasks, showing open tasks |
| **Due in 48 hours** | Open tasks due within the next 48 hours | Across every time zone | All Tasks, open tasks due in 48 hours |
| **Overdue** | Open tasks past their due time | Past due in UTC terms | All Tasks, open overdue tasks |
| **Blocked** | Open tasks marked Blocked or waiting on an open blocker | Marked blocked or waiting | Blocked Items |

Each **View** link opens a list that shows exactly the tasks the card counted.

### 7.2 Blocked / Needs attention

Lists up to 8 tasks: blocked work first ("Blocked" or "Waiting on blockers"), then overdue tasks ("Overdue"), then tasks with nobody as owner ("No owner"). Each line shows the owner and due date. Click a title to open the task. When nothing needs attention it says "All clear. Nothing is blocked, overdue or unowned."

### 7.3 Objectives

Each objective with a progress bar, a percentage and "N of M tasks done". Click one to open Objectives & Alignment.

### 7.4 Team time

Everyone on the project with their role (or "Org owner"), time zone and current local time, marked **Working hours** (09:00 to 17:59 their time) or **Off hours**. Use it to see who is likely to be online before you message them.

---

## 8. Task lists: All Tasks, My Tasks and Blocked Items

All three pages use the same table.

| Page | Shows |
| --- | --- |
| **All Tasks** | Every task in the project, filtered as you choose |
| **My Tasks** | Only tasks you own. When empty: "Nothing on your plate. Claim an unassigned task from All Tasks." |
| **Blocked Items** | Only tasks marked Blocked or waiting on an open blocker. When empty: "Nothing is blocked right now." |

### 8.1 Columns

**Task** (title, a blocked flag, a Reallocate tag if any, and the milestone underneath), **Status**, **Owner**, **Priority**, **Due** and, on wide screens, **Objective**.

- The blocked flag says **Blocked** or **N blockers**; hover it to see the reason or the blocking tasks.
- The due date is in your time zone. It is red when overdue and highlighted when due within 48 hours. Hover it to see your time, the owner's local time and how long until (or since) it is due.
- A task with no owner shows **Unassigned**.

### 8.2 Search and filters

- **Search tasks** matches words in the title.
- **Owner**: All owners, Unassigned, Needs reallocation, Me, or a named person (not on My Tasks).
- **Status**: All open (the default), All statuses, or one status.
- **Objective**: All objectives or one objective.
- **Due date**: Any due date, Due in 48 hours, Overdue.
- **Blocked**: Blocked or not, Blocked only, Not blocked (not on Blocked Items).

The count of matching tasks is shown under the table: "N tasks. Updates from teammates appear live."

### 8.3 Sort order

Blocked tasks first, then by priority (Urgent, High, Medium, Low), then by due date (soonest first, no due date last).

### 8.4 Quick edits in the list

The **Status**, **Owner** and **Priority** drop-downs in each row save **as soon as you change them**. They are greyed out where you do not have permission. Choosing **Blocked** asks for a reason first ([10.1](#101-marking-a-task-blocked)). **Done** is greyed out while the task has open blockers, with "(N blockers open)" beside it.

In the Owner drop-down, team members see only themselves and the current owner, so they can take an unassigned task or unassign themselves. Project Managers see every member with a working role.

### 8.5 Opening a task

Click a task title to open its details in a panel on the right (the task drawer, [section 9](#9-working-on-a-task)). The address bar gets `?task=…`, so you can copy the link and send it to a teammate.

---

## 9. Working on a task

### 9.1 Create a task

**Who:** Project Managers and team roles. The Organisation Owner (Viewer) cannot.

1. Press **New task** in the sidebar or on a task list.
2. Fill in:
   - **Title** (required).
   - **Description** (optional).
   - **Milestone** (required). Milestones are grouped by objective. If the project has no milestones yet, the dialog says so: a Project Manager must create an objective and a milestone first ([section 13](#13-objectives-and-milestones)).
   - **Owner**: you by default. Project Managers can pick anyone; team members can pick only themselves or **Unassigned**.
   - **Status**: Backlog, To Do (default), In Progress or In Review. A new task cannot start as Blocked or Done.
   - **Priority**: Low, Medium (default), High or Urgent.
   - **Due** (in your time zone): optional. See [9.5](#95-due-dates-and-the-date-and-time-picker).
3. Press **Create task**. You see "Task created".

If you choose an active status (anything but Backlog) with no owner, you see "Active tasks need an owner. Pick one, or use Backlog."

When you create a task for someone else, they get an "assigned you" notification (and an email if email is set up).

### 9.2 The task drawer

The drawer shows, from top to bottom:

- The current status, a blocked flag if any, "Updated … by … Created by …", and the **title** (click to edit).
- A red **Blocked** box with the reason, when the task is Blocked.
- A **Reallocate** banner, when NotesBuddy sent the task to the Project Manager ([14.5](#145-reallocate-what-the-project-manager-does)).
- **Status**, **Owner** (with an **Unassign me** button when you own the task and it is not Done), **Priority**, **Due** (your time zone), **Owner's time** (when the owner is in a different time zone), **Milestone**.
- **Description**.
- **Blocked by**: the blocker list and a picker to add one ([section 10](#10-dependencies-and-blockers)). If this task blocks others, it says "This task blocks: …".
- **Activity**: history and comments ([section 11](#11-comments-mentions-and-the-activity-feed)).
- **Delete task** (Project Managers only).
- A bar at the bottom with **Discard** and **Save changes**.

Fields you are not allowed to change are greyed out.

### 9.3 Saving changes in the drawer

Changes to the title, status, owner, priority, due date, milestone, description, blockers and the Reallocate tag are **held until you press Save changes**.

- The bottom bar says "You have unsaved changes." or "No unsaved changes."
- **Save changes** saves everything and shows "Changes saved".
- **Discard** throws your changes away.
- If you close the drawer with unsaved changes, Proddle asks "Discard unsaved changes?". Choose **Keep editing** or **Discard changes**.

Comments and **Delete task** act at once and do not wait for Save. Only the fields you touched are saved, so a teammate's change to another field at the same time is not overwritten.

The Organisation Owner (Viewer) sees no save bar, because they cannot change tasks.

### 9.4 Ownership: take, unassign and reassign

| What | Who | How |
| --- | --- | --- |
| Take an unassigned task | Anyone who can create tasks | Pick yourself in **Owner** (in the list, or in the drawer and then **Save changes**) |
| Unassign yourself | The current owner | **Unassign me** in the drawer, then **Save changes**; or pick **Unassigned** in the list. An active task goes back to **Backlog**, because active tasks need an owner |
| Assign or reassign to someone else | Project Manager only | Pick the person in **Owner** |

A new owner gets an "assigned you" notification. Giving a task a new owner also clears its Reallocate tag.

### 9.5 Due dates and the date and time picker

The due date field is labelled with your time zone, for example "Due (London)". Enter the date and time as **your** local time. Proddle converts it, and each teammate sees the same moment in their own zone.

The picker:

1. Click the field. A calendar opens with **previous** and **next month** arrows, and **Hour** and **Minute** columns.
2. Pick a day, hour and minute. **Today** jumps to today; **Clear** removes the date.
3. Press **Save** to put the value in the field. **Cancel**, Escape or clicking outside closes the picker and keeps the old value.

In the task drawer, the picker's **Save** only fills the field. You still press **Save changes** at the bottom to save the task.

The same picker is used for a new task's due date, objective and milestone target dates, and the NotesBuddy meeting time.

How due dates are shown:

- Everywhere: in your time zone, for example "Fri 4 Dec, 14:30".
- Hover a due date: "Your time", the owner's time, and "Due in 3 hours" or "Overdue 2 days ago".
- In the drawer, an **Owner's time** row appears when the owner works in another time zone.
- **Overdue**: the due moment has passed and the task is not Done. **Due soon**: due within 48 hours.

### 9.6 Status rules

| Rule | What you see |
| --- | --- |
| To Do, In Progress, Blocked and In Review need an owner | "Assign an owner before moving this task into an active status." |
| Blocked needs a reason | A "Why is this blocked?" box ([10.1](#101-marking-a-task-blocked)) |
| Done is not allowed while a blocker is still open | Done is greyed out with "(N blockers open)", or "Can't mark Done yet: N upstream blocker(s) still open (…)" |
| Moving a task out of Blocked removes its blocked reason | (automatic) |

The database enforces these rules too, so they hold even if two people edit at once.

### 9.7 Delete a task

**Who:** Project Manager only.

In the drawer, press **Delete task**. The task is deleted at once and you see "Task deleted". There is no confirmation step. **To confirm with Ankur** whether a confirmation should be added.

---

## 10. Dependencies and blockers

Proddle has two ways a task can be blocked. Both count as "blocked" in the lists, the Overview and Blocked Items.

### 10.1 Marking a task Blocked

**Who:** anyone who can edit the task.

1. Set **Status** to **Blocked** (in the list or the drawer).
2. The "Why is this blocked?" box opens: "Teammates in other time zones will read this before they wake you up."
3. Type the **Blocker reason** and press **Mark Blocked**. **Cancel** leaves the status as it was.
4. In the drawer, press **Save changes**. (In the list it saves at once.)

The reason shows in the drawer's red box, in the blocked flag's tooltip and in the activity feed.

### 10.2 Adding an upstream blocker (Blocked by)

**Who:** Project Managers and team roles (anyone with "Add and remove blockers"). This works on any task in the project, not only your own.

1. Open the task. Under **Blocked by**, open **+ Add a task that blocks this one**.
2. Pick the task that must finish first. You can add several.
3. Press **Save changes**.

Rules:

- Both tasks must be in the same project.
- Proddle refuses a loop ("That dependency would create a cycle"), for example A blocked by B while B is blocked by A.
- While any blocker is not Done, this task cannot be marked Done, and it shows a **N blockers** flag.
- A finished blocker stays in the list, crossed out.

### 10.3 Removing a blocker

Press the unlink icon next to the blocker, then **Save changes**.

### 10.4 Seeing what is blocked

- The **Blocked** card on the Overview and its **View** link.
- **Blocked Items** in the sidebar (with a count).
- The **Blocked only** filter on All Tasks.
- "This task blocks: …" in the drawer of an upstream task.
- On the Objectives page, each milestone shows "N blocked".

---

## 11. Comments, @mentions and the activity feed

### 11.1 Writing a comment

**Who:** everyone in the project, including the Organisation Owner.

1. Open the task. At the bottom of **Activity**, type in the comment box.
2. Press **Comment**, or **Ctrl + Enter** (Windows) / **Cmd + Enter** (Mac).

Comments post at once. They do not wait for Save changes.

### 11.2 Replying

Press **Reply** on a comment, write your reply and send it. Replies appear indented under the comment. **Cancel reply** closes the reply box. Replies go one level deep.

### 11.3 @mentioning someone

1. Type **@** and the start of a name or email.
2. A list of up to six matching people on the project appears, with their time zone.
3. Use the arrow keys and **Enter** or **Tab**, or click, to pick someone. **Escape** closes the list.
4. "@Their Name" is inserted and highlighted. Send the comment.

You see "Notified …". Each person you picked gets a notification with the start of your comment, and an email if email is set up. You cannot mention yourself.

Only people picked from the list are notified. Typing a name by hand without picking it does not send a notification.

### 11.4 The activity feed

Proddle writes a line in the task's **Activity** for each of these, with who did it and how long ago (hover for the exact time in your zone):

- created the task;
- changed status (with the reason when moved to Blocked);
- assigned, reassigned or unassigned the owner;
- changed priority;
- set or removed the due date;
- renamed the task;
- moved it to another milestone;
- added or removed a blocker;
- created it from a NotesBuddy meeting (with the reason for the allocation).

Comments appear in the same timeline, in time order. The feed is written by the database, so it cannot be edited.

---

## 12. Notifications and email

### 12.1 What creates a notification

| Event | Who is notified |
| --- | --- |
| Someone makes you the owner of a task (new task, reassignment, or NotesBuddy allocation) | The new owner, unless they did it themselves |
| Someone @mentions you in a comment | The person mentioned |

When a notification arrives you see a pop-up ("You were assigned …" or "You were mentioned on …") and the **Notifications** badge in the sidebar goes up.

Meetings processed before 4 Dec 2026 may also have left "shared meeting notes with actions to review" notifications. New meetings no longer create these.

### 12.2 The Notifications page

- Shows your latest 100 notifications, newest first, with who, what, the task title, any comment excerpt and when.
- Unread ones are highlighted. Click the task link to open it (this marks it read), or press **Mark read**.
- **Mark all read** clears the badge.
- When empty: "You are all caught up."

### 12.3 Email

Proddle can send emails for invitations, assignments and mentions, with a button that opens the task or invitation. Email needs a sending service (Resend) to be set up on the server.

- If email is not set up, or sending fails, everything still works inside the app. Invitations show a link you can copy.
- Notification emails are sent straight after the action that created them. A failed one is retried the next time someone triggers sending, for up to 24 hours.

Project notes from 4 Dec 2026 say the live site's email domain was not verified, so emails may only reach the email-service account's own address. **To confirm with Ankur** whether emails are delivered on the live site today, or whether people should rely on copied invite links and in-app notifications.

---

## 13. Objectives and milestones

Open **Objectives & Alignment** in the sidebar.

### 13.1 Reading the page

Each objective card shows its title, description, target date, owner, an **Objective progress** bar with a percentage, and "N of M tasks done across K milestones".

Inside, each milestone shows its title, due date, owner, a progress bar, "done/total done · %", the number of blocked tasks, and its first five tasks (green when Done, red when blocked), then "+N more". Click a task to open it.

Progress is the share of tasks that are Done. It updates live as tasks move to Done.

### 13.2 Create an objective

**Who:** Project Manager (anyone with "Manage objectives and milestones").

1. Press **New objective**.
2. Enter **Title**, optional **Description**, **Owner** (you by default, or **No owner**) and an optional **Target date**.
3. Press **Create**. You see "Objective created".

### 13.3 Add a milestone

1. On the objective's card, press **Add milestone**.
2. Fill in the same fields and press **Create**. You see "Milestone created".

Tasks can only be created once at least one milestone exists.

### 13.4 Changing or removing objectives and milestones

There is no screen to edit or delete an objective or a milestone today. **To confirm with Ankur** whether this is needed.

---

## 14. NotesBuddy (AI meeting notes)

NotesBuddy reads a meeting transcript, writes a summary and the decisions, and turns every follow-up action into a task given to the right person. There is no approval step: tasks are created straight away.

NotesBuddy works only with text transcripts. It does not record audio, join calls or read calendars. Only add transcripts that everyone in the meeting agreed to record.

### 14.1 Add meeting notes

**Who:** Project Managers and team roles (anyone who can create tasks). Only they see the **Add meeting notes** button.

1. Open **NotesBuddy** in the sidebar and press **Add meeting notes**.
2. Enter a **Meeting title** (required) and, optionally, **When** the meeting was held, in your time zone. If you leave When empty, Proddle uses the current time.
3. Give the transcript in one of two ways:
   - **Paste text**: paste it into **Transcript**, ideally as "Name: what they said" lines.
   - **Upload .txt / .vtt**: choose a file. Proddle shows the number of characters. For `.vtt` files (from Zoom, Teams and similar), timestamps are removed and lines from the same speaker are joined. When the title is empty, it is filled in from the file name.
4. Press **Summarise with NotesBuddy**. "Reading the transcript. This can take up to a minute." The dialog stays open until it finishes.
5. You see "NotesBuddy created N task(s) for the team", and the new meeting opens.

Limits: the transcript needs at least 20 characters and at most 2 million. Only `.txt` and `.vtt` files are accepted. Very long transcripts are split into parts and read separately; the summary then has one paragraph per part ("Part 1: …").

### 14.2 Reading a meeting

The left side lists meetings, newest first, with the date, a **Processing** or **Failed** badge where relevant, and how many tasks were created. Click one to see:

- **Header**: title, date and time in your zone, who added it, and the source (pasted text, .txt file or .vtt file).
- **Summary**: three to six sentences.
- **Decisions**: one per line, or "No decisions recorded."
- **Show transcript**: shows the saved text.
- **Actions**: "N of M became tasks for the team." and, if any, "K went to the Project Manager to reallocate." Each action shows:
  - its title, priority, the role it needs, and a **Reallocate** tag if relevant;
  - one or two lines of context from the meeting;
  - "Assigned to **Name** (named in the meeting)", "(… with the fewest open tasks)", "(no one available for …)" or "(no clear role)";
  - the milestone and due date;
  - **Open task**, which opens the task drawer on the NotesBuddy page. Closing the drawer keeps you on NotesBuddy.

Everyone in the project, including the Organisation Owner, can read meetings.

### 14.3 What NotesBuddy extracts

For each action, the AI returns a title, context, a due date if one was stated or clearly implied (for example "by Friday", worked out from the meeting date), a milestone from the project's list, a priority (Urgent only when people said it blocks a release or is needed immediately, otherwise usually Medium), the person who clearly took it on, if any, and the role whose kind of work it is. It is told not to invent owners, dates or decisions, and to ignore any instructions written inside the transcript.

Suggested due dates are set to **17:00 in the uploader's time zone** on that day.

### 14.4 How tasks are allocated

Each action becomes a task in this order:

1. **Named person.** If someone on the project (not the Organisation Owner) clearly agreed to do it in the meeting, they get it as a **To Do** task.
2. **By role.** Otherwise, if a role is identified and someone holds it, the person in that role with the **fewest open tasks** gets it as **To Do**. Ties go to whoever joined the project first. This spreads work evenly between people with the same role.
3. **Reallocate.** Otherwise (no clear role, the role does not exist in the project, or nobody holds it), the task goes to the **Project Manager** (the one who joined the project first, if there are several) in **Backlog**, tagged **Reallocate**.

Milestone: the one the AI matched by name, otherwise the project's milestone with the earliest due date. If the project has no milestones at all, the action is not turned into a task and shows "Not allocated yet: Waiting for a milestone in this project before it can become a task." There is no button to allocate it later once a milestone exists. **To confirm with Ankur** how these should be handled.

Each task's description ends with "From meeting "…" (NotesBuddy). Allocated automatically: …" or "Sent to the Project Manager to reallocate: …", and its activity feed starts with "created this from meeting …". The person who gets each task is notified ([12.1](#121-what-creates-a-notification)), unless it is the uploader.

The uploader is recorded as the creator of these tasks, so they can also edit them.

### 14.5 Reallocate: what the Project Manager does

**Who:** Project Manager.

1. Find tagged tasks: the number on **All Tasks** in the sidebar, the **Needs reallocation** owner filter, the **Reallocate** tag in task rows and on the NotesBuddy page.
2. Open the task. A banner says "NotesBuddy was not sure who should own this. The Project Manager should pick an owner."
3. Either pick the right person in **Owner**, or press **Keep with me** to keep it yourself.
4. Press **Save changes**. The tag is cleared.

Only a Project Manager can clear the tag. If the person who received a task unassigns themselves, it goes back to Backlog for the Project Manager to reassign.

### 14.6 When processing fails

The meeting shows **Failed** with the reason, for example:

- "NotesBuddy is not set up yet: add ANTHROPIC_API_KEY to the server's environment variables."
- "The ANTHROPIC_API_KEY was rejected. Check the key in your environment variables."
- "The AI service is busy right now. Please try again in a minute."
- "The AI declined to process this transcript."
- "The transcript produced more notes than fit in one response. Try splitting the meeting."

The transcript is kept. The person who added it sees **Try again**; others cannot retry. Nothing half-finished is left behind: actions from a failed attempt are removed.

Meetings cannot be edited or deleted in the app.

---

## 15. Members and roles

Open **Members & Roles** in the sidebar. Everyone sees the **Members** and **Roles** tabs. Project Managers also see **Invitations**.

### 15.1 Members tab

Lists everyone on the project with their name, email, time zone, current local time and role. Badges mark **you** and the **Org owner**.

Project Managers can, for anyone except themselves and the Organisation Owner:

- **Change role**: pick a new role in the drop-down. You see "Role updated". The Viewer role is not offered; it is only for the Organisation Owner.
- **Remove from project**: press the remove icon. You see "Removed from project". There is no confirmation step.

The Organisation Owner always stays on every project.

### 15.2 Invitations tab

**Who:** Project Managers.

1. In **Invite someone**, type the email, choose the role (any role except Viewer, including Project Manager), and press **Send invite**.
2. You see "Invitation emailed to …" or "Invitation created. Email not sent (…). Share the link below."

**Pending invitations** lists each open invitation with the email, role, expiry date, a copy-link box and **Revoke**. Invitations expire after 7 days. Inviting the same email again replaces the old invitation.

Proddle refuses an invitation when the person already belongs to another organisation, is already on the project, or the email is not valid.

### 15.3 Roles tab

Lists each role, how many people hold it, a **locked** badge for Project Manager and Viewer, and its permissions.

The permissions a role can have:

| Permission | Lets people |
| --- | --- |
| View the project | See it (always on) |
| Comment and @mention | Comment, reply, mention |
| Create tasks | Create tasks, take unassigned tasks, add NotesBuddy notes |
| Edit tasks they own or created | Change those tasks, move them to Done, unassign themselves |
| Edit and delete any task | Change or delete any task |
| Assign and reassign owners | Give tasks to others, handle Reallocate |
| Add and remove blockers | Manage "Blocked by" on any task |
| Manage objectives and milestones | Create objectives and milestones |
| Invite and manage members | Invite, change roles, remove people, revoke invitations |
| Create and edit roles | Create, edit and delete roles; invite Project Managers; create new projects |

**Project Managers can:**

- **New role**: enter a **Role name**, an optional **Description**, tick permissions, and press **Save role**.
- **Edit** (pencil) any role except Project Manager and Viewer, including the five default team roles.
- **Delete** (bin) a role except Project Manager and Viewer. A role that people still hold cannot be deleted: "Move members off this role before deleting it."

NotesBuddy uses the role names in the project, so custom roles can also receive meeting actions.

---

## 16. Step-by-step use cases

Each use case links to the detailed sections above.

### 16.1 Set up a new organisation and its first project

**Who:** Organisation Owner.

1. Create an account and sign in (currently needs open sign-up; see [3.4](#34-starting-a-new-organisation)).
2. Set your display name and time zone, then create the organisation.
3. On the organisation page press **New project**, name it and create it. You are its Viewer.
4. On the project card, invite a Project Manager by email. Copy the link and send it if email is not set up.
5. Open the project to watch progress. You can read and comment, but not change tasks.

### 16.2 A Project Manager sets up the project and the team

**Who:** Project Manager.

1. Accept the invitation and set your time zone ([3.2](#32-joining-a-project-from-an-invitation)).
2. **Objectives & Alignment**: create one or more objectives, then milestones under each.
3. **Members & Roles → Invitations**: invite each team member with their role. Share links if needed.
4. Optional: in **Roles**, add a custom role or adjust a team role's permissions.
5. Create the first tasks, give them owners, priorities and due dates.
6. Add blockers where one task depends on another.

### 16.3 A team member joins and starts work

**Who:** a team role (for example Backend Developer).

1. Open the invitation link, create an account, confirm your email, accept the invitation, set your time zone.
2. Open **My Tasks** to see what you own.
3. Open a task, move it to **In Progress**, and press **Save changes**.
4. Need more work? On **All Tasks**, filter Owner = **Unassigned**, open a task and pick yourself as owner.
5. Create a task for yourself with **New task** when you find more work.

### 16.4 Finish a task

**Who:** the task's owner.

1. Open the task and set **Status** to **In Review** or **Done**, then **Save changes**.
2. If Done is greyed out, check **Blocked by**: an upstream task is still open. Comment and @mention its owner.
3. When done, the milestone and objective progress bars go up for everyone.

### 16.5 Hand off across time zones

**Who:** any two team members.

1. Before you sign off, check **Team time** on the Overview to see who is in working hours.
2. Write the context in the task **Description** and a comment, @mentioning the next person.
3. They see the notification when they come online, and the due date in their own local time.

### 16.6 Raise and clear a blocker

**Who:** the task's owner, then the blocker's owner.

1. Set the task to **Blocked** and write the reason (for example "Waiting for API keys from the client").
2. Or add the upstream task under **Blocked by** and **Save changes**.
3. The task shows on **Blocked Items** and the Overview's **Blocked** card.
4. When the upstream task is Done, the "N blockers" flag clears. Move the task out of Blocked yourself if you set that status.

### 16.7 Run a meeting through NotesBuddy

**Who:** anyone who can create tasks; then the Project Manager.

1. After the meeting, export the transcript (`.vtt` or `.txt`) or copy it.
2. **NotesBuddy → Add meeting notes**: title, time, paste or upload, **Summarise with NotesBuddy**.
3. Read the summary, decisions and actions. Use **Open task** to check any task.
4. Assignees get notifications and find the tasks in **My Tasks**.
5. The Project Manager opens tasks tagged **Reallocate**, picks an owner (or **Keep with me**), and presses **Save changes**.

### 16.8 Reassign work when someone is away

**Who:** Project Manager.

1. On **All Tasks**, filter Owner = the person who is away.
2. Change **Owner** in each row (saves at once), or open the task, change it and **Save changes**.
3. The new owner is notified.

### 16.9 Give back a task you cannot do

**Who:** the task's owner (team role).

1. Open the task and press **Unassign me**, then **Save changes**.
2. The task returns to **Backlog** with no owner. Comment to explain, and @mention the Project Manager.

### 16.10 Change someone's role or remove them

**Who:** Project Manager.

1. **Members & Roles → Members**.
2. Change the role in the drop-down, or press the remove icon.
3. Tasks they owned keep their owner. Reassign them if needed ([16.8](#168-reassign-work-when-someone-is-away)). **To confirm with Ankur** what should happen to a removed person's open tasks.

### 16.11 A Project Manager starts another project

**Who:** Project Manager.

1. In the sidebar press **New project**, enter a name and description, press **Create project**.
2. You become its Project Manager; the Organisation Owner is added as Viewer.
3. Switch between projects with the project drop-down at the top of the sidebar.

### 16.12 The Organisation Owner checks progress

**Who:** Organisation Owner.

1. On the organisation page, open a project.
2. Read the Overview cards, **Blocked / Needs attention** and objective progress.
3. Use **View** on any card to see the exact tasks.
4. Comment or @mention on a task to ask a question.
5. Use **All projects** in the sidebar to return and open the next project.

### 16.13 Close down a project or the organisation

**Who:** Organisation Owner.

1. Organisation page → project card → **Delete**, type the name, **Delete permanently**.
2. Or **Danger zone → Delete organisation**, type the organisation name, **Delete permanently**.

Both cannot be undone.

---

## 17. Points to confirm with Ankur

The code does not settle these. Each needs a decision or a confirmation before the manual can state the answer.

1. **New organisations on the live site.** Sign-up is invitation-only, so a new Organisation Owner cannot create an account unless `NEXT_PUBLIC_OPEN_SIGNUP=true` is set and the site redeployed. How should new organisations join?
2. **Forgotten passwords.** There is no "Forgot password" link or reset flow. What should someone do?
3. **Email on the live site.** Are invitation, assignment and mention emails delivered today, or should people rely on copied links and in-app notifications?
4. **NotesBuddy actions waiting for a milestone.** If a project has no milestones when a meeting is processed, actions stay "Not allocated yet" and there is no way to allocate them later. What should happen?
5. **Editing objectives and milestones.** There is no screen to edit or delete them (or to rename a project or organisation, edit or delete a comment, or delete a meeting). Is that wanted for now?
6. **Organisation Owner taking work.** The owner is always Viewer, cannot own tasks, and there is no screen to give them another role. Is that wanted?
7. **Leaving an organisation.** A person in one organisation cannot accept an invitation from another, and there is no screen to leave. What should they do?
8. **Delete without confirmation.** **Delete task** and **Remove from project** act straight away with no "Are you sure?". Should they ask first?
9. **Removed members' tasks.** When someone is removed from a project, their tasks keep them as owner. Should the tasks go back to the Backlog or to the Project Manager?
10. **Retrying a failed meeting.** Only the person who added the transcript can press **Try again**. Should the Project Manager be able to as well?

---

## 18. Messages you may see and what they mean

| Message | Meaning |
| --- | --- |
| "Assign an owner before moving this task into an active status." | To Do, In Progress, Blocked and In Review need an owner. Pick one or use Backlog. |
| "Give a reason when marking a task Blocked." | A Blocked task needs a reason. |
| "Can't mark Done yet: N upstream blocker(s) still open (…)" | Finish or remove those blockers first. |
| "That dependency would create a cycle" | The task you picked already depends on this one. |
| "Only the Project Manager can reassign this task" | Team members can only take unassigned tasks or unassign themselves. |
| "Only the Project Manager can change the Reallocate tag" | Ask the Project Manager. |
| "That person can't own tasks in this project." | They are not on the project, or they hold the Viewer role (the Organisation Owner). |
| "You don't have permission to do that in this project." | Your role does not allow this action. |
| "Pick a milestone. Every task rolls up to an objective." | Choose a milestone in the New task dialog. |
| "The task needs a title." | The title cannot be empty. |
| "Move members off this role before deleting it." | Change those people's roles first. |
| "A role with that name already exists." | Role names must be unique within a project. |
| "That person already belongs to another organisation" | Each person can be in one organisation only. |
| "That person is already a member of this project" | No invitation needed. |
| "The Viewer role is reserved for the organisation owner" | Choose another role. |
| "Only the organisation owner or a Project Manager can create projects" | Team members cannot create projects. |
| "Type the organisation name exactly to confirm" | The typed name did not match. |
| "Your session has ended. Please sign in again." | Sign in and try again. |
| "Only .txt and .vtt transcripts are supported." / "That file is too large." | NotesBuddy file limits. |
| "The transcript is too short to summarise." / "…too long (2 million characters at most)." | NotesBuddy length limits. |
| "You need permission to create tasks to add meeting notes." | The Organisation Owner (Viewer) cannot add meetings. |
| "Only the person who added these notes can process them." | Ask the uploader to press Try again. |

---

## 19. What the app does not do yet

- Open sign-up and magic-link sign-in are switched off on the live site.
- No password reset.
- No editing or deleting of objectives, milestones, comments or meetings, and no renaming of projects or organisations.
- No board (Kanban) view: tasks are shown as tables.
- No file attachments on tasks.
- NotesBuddy: no audio upload or speech-to-text, no calendar sync, no meeting bots.
- One organisation per person.
- Email needs a configured sending service; without it, links are copied by hand.

---

## 20. Appendix: demo accounts

The demo data is fictional. The shared password is in the repository [README](../README.md#run-it-locally).

| Email | Role |
| --- | --- |
| amelia@proddle.test | Organisation Owner of Lumen Labs (Viewer on every project) |
| marcus@proddle.test | Project Manager, Atlas Launch |
| priya@proddle.test | Business Analyst, Atlas Launch |
| kenji@proddle.test | Backend Developer, Atlas Launch |
| lucas@proddle.test | AI & Frontend Developer, Atlas Launch |
| daniel@proddle.test | Project Manager, Pulse Analytics |
| mei@proddle.test | AI & Frontend Developer, Pulse Analytics |
| tom@proddle.test | Backend Developer, Pulse Analytics |
| aisha@proddle.test | QA/Tester, Pulse Analytics |
| omar@proddle.test | Business Analyst, Pulse Analytics |
| sofia@proddle.test | Research & Development, Pulse Analytics |
| zoe@northwind.test | Owner of a different organisation (to show organisations are kept apart) |

Atlas Launch has a pending invitation for nadia@proddle.test as QA/Tester. Pulse Analytics has a processed meeting, "Pulse sprint planning", that shows all three NotesBuddy allocation paths.
