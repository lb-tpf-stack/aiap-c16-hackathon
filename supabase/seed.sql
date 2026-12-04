-- Proddle seed data: fictional distributed team across London, New York, Bengaluru, Tokyo and Sao Paulo,
-- plus a second organisation used to prove tenant isolation.
-- Every seeded user's password is: ProddleDemo2026!
-- Due dates are relative to now() so overdue / due-soon states always show.

-- ---------------------------------------------------------------------------
-- Users (auth.users + auth.identities). The profiles trigger creates public.profiles rows.
-- ---------------------------------------------------------------------------
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('11111111-1111-4111-8111-111111111111'::uuid, 'amelia@proddle.test', 'Amelia Clarke',  'Europe/London'),
      ('22222222-2222-4222-8222-222222222222'::uuid, 'marcus@proddle.test', 'Marcus Reed',    'America/New_York'),
      ('33333333-3333-4333-8333-333333333333'::uuid, 'priya@proddle.test',  'Priya Nair',     'Asia/Kolkata'),
      ('44444444-4444-4444-8444-444444444444'::uuid, 'kenji@proddle.test',  'Kenji Watanabe', 'Asia/Tokyo'),
      ('55555555-5555-4555-8555-555555555555'::uuid, 'lucas@proddle.test',  'Lucas Silva',    'America/Sao_Paulo'),
      ('66666666-6666-4666-8666-666666666666'::uuid, 'zoe@northwind.test','Zoe Hart',       'Australia/Sydney'),
      -- Pulse Analytics team (second Lumen Labs project)
      ('77777777-7777-4777-8777-777777777777'::uuid, 'daniel@proddle.test', 'Daniel Okafor', 'Africa/Lagos'),
      ('88888888-8888-4888-8888-888888888888'::uuid, 'mei@proddle.test',    'Mei Lin',       'Asia/Singapore'),
      ('99999999-9999-4999-8999-999999999999'::uuid, 'tom@proddle.test',    'Tom Fischer',   'Europe/Berlin'),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 'aisha@proddle.test',  'Aisha Khan',    'Asia/Karachi'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'omar@proddle.test',   'Omar Haddad',   'Asia/Dubai'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, 'sofia@proddle.test',  'Sofia Moreno',  'Europe/Madrid')
    ) as t(id, email, name, tz)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
      extensions.crypt('ProddleDemo2026!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', u.name),
      now(), now(), '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text,
      jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
      'email', now(), now(), now());
    update public.profiles set display_name = u.name, timezone = u.tz where id = u.id;
  end loop;
end $$;

-- Helper: act as a given user so auth.uid() and the activity log attribute changes correctly.
create or replace function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, false);
$$;

-- ---------------------------------------------------------------------------
-- Organisations, projects, roles, members
-- ---------------------------------------------------------------------------
do $$
declare
  amelia uuid := '11111111-1111-4111-8111-111111111111';
  marcus uuid := '22222222-2222-4222-8222-222222222222';
  priya  uuid := '33333333-3333-4333-8333-333333333333';
  kenji  uuid := '44444444-4444-4444-8444-444444444444';
  lucas  uuid := '55555555-5555-4555-8555-555555555555';
  zoe    uuid := '66666666-6666-4666-8666-666666666666';
  org uuid; org2 uuid; proj uuid; proj2 uuid;
  r_admin uuid; r_ba uuid; r_be uuid; r_fe uuid; r_qa uuid;
  o1 uuid; o2 uuid; m1 uuid; m2 uuid; m3 uuid; m4 uuid;
  t uuid[] := array[]::uuid[];
  c1 uuid;
