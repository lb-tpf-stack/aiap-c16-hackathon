# Proddle

Task management for geographically distributed teams working toward a shared objective.
Built for the AIAP C16 Hackathon with Next.js (App Router), shadcn/ui (`dashboard-01`), Supabase (Postgres, Auth, Row-Level Security, Realtime) and Tailwind CSS.

Live: https://proddle.vercel.app · Demo deadline: Saturday 5 Dec 2026.

> **New roles (merged 4 Dec 2026, 21:59 UTC).** The role model (Organisation Owner, Project Manager, AI & Frontend Developer, Backend Developer, QA/Tester, Business Analyst, Research & Development) and NotesBuddy's automatic allocation by role are on `main` ([PR #4](https://github.com/lb-tpf-stack/aiap-c16-hackathon/pull/4)). The live database was updated with `supabase/scripts/roles-and-allocation-setup-hosted.sql` on 4 Dec 2026 (~22:00 UTC), so https://proddle.vercel.app uses them; see [Updating the live database](#updating-the-live-database).

## Documentation

| Document | What it covers |
| --- | --- |
| [README.md](README.md) | What Proddle does today, how to run, test and deploy it |
| [docs/user-manual.md](docs/user-manual.md) | User manual: every feature and use case, step by step, by role |
| [docs/roles-and-permissions.md](docs/roles-and-permissions.md) | The seven roles, rules and permission matrix, and the old roles they replace |
| [docs/notesbuddy.md](docs/notesbuddy.md) | NotesBuddy, automatic allocation by role and the "Reallocate" tag |
| [docs/decisions.md](docs/decisions.md) | Log of product decisions and whether each is built |

- Four colour themes from tweakcn: ResolveAI App (`cmmchk1by000004kwag9rfifg`, default), NLAN (`cmli80zt6000004l757xqgizs`), Zen Inspired (`cmlm03etv000204lh15608kec`) and Tokyo Night (`cmv460rwn000104l7045b3563`, dark). The 4-way switch at the top right of every page changes theme, and the browser remembers the choice. Themes are defined in `src/app/globals.css` and listed in `src/lib/themes.ts`.

## What it does