begin
  perform pg_temp.act_as(amelia);
  org := public.create_organization('Lumen Labs');
  proj := public.create_project(org, 'Atlas Launch', 'Ship the Atlas mobile app to three regions by end of quarter.');

  -- Amelia created the project, so she is on it as Viewer (the owner's default role).
  select id into r_admin   from public.project_roles where project_id = proj and name = 'Project Manager';
  select id into r_ba      from public.project_roles where project_id = proj and name = 'Business Analyst';
  select id into r_be      from public.project_roles where project_id = proj and name = 'Backend Developer';
  select id into r_fe      from public.project_roles where project_id = proj and name = 'AI & Frontend Developer';
  select id into r_qa      from public.project_roles where project_id = proj and name = 'QA/Tester';

  insert into public.organization_members (org_id, user_id, role) values
    (org, marcus, 'member'), (org, priya, 'member'), (org, kenji, 'member'), (org, lucas, 'member');
  insert into public.project_members (project_id, user_id, role_id, added_by) values
    (proj, marcus, r_admin, amelia),
    (proj, priya, r_ba, marcus),
    (proj, kenji, r_be, marcus),
    (proj, lucas, r_fe, marcus);

  -- A pending invitation, so the Members page shows one.
  insert into public.invitations (org_id, project_id, role_id, email, invited_by)
  values (org, proj, r_qa, 'nadia@proddle.test', marcus);

  -- ---------------------------------------------------------------------
  -- Objectives -> milestones
  -- ---------------------------------------------------------------------
  perform pg_temp.act_as(marcus);
  insert into public.objectives (project_id, title, description, owner_id, due_at, created_by)
  values (proj, 'Launch Atlas in UK, US and Japan', 'Public release in all three app stores.', marcus, now() + interval '30 days', marcus)
  returning id into o1;
  insert into public.objectives (project_id, title, description, owner_id, due_at, created_by)
  values (proj, 'Reach 99.9% crash-free sessions', 'Stability bar before marketing push.', priya, now() + interval '45 days', marcus)
  returning id into o2;

  insert into public.milestones (objective_id, project_id, title, owner_id, due_at, created_by)
  values (o1, proj, 'Beta build approved by stores', kenji, now() + interval '7 days', marcus) returning id into m1;
  insert into public.milestones (objective_id, project_id, title, owner_id, due_at, created_by)
  values (o1, proj, 'Localisation complete (EN, JA)', kenji, now() + interval '14 days', marcus) returning id into m2;
  insert into public.milestones (objective_id, project_id, title, owner_id, due_at, created_by)
  values (o2, proj, 'Crash reporting in place', priya, now() + interval '5 days', marcus) returning id into m3;
  insert into public.milestones (objective_id, project_id, title, owner_id, due_at, created_by)
  values (o2, proj, 'Top 10 crashes fixed', priya, now() + interval '21 days', marcus) returning id into m4;

  -- ---------------------------------------------------------------------
  -- Tasks (statuses chosen so every view has data)
  -- ---------------------------------------------------------------------
  insert into public.tasks (id, project_id, milestone_id, title, status, priority, owner_id, due_at, created_by) values
    ('a0000000-0000-4000-8000-000000000001', proj, m1, 'Set up App Store Connect and Play Console listings', 'done', 'high', marcus, now() - interval '3 days', marcus),
    ('a0000000-0000-4000-8000-000000000002', proj, m1, 'Produce store screenshots for all device sizes', 'in_progress', 'medium', kenji, now() + interval '20 hours', marcus),
    ('a0000000-0000-4000-8000-000000000003', proj, m1, 'Write privacy nutrition labels', 'in_review', 'high', priya, now() - interval '6 hours', marcus),
    ('a0000000-0000-4000-8000-000000000004', proj, m1, 'Submit beta build for review', 'todo', 'urgent', marcus, now() + interval '2 days', marcus),
    ('a0000000-0000-4000-8000-000000000005', proj, m2, 'Extract UI strings to translation files', 'done', 'medium', kenji, now() - interval '5 days', marcus),
    ('a0000000-0000-4000-8000-000000000006', proj, m2, 'Japanese translation pass', 'todo', 'high', kenji, now() + interval '6 days', marcus),
    ('a0000000-0000-4000-8000-000000000007', proj, m2, 'Right-to-left layout audit', 'backlog', 'low', null, null, priya),
    ('a0000000-0000-4000-8000-000000000008', proj, m3, 'Integrate crash reporter SDK', 'done', 'high', priya, now() - interval '2 days', priya),
    ('a0000000-0000-4000-8000-000000000009', proj, m3, 'Upload debug symbols in CI', 'in_progress', 'medium', priya, now() + interval '1 day', priya),
    ('a0000000-0000-4000-8000-000000000010', proj, m4, 'Fix crash on cold start (Android 12)', 'todo', 'urgent', kenji, now() - interval '1 day', priya),
    ('a0000000-0000-4000-8000-000000000011', proj, m4, 'Fix image cache memory leak', 'backlog', 'medium', null, now() + interval '10 days', priya),
    ('a0000000-0000-4000-8000-000000000012', proj, m4, 'Crash-free dashboard for leadership', 'backlog', 'low', null, null, priya);

  -- Dependencies (blocked_by)
  insert into public.task_dependencies (task_id, blocked_by_task_id, created_by) values
    ('a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002', marcus),
    ('a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000003', marcus),
    ('a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000005', kenji),
    ('a0000000-0000-4000-8000-000000000010', 'a0000000-0000-4000-8000-000000000009', priya);

  -- Explicitly Blocked task with a reason
  perform pg_temp.act_as(kenji);
  update public.tasks set status = 'blocked', blocked_reason = 'Waiting for symbol upload so the crash stack is readable.'
  where id = 'a0000000-0000-4000-8000-000000000010';

  -- Comments with a structured @mention
  insert into public.task_comments (task_id, project_id, author_id, body, created_at)
  values ('a0000000-0000-4000-8000-000000000010', proj, kenji,
          '@Priya Nair can you check if the symbols job runs on release branches too?', now() - interval '3 hours')
  returning id into c1;
  insert into public.comment_mentions (comment_id, user_id, project_id) values (c1, priya, proj);
  insert into public.notifications (user_id, project_id, task_id, comment_id, actor_id, kind, data, emailed_at)
  values (priya, proj, 'a0000000-0000-4000-8000-000000000010', c1, kenji, 'mention',
          jsonb_build_object('title', 'Fix crash on cold start (Android 12)', 'excerpt', '@Priya Nair can you check if the symbols job runs on release branches too?'),
          now());
  perform public.log_activity('a0000000-0000-4000-8000-000000000010', proj, 'commented', jsonb_build_object('comment_id', c1), kenji);

  insert into public.task_comments (task_id, project_id, parent_id, author_id, body, created_at)
  values ('a0000000-0000-4000-8000-000000000010', proj, c1, priya,
          'Only on main right now. I will add release/* tonight IST.', now() - interval '2 hours');

  -- ---------------------------------------------------------------------
  -- NotesBuddy: one processed meeting whose actions were allocated automatically
  -- ---------------------------------------------------------------------
  insert into public.meetings (id, project_id, title, held_at, source, transcript, status, summary, decisions, created_by, processed_at)
  values ('b0000000-0000-4000-8000-000000000001', proj, 'Weekly launch sync', now() - interval '1 day', 'paste',
    E'Marcus: Morning all. Two things today: the beta submission and crash reporting.\n'
    'Kenji: Screenshots for the large iPad size are still missing. I can finish them by Thursday.\n'
    'Priya: Symbols upload works on main. I will add release branches to the CI job by Friday.\n'
    'Marcus: Let''s agree we submit the beta only after the privacy labels are approved.\n'
    'Priya: Agreed. Also someone should write a short runbook for reading crash reports.\n'
    'Marcus: Lucas, could you draft the App Store release notes for the UK and US?\n'
    'Lucas: Sure, I''ll have a first draft early next week.',
    'ready',
    'The team reviewed progress toward the beta submission and crash reporting. Store screenshots for the large iPad size are the last missing assets. Symbol upload works on main but not yet on release branches. The group agreed the beta will only be submitted once the privacy labels are approved.',
    '["Submit the beta only after the privacy nutrition labels are approved."]'::jsonb,
    marcus, now() - interval '1 day');
  insert into public.meeting_actions (meeting_id, project_id, position, title, details, suggested_owner_name, suggested_owner_id, suggested_due_at, suggested_milestone_id, priority) values
    ('b0000000-0000-4000-8000-000000000001', proj, 0, 'Add release branches to the symbols upload job', 'Symbols only upload from main today.', 'Priya Nair', priya, now() + interval '2 days', m3, 'high'),
    ('b0000000-0000-4000-8000-000000000001', proj, 1, 'Write a runbook for reading crash reports', 'Short guide so anyone can triage a crash.', null, null, null, m3, 'medium'),
    ('b0000000-0000-4000-8000-000000000001', proj, 2, 'Draft App Store release notes for UK and US', 'First draft early next week.', 'Lucas Silva', lucas, now() + interval '5 days', m1, 'medium');
  perform pg_temp.act_as(marcus);
  perform public.allocate_meeting_actions('b0000000-0000-4000-8000-000000000001');

  -- Seed notifications are marked as already emailed so the demo does not send old mail.
  update public.notifications set emailed_at = now() where emailed_at is null;

  -- ---------------------------------------------------------------------
  -- Second organisation (tenant isolation checks)
  -- ---------------------------------------------------------------------
  perform pg_temp.act_as(zoe);
  org2 := public.create_organization('Northwind Studio');
  proj2 := public.create_project(org2, 'Harbour Website', 'Marketing site rebuild.');
  -- Zoe is both owner and Project Manager of her one-person organisation.
  update public.project_members set role_id = (select id from public.project_roles where project_id = proj2 and is_admin)
  where project_id = proj2 and user_id = zoe;

  perform set_config('request.jwt.claims', '', false);
end $$;

-- ---------------------------------------------------------------------------
-- Second Lumen Labs project: Pulse Analytics, with 7 members, one per role.
-- Amelia (Organisation Owner) is added automatically as Viewer when the project is created.
-- ---------------------------------------------------------------------------
do $$
declare
  amelia uuid := '11111111-1111-4111-8111-111111111111';
  daniel uuid := '77777777-7777-4777-8777-777777777777';
  mei    uuid := '88888888-8888-4888-8888-888888888888';
  tom    uuid := '99999999-9999-4999-8999-999999999999';
  aisha  uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  omar   uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  sofia  uuid := 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  org uuid; proj uuid; o1 uuid; m1 uuid; m2 uuid;
begin
  select org_id into org from public.organization_members where user_id = amelia and role = 'owner';
  if org is null then
    raise exception 'Amelia''s organisation (Lumen Labs) was not found';
  end if;
  if exists (select 1 from public.projects where org_id = org and name = 'Pulse Analytics') then
    raise notice 'Pulse Analytics already exists, nothing to do';
    return;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', amelia, 'role', 'authenticated')::text, true);
  proj := public.create_project(org, 'Pulse Analytics', 'Customer analytics dashboard with AI insights, live by end of January.');

  insert into public.organization_members (org_id, user_id, role)
  select org, u, 'member' from unnest(array[daniel, mei, tom, aisha, omar, sofia]) as u
  on conflict do nothing;
  insert into public.project_members (project_id, user_id, role_id, added_by)
  select proj, x.u, r.id, amelia
  from (values (daniel, 'Project Manager'), (mei, 'AI & Frontend Developer'), (tom, 'Backend Developer'),
               (aisha, 'QA/Tester'), (omar, 'Business Analyst'), (sofia, 'Research & Development')) as x(u, role_name)
  join public.project_roles r on r.project_id = proj and r.name = x.role_name;

  perform set_config('request.jwt.claims', json_build_object('sub', daniel, 'role', 'authenticated')::text, true);
  insert into public.objectives (project_id, title, description, owner_id, due_at, created_by)
  values (proj, 'Launch the Pulse dashboard to pilot customers', 'Three pilot customers using it weekly.', daniel, now() + interval '50 days', daniel)
  returning id into o1;
  insert into public.milestones (objective_id, project_id, title, owner_id, due_at, created_by)
  values (o1, proj, 'Data pipeline and API ready', tom, now() + interval '12 days', daniel) returning id into m1;
  insert into public.milestones (objective_id, project_id, title, owner_id, due_at, created_by)
  values (o1, proj, 'Dashboard and AI insights in pilot', mei, now() + interval '30 days', daniel) returning id into m2;

  insert into public.tasks (project_id, milestone_id, title, status, priority, owner_id, due_at, created_by) values
    (proj, m1, 'Write requirements for the pilot dashboards', 'done', 'high', omar, now() - interval '4 days', daniel),
    (proj, m1, 'Design the events table and ingestion API', 'in_progress', 'high', tom, now() + interval '3 days', daniel),
    (proj, m1, 'Load test the ingestion API', 'todo', 'medium', aisha, now() + interval '9 days', daniel),
    (proj, m2, 'Build the dashboard layout and charts', 'in_progress', 'high', mei, now() + interval '8 days', daniel),
    (proj, m2, 'Prototype anomaly detection on sample data', 'in_progress', 'medium', sofia, now() + interval '6 days', daniel),
    (proj, m2, 'Write test plan for the pilot release', 'todo', 'medium', aisha, now() + interval '14 days', daniel),
    (proj, m2, 'Interview pilot customers about key metrics', 'todo', 'medium', omar, now() + interval '5 days', daniel),
    (proj, m2, 'Plan the pilot launch webinar', 'backlog', 'low', null, null, daniel);

  -- A processed NotesBuddy meeting whose actions were allocated by role.
  insert into public.meetings (id, project_id, title, held_at, source, transcript, status, summary, decisions, created_by, processed_at)
  values ('b0000000-0000-4000-8000-000000000002', proj, 'Pulse sprint planning', now() - interval '2 hours', 'paste',
    E'Daniel: Let''s plan the sprint. The pipeline is close, so focus shifts to the dashboard.\n'
    'Omar: Pilot customers keep asking for a weekly email summary. We need a short spec for it.\n'
    'Mei: The charts need a dark-on-light colour palette check before the pilot.\n'
    'Tom: We still need an endpoint that returns weekly aggregates.\n'
    'Aisha: Someone has to write regression tests for the ingestion API.\n'
    'Sofia: I can look into which forecasting model works on small data.\n'
    'Daniel: And we need a plan for customer support during the pilot.',
    'ready',
    'The team planned the next sprint now that the data pipeline is nearly ready. Work moves to the dashboard, a weekly aggregates endpoint, regression tests and a forecasting spike. Pilot customers want a weekly email summary, which needs a spec. Support during the pilot has no owner yet.',
    '["Focus this sprint on the dashboard and weekly aggregates."]'::jsonb,
    daniel, now() - interval '2 hours');
  insert into public.meeting_actions (meeting_id, project_id, position, title, details, needed_role, suggested_owner_name, suggested_owner_id, suggested_due_at, suggested_milestone_id, priority) values
    ('b0000000-0000-4000-8000-000000000002', proj, 0, 'Write a spec for the weekly email summary', 'Pilot customers asked for it.', 'Business Analyst', null, null, now() + interval '4 days', m2, 'medium'),
    ('b0000000-0000-4000-8000-000000000002', proj, 1, 'Check chart colours for contrast', 'Before the pilot.', 'AI & Frontend Developer', null, null, now() + interval '6 days', m2, 'medium'),
    ('b0000000-0000-4000-8000-000000000002', proj, 2, 'Add a weekly aggregates endpoint', 'Feeds the dashboard and the email summary.', 'Backend Developer', null, null, now() + interval '7 days', m1, 'high'),
    ('b0000000-0000-4000-8000-000000000002', proj, 3, 'Write regression tests for the ingestion API', null, 'QA/Tester', null, null, now() + interval '8 days', m1, 'medium'),
    ('b0000000-0000-4000-8000-000000000002', proj, 4, 'Compare forecasting models on small data', null, 'Research & Development', 'Sofia Moreno', sofia, now() + interval '10 days', m2, 'low'),
    ('b0000000-0000-4000-8000-000000000002', proj, 5, 'Plan customer support for the pilot', 'Nobody owns this yet.', null, null, null, null, m2, 'medium');
  perform public.allocate_meeting_actions('b0000000-0000-4000-8000-000000000002');

  -- Demo notifications are marked as already emailed so the demo does not send old mail.
  update public.notifications set emailed_at = now() where emailed_at is null and project_id = proj;
  perform set_config('request.jwt.claims', '', true);
end $$;