| Feature | How Proddle does it |
| --- | --- |
| Organisations, projects, roles | Sign-up is by invitation only (see [Sign-up and sign-in](#sign-up-and-sign-in)). An Organisation Owner creates projects; Project Managers can create projects too. Each project has a **Project Manager** (invites people, adds custom roles, allocates and reassigns work) and team roles: **AI & Frontend Developer, Backend Developer, QA/Tester, Business Analyst, Research & Development**. One role per person per project. The Organisation Owner sees every project, is added to each as **Viewer**, and alone can delete a project or the organisation. Team members see only their own projects, create tasks, move their own tasks to Done and can unassign themselves; only the Project Manager reassigns. One organisation per person; invites expire after 7 days. Details: [docs/roles-and-permissions.md](docs/roles-and-permissions.md). |
| 1. Clear ownership | Every task has one owner, a status (Backlog, To Do, In Progress, Blocked, In Review, Done), a priority, and audit fields (`created_by`, `updated_by`, `updated_at`). The database rejects an active task with no owner. Unassigned filter and owner avatars everywhere. |
| 2. Time-zone aware dates | All timestamps are `timestamptz` (UTC). Each profile stores an IANA time zone, auto-detected at onboarding with manual override. Due dates show in the viewer's zone, with a tooltip and drawer line for the owner's local time. Overdue and due-within-48h badges. A "Team time" card shows everyone's local time. |
| 3. Dependencies and blockers | Tasks declare `blocked_by` tasks (same project, cycles rejected). Blocked status needs a reason. The database refuses Done while upstream blockers are open, and the UI disables Done with an explanation. Blocked flags in lists, a Blocked Items view and a "Blocked / Needs attention" card. |
| 4. Activity feed and @mentions | A slide-over task drawer shows a chronological activity log written by database triggers (status, owner, priority, due date, title, milestone and dependency changes) plus threaded comments. `@` autocompletes project members, stores structured mentions, creates in-app notifications (live badge and inbox via Realtime) and emails them when Resend is configured. |
| NotesBuddy (meeting notes) | Paste a transcript or upload a `.txt` / `.vtt` file. Claude (Opus 5.5 by default) writes a summary, the decisions made and the actions, each with the role it needs. Every action becomes a To Do task straight away, allocated to the person named in the meeting, else the least-busy member with the needed role, else the Project Manager in Backlog tagged **Reallocate** (badge, filter, sidebar count; reassigning clears it). Long transcripts are split into parts. Assumes everyone consented to the recording. Details: [docs/notesbuddy.md](docs/notesbuddy.md). |
| Profile and saving | The Profile page (`/settings`) has a Dashboard button, a colour theme choice that applies on Save and follows the person to any device (stored in their account and re-applied at sign-in), and a Change password section (current password, new password twice, at least 8 characters) that signs them out everywhere and returns them to the sign-in page. In the task drawer, field and blocker edits wait for **Save changes**, with Discard and an "unsaved changes" prompt on close; comments, Delete task and the task list's inline dropdowns still save at once. |
| 5. Goal hierarchy | Objectives → Milestones → Tasks. Every task belongs to a milestone. Progress bars on milestones and objectives are calculated from task status and update live. Dedicated Objectives & Alignment view. |

## Project structure

```
supabase/
  migrations/001_initial_schema.sql  tables, enums, RLS policies, triggers, RPCs, Realtime publication
  migrations/002_notesbuddy.sql      NotesBuddy meetings and actions
  migrations/003_roles_and_auto_allocation.sql  new roles, owner-as-Viewer, delete organisation, NotesBuddy auto-allocation
  scripts/                           one-off SQL for the live database (Proddle demo logins; roles and allocation setup)
  seed.sql                           fictional teams: Atlas Launch and Pulse Analytics (Lumen Labs) + a 2nd org
  config.jsonc                       local Supabase CLI config
src/
  proxy.ts                           refreshes the Supabase session cookie, guards app routes
  app/
    login/  auth/callback  auth/confirm  auth/signout
    onboarding/                      display name + time zone, then create organisation
    invite/[token]/                  invitation preview and accept
    org/                             Organisation Owner: projects, Project Manager invites, delete project or organisation
    settings/                        profile and time zone
    p/[projectId]/                   project workspace (dashboard-01 sidebar layout)
      page.tsx (Overview)  my-tasks/  tasks/  objectives/  blocked/  notifications/  members/
    actions.ts                       server actions: create invite + email, deliver notification emails
  components/
    app-sidebar.tsx nav-main.tsx nav-user.tsx site-header.tsx   adapted from dashboard-01
    project/                         task table, drawer, mention composer, overview, objectives, inbox, members & roles
    auth/ org/ common/               forms, theme switch, time-zone picker
    ui/                              shadcn components (base-ui)
  lib/                               supabase clients, time-zone helpers, types, email
tests/                               Playwright: database rules + browser end-to-end
docs/                                roles and permissions, NotesBuddy, decision log
.github/workflows/ci.yml             lint, build, local Supabase, full test suite
```

## Sign-up and sign-in

- On the sign-in page, the **Sign up** and **Magic link** tabs are greyed out and cannot be clicked. People sign in with email and password.
- New accounts come only through **invite links**: an invite link still opens the sign-up form.
- To let a new Organisation Owner sign up (or to reopen sign-up and magic links for everyone), set `NEXT_PUBLIC_OPEN_SIGNUP=true` in Vercel and redeploy. It is not set on the live site.
- An invited person who opens the confirmation email in another browser sees "Your email is confirmed. Sign in to continue"; signing in takes them back to their invitation, not to "Create your organisation".
- Submitting "Create organisation" a second time (for example from an old tab) goes to the existing organisation.

## Run it locally

Needs Node 22+ and Docker (for the local Supabase stack).

```bash
npm install
npx supabase start            # starts Postgres, Auth, Realtime, Mailpit in Docker
npx supabase db reset         # applies the migration and seed
npx supabase status -o env    # copy API_URL, ANON_KEY, SERVICE_ROLE_KEY into .env.local (see .env.example)
npm run dev                   # http://localhost:3000
```

Seeded accounts (password `ProddleDemo2026!`, all fictional):

| Email | Role | Time zone |
| --- | --- | --- |
| amelia@proddle.test | Organisation Owner (Viewer on every project) | Europe/London |
| marcus@proddle.test | Project Manager, Atlas Launch | America/New_York |
| priya@proddle.test | Business Analyst, Atlas Launch | Asia/Kolkata |
| kenji@proddle.test | Backend Developer, Atlas Launch | Asia/Tokyo |
| lucas@proddle.test | AI & Frontend Developer, Atlas Launch | America/Sao_Paulo |
| daniel@proddle.test | Project Manager, Pulse Analytics | Africa/Lagos |
| mei@proddle.test | AI & Frontend Developer, Pulse Analytics | Asia/Singapore |
| tom@proddle.test | Backend Developer, Pulse Analytics | Europe/Berlin |
| aisha@proddle.test | QA/Tester, Pulse Analytics | Asia/Karachi |
| omar@proddle.test | Business Analyst, Pulse Analytics | Asia/Dubai |
| sofia@proddle.test | Research & Development, Pulse Analytics | Europe/Madrid |
| zoe@northwind.test | Owner of a different organisation (isolation checks) | Australia/Sydney |

Atlas Launch also has a pending invite for nadia@proddle.test as QA/Tester. Pulse Analytics has a processed "Pulse sprint planning" meeting that shows all three NotesBuddy allocation paths.

The app was renamed from Nudge to Proddle on 4 Dec 2026. A database seeded before then still has the old `@nudge.test` accounts and password; run `supabase/scripts/rename-demo-accounts-to-proddle.sql` once in the Supabase SQL Editor to switch them to the names above.

Local auth emails (magic links) land in Mailpit at http://127.0.0.1:54324.

## Tests

```bash
npm run build && npm run lint
npx playwright test --trace off    # resets the local DB, starts `npm start` if needed, runs 41 tests
```

`tests/db-rules.spec.ts` checks RLS and database rules through the Supabase API (tenant isolation, one organisation per person, owner required, blocked reason, Done guard, cycles, permissions, mentions).
`tests/e2e-*.spec.ts` drive the real app in Chromium: sign-in tabs disabled by default, invite-only sign-up and the confirm-in-another-browser path; owner sign-up → organisation → project → Project Manager invite → custom role → employee invite → task creation; filters; blockers; drawer; @mentions and inbox; objective progress; per-viewer time zones; Organisation Owner as Viewer; theme switch and input visibility in all four themes; NotesBuddy upload, automatic allocation by role, Reallocate and failure handling; profile theme and password change, and the task drawer's Save changes.

NotesBuddy tests never call the real Anthropic API: Playwright starts `tests/fake-anthropic.mjs` on port 4010 and runs the app with `ANTHROPIC_BASE_URL=http://127.0.0.1:4010`. If you start the server yourself before running tests, start it the same way: `ANTHROPIC_BASE_URL=http://127.0.0.1:4010 ANTHROPIC_API_KEY=test-key npm start` (and `node tests/fake-anthropic.mjs`).

## Connect a hosted Supabase project

1. In the Supabase dashboard (account loyolabatch.1991@gmail.com), open your project. Under Project Settings → API copy the Project URL, the anon key and the service_role key.
2. Apply the schema (and, for a demo, the seed) from this repo:
   ```bash
   npx supabase login                                  # opens a browser to sign in
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push --remote                       # applies supabase/migrations
   npx supabase db push --remote --include-seed        # optional: adds the fictional demo team
   ```
   Alternatively paste `supabase/migrations/001_initial_schema.sql` (then `supabase/seed.sql`) into the SQL Editor and run it.
3. Authentication → URL Configuration: set **Site URL** to your deployed URL, and add `http://localhost:3000/**` and `https://<your-app>.vercel.app/**` to Redirect URLs.
4. Authentication → Providers → Email: keep Email enabled. "Confirm email" on means new sign-ups must click the email link first.
5. Supabase's built-in email sender is rate-limited and meant for testing. For real use, set custom SMTP (Authentication → Emails → SMTP), for example with Resend's SMTP details.

## Push to GitHub

The repository is `github.com/lb-tpf-stack/aiap-c16-hackathon`.

```bash
git remote add origin https://github.com/lb-tpf-stack/aiap-c16-hackathon.git   # if not already set
git push -u origin main
```

## Deploy to Vercel

1. Sign in at vercel.com with the loyolabatch.1991@gmail.com account (or GitHub `lb-tpf-stack`), then **Add New → Project → Import** `lb-tpf-stack/aiap-c16-hackathon`. Framework preset: Next.js (detected).
2. Add environment variables (Production and Preview):
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `ANTHROPIC_API_KEY` (for NotesBuddy; from console.anthropic.com), optionally `NOTESBUDDY_MODEL=claude-haiku-5-5` for a cheaper model, and `NEXT_PUBLIC_SITE_URL=https://<your-app>.vercel.app`. Optional: `NEXT_PUBLIC_OPEN_SIGNUP=true` reopens public sign-up and magic links.
3. Deploy. Then put the Vercel URL into Supabase Site URL / Redirect URLs (step 3 above).

Or with the CLI:

```bash
npm i -g vercel
vercel login
vercel link
vercel env add NEXT_PUBLIC_SUPABASE_URL production   # repeat for each variable
vercel --prod
```

## Deploy to Netlify (alternative)

Import the repo in Netlify (it detects Next.js and uses its Next.js runtime), set the same environment variables, and deploy. `URL` from Netlify is used for email links if `NEXT_PUBLIC_SITE_URL` is not set.

## Email (Resend)

Set `RESEND_API_KEY` and `EMAIL_FROM`. `EMAIL_FROM` must use a domain verified in Resend; Resend's `onboarding@resend.dev` test sender only delivers to the Resend account's own address. Without a key, invitations still work: the invite link is shown with a copy button, and in-app notifications work as normal.

## NotesBuddy (AI meeting notes)

1. Create an API key at console.anthropic.com and add it in Vercel as `ANTHROPIC_API_KEY` (Production and Preview), then redeploy. Never paste the key into chat or commit it.
2. Optional: `NOTESBUDDY_MODEL=claude-haiku-5-5` switches from Claude Opus 5.5 to the much cheaper Haiku 5.5.

Without the key, NotesBuddy saves the transcript and shows "NotesBuddy is not set up yet" with a retry button.

## Updating the live database

Each migration must be applied to the hosted Supabase project, either with `npx supabase db push --remote` or by pasting a one-off script into the Supabase SQL Editor and running it once:

| Change | Script | Status |
| --- | --- | --- |
| NotesBuddy (migration 002) | `supabase/migrations/002_notesbuddy.sql` | Applied |
| Demo logins renamed to `@proddle.test` | `supabase/scripts/rename-demo-accounts-to-proddle.sql` | Run 4 Dec 2026 |
| New roles and NotesBuddy auto-allocation (migration 003, PR #4) | `supabase/scripts/roles-and-allocation-setup-hosted.sql` (migration + new demo users + Pulse Analytics) | Run 4 Dec 2026, ~22:00 UTC |

## Known limits

- Email sending is wired to Resend's HTTP API but was not exercised in automated tests (no API key in the test environment).
- NotesBuddy's automated tests use a local fake of the Anthropic API, so the real model's output quality is not covered by tests.
- Notification emails are sent right after the action that creates them (no background queue). A failed send is retried the next time someone triggers delivery, for up to 24 hours.
- Native `<select>` elements are used for inline editing so the table stays fast and keyboard-friendly.
