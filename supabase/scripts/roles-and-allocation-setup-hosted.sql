-- Proddle: new roles + NotesBuddy auto-allocation, for the HOSTED Supabase database.
-- Paste this whole file into Supabase Dashboard -> SQL Editor -> New query, then click Run. Run it once.
-- It does three things:
--   1. Applies migration 003 (supabase/migrations/003_roles_and_auto_allocation.sql), unchanged.
--   2. Updates the demo data: six new demo people and a second project, Pulse Analytics, with 7 members;
--      Atlas Launch's old custom "QA Reviewer" role is replaced by QA/Tester.
--   3. Records migration 003 as applied, so a later `supabase db push` does not run it again.
-- New demo logins use the same password as the others: ProddleDemo2026!

-- New roles and NotesBuddy auto-allocation (decided 4 Dec 2026).
--
-- Roles per project:
--   Project Manager (locked, was "Project Admin"): runs the project, invites people, adds roles, reassigns work.
--   AI & Frontend Developer, Backend Developer, QA/Tester, Business Analyst, Research & Development:
--     create tasks, move their own tasks to Done, unassign themselves, comment, manage blockers.
--   Viewer (locked): only for the Organisation Owner, who is added to every project as a Viewer.
-- The Organisation Owner no longer holds every permission. They see all projects, invite Project Managers,
-- and are the only person who can delete projects or the organisation.
-- NotesBuddy no longer waits for review: actions become tasks straight away, allocated by role and
-- balanced by open workload. When in doubt a task goes to the Project Manager with the Reallocate flag.

-- ---------------------------------------------------------------------------
-- Schema changes
-- ---------------------------------------------------------------------------
alter table public.project_roles add column is_viewer boolean not null default false;  -- the locked owner-only Viewer role
alter table public.tasks add column needs_reallocation boolean not null default false;   -- "Reallocate" tag
create index on public.tasks (project_id) where needs_reallocation;

alter table public.meeting_actions add column needed_role text;
alter table public.meeting_actions add column assigned_to uuid references public.profiles (id) on delete set null;
alter table public.meeting_actions add column allocation text check (allocation in ('named', 'role', 'reallocate'));
alter table public.meeting_actions drop constraint meeting_actions_status_check;
alter table public.meeting_actions add constraint meeting_actions_status_check
  check (status in ('pending', 'allocated', 'approved', 'rejected'));

-- Meeting review is gone, so its permission goes too.
update public.project_roles set permissions = array_remove(permissions, 'review_actions');
drop policy "meetings: update" on public.meetings;
drop policy "meetings: delete" on public.meetings;
drop function public.review_meeting_action(uuid, boolean, text, uuid, public.task_priority, timestamptz);
drop function public.notify_reviewers(uuid);
delete from public.permissions where key = 'review_actions';

create policy "meetings: update" on public.meetings for update to authenticated
  using (created_by = auth.uid() or public.has_project_permission(project_id, 'assign_tasks'))
  with check (created_by = auth.uid() or public.has_project_permission(project_id, 'assign_tasks'));
create policy "meetings: delete" on public.meetings for delete to authenticated
  using (created_by = auth.uid() or public.has_project_permission(project_id, 'assign_tasks'));

-- ---------------------------------------------------------------------------
-- Permissions: the Organisation Owner gets only what their project role gives them.
-- ---------------------------------------------------------------------------
create or replace function public.has_project_permission(p_project uuid, p_perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.project_members m
    join public.project_roles r on r.id = m.role_id
    where m.project_id = p_project
      and m.user_id = auth.uid()
      and (r.is_admin or p_perm = any (r.permissions))
  )
$$;

-- Is the current user a Project Manager of any project in this organisation?
create or replace function public.is_project_manager_in(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.project_members m
    join public.project_roles r on r.id = m.role_id
    join public.projects p on p.id = m.project_id
    where p.org_id = p_org and m.user_id = auth.uid() and r.is_admin
  )
$$;
grant execute on function public.is_project_manager_in(uuid) to authenticated;

-- The default roles for a new project.
create or replace function public.create_default_roles(p_project uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.project_roles (project_id, name, description, permissions, is_admin, is_viewer) values
    (p_project, 'Project Manager', 'Project owner and admin: invites people, adds roles, allocates and reassigns work.',
      array(select key from public.permissions order by sort), true, false),
    (p_project, 'AI & Frontend Developer', 'Builds the user interface and AI features.',
      array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false, false),
    (p_project, 'Backend Developer', 'Builds APIs, data and infrastructure.',
      array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false, false),
    (p_project, 'QA/Tester', 'Tests features and reports defects.',
      array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false, false),
    (p_project, 'Business Analyst', 'Gathers requirements and writes specifications.',
      array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false, false),
    (p_project, 'Research & Development', 'Researches and prototypes new ideas.',
      array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false, false),
    (p_project, 'Viewer', 'The Organisation Owner''s default access: read and comment.',
      array['view','comment'], false, true)
$$;
revoke all on function public.create_default_roles(uuid) from public, anon, authenticated;

-- Projects are created by the Organisation Owner or by a Project Manager ("Project Owner").
-- A Project Manager who creates a project manages it; the Organisation Owner is always added as Viewer.
create or replace function public.create_project(p_org uuid, p_name text, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
  owner_id uuid;
  creator_is_owner boolean := public.is_org_owner(p_org);
begin
  if not (creator_is_owner or public.is_project_manager_in(p_org)) then
    raise exception 'Only the organisation owner or a Project Manager can create projects' using errcode = '42501';
  end if;
  insert into public.projects (org_id, name, description, created_by)
  values (p_org, trim(p_name), p_description, auth.uid()) returning id into new_id;
  perform public.create_default_roles(new_id);

  select user_id into owner_id from public.organization_members where org_id = p_org and role = 'owner';
  if owner_id is not null then
    insert into public.project_members (project_id, user_id, role_id, added_by)
    select new_id, owner_id, id, auth.uid() from public.project_roles where project_id = new_id and is_viewer;
  end if;
  if not creator_is_owner then
    insert into public.project_members (project_id, user_id, role_id, added_by)
    select new_id, auth.uid(), id, auth.uid() from public.project_roles where project_id = new_id and is_admin;
  end if;
  return new_id;
end;
$$;

-- Only the Organisation Owner can delete the organisation. Everything in it goes too.
create or replace function public.delete_organization(p_org uuid, p_confirm_name text)
returns void language plpgsql security definer set search_path = public as $$
declare
  org_name text;
begin
  if not public.is_org_owner(p_org) then
    raise exception 'Only the organisation owner can delete the organisation' using errcode = '42501';
  end if;
  select name into org_name from public.organizations where id = p_org;
  if org_name is null or trim(coalesce(p_confirm_name, '')) <> org_name then
    raise exception 'Type the organisation name exactly to confirm' using errcode = '22023';
  end if;
  delete from public.organizations where id = p_org;
end;
$$;
revoke all on function public.delete_organization(uuid, text) from public, anon;
grant execute on function public.delete_organization(uuid, text) to authenticated;

-- Invitations: the Viewer role is reserved for the Organisation Owner.
create or replace function public.create_invitation(p_project uuid, p_email text, p_role uuid)
returns table (id uuid, token uuid, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  role_row public.project_roles;
  org uuid := public.project_org(p_project);
  clean_email text := lower(trim(p_email));
  existing_org uuid;
begin
  select * into role_row from public.project_roles where public.project_roles.id = p_role and project_id = p_project;
  if role_row.id is null then
    raise exception 'Role not found in this project' using errcode = '22023';
  end if;
  if role_row.is_viewer then
    raise exception 'The Viewer role is reserved for the organisation owner' using errcode = '22023';
  end if;
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  if role_row.is_admin then
    if not (public.is_org_owner(org) or public.has_project_permission(p_project, 'manage_roles')) then
      raise exception 'Only the organisation owner or a Project Manager can invite Project Managers' using errcode = '42501';
    end if;
  elsif not public.has_project_permission(p_project, 'manage_members') then
    raise exception 'You do not have permission to invite members' using errcode = '42501';
  end if;

  select om.org_id into existing_org
  from public.organization_members om join public.profiles p on p.id = om.user_id
  where lower(p.email) = clean_email;
  if existing_org is not null and existing_org <> org then
    raise exception 'That person already belongs to another organisation' using errcode = '23505';
  end if;

  if exists (
    select 1 from public.project_members pm join public.profiles p on p.id = pm.user_id
    where pm.project_id = p_project and lower(p.email) = clean_email
  ) then
    raise exception 'That person is already a member of this project' using errcode = '23505';
  end if;

  update public.invitations set revoked_at = now()
  where project_id = p_project and lower(email) = clean_email and accepted_at is null and revoked_at is null;

  return query
  insert into public.invitations (org_id, project_id, role_id, email, invited_by)
  values (org, p_project, p_role, clean_email, auth.uid())
  returning public.invitations.id, public.invitations.token, public.invitations.expires_at;
end;
$$;

-- Membership guard: only the Organisation Owner may hold the Viewer role, and only the owner
-- may change or remove their own membership.
create or replace function public.project_members_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  org uuid;
  target_is_owner boolean;
  role_is_viewer boolean;
begin
  if tg_op = 'DELETE' then
    org := public.project_org(old.project_id);
    if auth.uid() is not null and auth.uid() <> old.user_id
       and exists (select 1 from public.organization_members where org_id = org and user_id = old.user_id and role = 'owner') then
      raise exception 'The organisation owner cannot be removed from a project' using errcode = '42501';
    end if;
    return old;
  end if;

  org := public.project_org(new.project_id);
  target_is_owner := exists (select 1 from public.organization_members where org_id = org and user_id = new.user_id and role = 'owner');
  select is_viewer into role_is_viewer from public.project_roles where id = new.role_id and project_id = new.project_id;
  if role_is_viewer is null then
    raise exception 'Role not found in this project' using errcode = '22023';
  end if;
  if role_is_viewer and not target_is_owner then
    raise exception 'The Viewer role is reserved for the organisation owner' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' and new.role_id is distinct from old.role_id and target_is_owner
     and auth.uid() is not null and auth.uid() <> new.user_id then
    raise exception 'Only the organisation owner can change their own role' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger project_members_guard
  before insert or update or delete on public.project_members
  for each row execute function public.project_members_guard();

-- Viewer, like Project Manager, is locked: it cannot be edited or deleted.
drop policy "roles: create" on public.project_roles;
drop policy "roles: update custom" on public.project_roles;
drop policy "roles: delete custom" on public.project_roles;
create policy "roles: create" on public.project_roles for insert to authenticated
  with check (public.has_project_permission(project_id, 'manage_roles') and not is_admin and not is_viewer);
create policy "roles: update custom" on public.project_roles for update to authenticated
  using (public.has_project_permission(project_id, 'manage_roles') and not is_admin and not is_viewer)
  with check (public.has_project_permission(project_id, 'manage_roles') and not is_admin and not is_viewer);
create policy "roles: delete custom" on public.project_roles for delete to authenticated
  using (public.has_project_permission(project_id, 'manage_roles') and not is_admin and not is_viewer);

-- ---------------------------------------------------------------------------
-- Task rules
-- ---------------------------------------------------------------------------
create or replace function public.tasks_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  open_blockers int;
  ms_project uuid;
  system_allocation boolean := coalesce(current_setting('proddle.allocating', true), '') = 'on';
begin
  select project_id into ms_project from public.milestones where id = new.milestone_id;
  if ms_project is distinct from new.project_id then
    raise exception 'Milestone belongs to a different project' using errcode = '23514';
  end if;

  if new.owner_id is not null and (tg_op = 'INSERT' or new.owner_id is distinct from old.owner_id) then
    if not exists (
      select 1 from public.project_members pm join public.project_roles r on r.id = pm.role_id
      where pm.project_id = new.project_id and pm.user_id = new.owner_id and not r.is_viewer
    ) then
      raise exception 'Owner must be a member of this project with a working role' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_by := coalesce(auth.uid(), new.created_by);
    if auth.uid() is not null and not system_allocation
       and new.owner_id is not null and new.owner_id <> auth.uid()
       and not public.has_project_permission(new.project_id, 'assign_tasks') then
      raise exception 'Only the Project Manager can assign tasks to others' using errcode = '42501';
    end if;
    if auth.uid() is not null and not system_allocation and new.needs_reallocation
       and not public.has_project_permission(new.project_id, 'assign_tasks') then
      new.needs_reallocation := false;
    end if;
  else
    new.updated_at := now();
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.created_by := old.created_by;
    new.project_id := old.project_id;
    -- Only the Project Manager reassigns. Anyone may claim an unowned task or unassign themselves.
    if auth.uid() is not null and not system_allocation
       and new.owner_id is distinct from old.owner_id
       and not public.has_project_permission(new.project_id, 'assign_tasks')
       and not (old.owner_id is null and new.owner_id = auth.uid())
       and not (old.owner_id = auth.uid() and new.owner_id is null) then
      raise exception 'Only the Project Manager can reassign this task' using errcode = '42501';
    end if;
    if auth.uid() is not null and not system_allocation
       and new.needs_reallocation is distinct from old.needs_reallocation
       and not public.has_project_permission(new.project_id, 'assign_tasks') then
      raise exception 'Only the Project Manager can change the Reallocate tag' using errcode = '42501';
    end if;
    -- A new owner clears the Reallocate tag.
    if new.owner_id is distinct from old.owner_id and new.needs_reallocation = old.needs_reallocation then
      new.needs_reallocation := false;
    end if;
  end if;

  -- A task without an owner goes back to the Backlog (active tasks need an owner).
  if new.owner_id is null and new.status in ('todo', 'in_progress', 'blocked', 'in_review')
     and tg_op = 'UPDATE' and old.owner_id is not null then
    new.status := 'backlog';
  end if;

  if new.status <> 'blocked' then
    new.blocked_reason := null;
  end if;

  if new.status = 'done' and (tg_op = 'INSERT' or old.status <> 'done') then
    select count(*) into open_blockers
    from public.task_dependencies d
    join public.tasks b on b.id = d.blocked_by_task_id
    where d.task_id = new.id and b.status <> 'done';
    if open_blockers > 0 then
      raise exception 'Cannot mark as Done: % upstream blocker(s) are not done yet', open_blockers
        using errcode = 'P0001', hint = 'NUDGE_OPEN_BLOCKERS';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- NotesBuddy auto-allocation
-- ---------------------------------------------------------------------------
-- Allocates every pending action of a meeting: a person clearly named in the meeting first, then the
-- member of the needed role with the fewest open tasks; otherwise the Project Manager with Reallocate.
-- Callable by the person who uploaded the meeting (and by migrations or seed scripts).
create or replace function public.allocate_meeting_actions(p_meeting uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  m public.meetings;
  a public.meeting_actions;
  pm uuid;
  ms uuid;
  owner uuid;
  how text;
  reason text;
  role_name text;
  new_task uuid;
  done int := 0;
begin
  select * into m from public.meetings where id = p_meeting;
  if not found or (auth.uid() is not null and m.created_by is distinct from auth.uid()) then
    raise exception 'Meeting not found' using errcode = 'P0002';
  end if;

  select pmem.user_id into pm
  from public.project_members pmem join public.project_roles r on r.id = pmem.role_id
  where pmem.project_id = m.project_id and r.is_admin
  order by pmem.added_at, pmem.user_id
  limit 1;

  perform set_config('proddle.allocating', 'on', true);

  for a in select * from public.meeting_actions where meeting_id = p_meeting and status = 'pending' order by position loop
    ms := coalesce(a.suggested_milestone_id, (
      select id from public.milestones where project_id = m.project_id
      order by due_at nulls last, created_at limit 1));
    continue when ms is null;  -- no milestone in the project yet: leave the action pending

    owner := null;
    how := 'reallocate';
    role_name := null;

    -- 1. Someone in the meeting clearly took it on.
    if a.suggested_owner_id is not null and exists (
      select 1 from public.project_members x join public.project_roles r on r.id = x.role_id
      where x.project_id = m.project_id and x.user_id = a.suggested_owner_id and not r.is_viewer
    ) then
      owner := a.suggested_owner_id;
      how := 'named';
      reason := 'named in the meeting';
    end if;

    -- 2. The member of the needed role with the fewest open tasks.
    if owner is null and a.needed_role is not null then
      select r.name into role_name from public.project_roles r
      where r.project_id = m.project_id and not r.is_viewer and lower(r.name) = lower(trim(a.needed_role));
      if role_name is not null then
        select x.user_id into owner
        from public.project_members x
        join public.project_roles r on r.id = x.role_id
        where x.project_id = m.project_id and r.name = role_name
        order by (select count(*) from public.tasks t
                  where t.project_id = m.project_id and t.owner_id = x.user_id and t.status <> 'done'),
                 x.added_at, x.user_id
        limit 1;
        if owner is not null then
          how := 'role';
          reason := 'the ' || role_name || ' with the fewest open tasks';
        end if;
      end if;
    end if;

    -- 3. In doubt: the Project Manager, tagged Reallocate.
    if owner is null then
      owner := pm;
      how := 'reallocate';
      reason := case
        when a.needed_role is null then 'no clear role in the meeting'
        when role_name is null then 'no "' || a.needed_role || '" role in this project'
        else 'nobody holds the ' || role_name || ' role yet' end;
    end if;

    insert into public.tasks (project_id, milestone_id, title, description, status, priority, owner_id, due_at, needs_reallocation, created_by)
    values (
      m.project_id, ms, a.title,
      concat_ws(E'\n\n',
        nullif(trim(coalesce(a.details, '')), ''),
        'From meeting "' || m.title || '" (NotesBuddy). '
          || case when how = 'reallocate' then 'Sent to the Project Manager to reallocate: ' || reason || '.'
                  else 'Allocated automatically: ' || reason || '.' end),
      case when how = 'reallocate' then 'backlog'::public.task_status else 'todo'::public.task_status end,
      a.priority, owner, a.suggested_due_at, how = 'reallocate',
      coalesce(m.created_by, pm)
    )
    returning id into new_task;

    update public.meeting_actions
      set status = 'allocated', task_id = new_task, assigned_to = owner, allocation = how,
          suggested_milestone_id = ms, reviewed_at = now()
      where id = a.id;

    perform public.log_activity(new_task, m.project_id, 'created_from_meeting',
      jsonb_build_object('meeting_id', m.id, 'meeting_title', m.title, 'allocation', how, 'reason', reason),
      coalesce(auth.uid(), m.created_by));
    done := done + 1;
  end loop;

  perform set_config('proddle.allocating', 'off', true);
  return done;
end;
$$;
revoke all on function public.allocate_meeting_actions(uuid) from public, anon;
grant execute on function public.allocate_meeting_actions(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Move existing projects onto the new roles
-- ---------------------------------------------------------------------------
do $$
declare
  p record;
  owner_id uuid;
  r_pm uuid; r_fe uuid; r_be uuid; r_ba uuid; r_viewer uuid;
begin
  for p in select id, org_id from public.projects loop
    -- Project Admin becomes Project Manager.
    update public.project_roles
      set name = 'Project Manager',
          description = 'Project owner and admin: invites people, adds roles, allocates and reassigns work.',
          permissions = array(select key from public.permissions order by sort)
      where project_id = p.id and is_admin
      returning id into r_pm;

    -- Add the new default roles that are missing.
    insert into public.project_roles (project_id, name, description, permissions, is_admin, is_viewer)
    select p.id, d.name, d.description, d.permissions, false, d.is_viewer
    from (values
      ('AI & Frontend Developer', 'Builds the user interface and AI features.', array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false),
      ('Backend Developer', 'Builds APIs, data and infrastructure.', array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false),
      ('QA/Tester', 'Tests features and reports defects.', array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false),
      ('Business Analyst', 'Gathers requirements and writes specifications.', array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false),
      ('Research & Development', 'Researches and prototypes new ideas.', array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false)
    ) as d(name, description, permissions, is_viewer)
    where not exists (select 1 from public.project_roles x where x.project_id = p.id and x.name = d.name);

    -- The old Viewer role becomes the locked owner-only Viewer.
    update public.project_roles
      set is_viewer = true, permissions = array['view','comment'],
          description = 'The Organisation Owner''s default access: read and comment.'
      where project_id = p.id and name = 'Viewer';
    if not found then
      insert into public.project_roles (project_id, name, description, permissions, is_admin, is_viewer)
      values (p.id, 'Viewer', 'The Organisation Owner''s default access: read and comment.', array['view','comment'], false, true);
    end if;

    select id into r_fe from public.project_roles where project_id = p.id and name = 'AI & Frontend Developer';
    select id into r_be from public.project_roles where project_id = p.id and name = 'Backend Developer';
    select id into r_ba from public.project_roles where project_id = p.id and name = 'Business Analyst';
    select id into r_viewer from public.project_roles where project_id = p.id and is_viewer;
    select user_id into owner_id from public.organization_members where org_id = p.org_id and role = 'owner';

    -- Old roles map onto the new ones: Lead -> Business Analyst, Contributor -> Backend Developer,
    -- Viewer (anyone but the owner) -> AI & Frontend Developer.
    update public.project_members set role_id = r_ba
      where project_id = p.id and role_id = (select id from public.project_roles where project_id = p.id and name = 'Lead');
    update public.project_members set role_id = r_be
      where project_id = p.id and role_id = (select id from public.project_roles where project_id = p.id and name = 'Contributor');
    update public.project_members set role_id = r_fe
      where project_id = p.id and role_id = r_viewer and user_id is distinct from owner_id;
    update public.invitations set role_id = r_ba
      where project_id = p.id and role_id = (select id from public.project_roles where project_id = p.id and name = 'Lead');
    update public.invitations set role_id = r_be
      where project_id = p.id and role_id = (select id from public.project_roles where project_id = p.id and name = 'Contributor');
    update public.invitations set role_id = r_fe where project_id = p.id and role_id = r_viewer;
    delete from public.project_roles where project_id = p.id and name in ('Lead', 'Contributor');

    -- The owner becomes a Viewer, unless they are the project's only Project Manager.
    if owner_id is not null then
      if not exists (select 1 from public.project_members where project_id = p.id and user_id = owner_id) then
        insert into public.project_members (project_id, user_id, role_id, added_by) values (p.id, owner_id, r_viewer, owner_id);
      elsif exists (select 1 from public.project_members where project_id = p.id and role_id = r_pm and user_id <> owner_id) then
        update public.project_members set role_id = r_viewer where project_id = p.id and user_id = owner_id;
      end if;
    end if;
  end loop;
end $$;

-- Meeting actions still waiting for the old review are allocated now.
do $$
declare
  mid uuid;
begin
  for mid in select distinct meeting_id from public.meeting_actions where status = 'pending' loop
    perform public.allocate_meeting_actions(mid);
  end loop;
end $$;

-- The Organisation Owner keeps track of Project Manager invitations on the organisation page.
create policy "invites: org owner reads" on public.invitations for select to authenticated
  using (public.is_org_owner(org_id));

-- ---------------------------------------------------------------------------
-- Demo data: six new people for Pulse Analytics (skipped if they already exist)
-- ---------------------------------------------------------------------------
do $$
declare
  u record;
begin
  for u in
    select * from (values
      ('77777777-7777-4777-8777-777777777777'::uuid, 'daniel@proddle.test', 'Daniel Okafor', 'Africa/Lagos'),
      ('88888888-8888-4888-8888-888888888888'::uuid, 'mei@proddle.test',    'Mei Lin',       'Asia/Singapore'),
      ('99999999-9999-4999-8999-999999999999'::uuid, 'tom@proddle.test',    'Tom Fischer',   'Europe/Berlin'),
      ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 'aisha@proddle.test',  'Aisha Khan',    'Asia/Karachi'),
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'omar@proddle.test',   'Omar Haddad',   'Asia/Dubai'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc'::uuid, 'sofia@proddle.test',  'Sofia Moreno',  'Europe/Madrid')
    ) as t(id, email, name, tz)
  loop
    continue when exists (select 1 from auth.users where id = u.id or lower(email) = u.email);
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

-- Atlas Launch: the old demo role "QA Reviewer" is replaced by QA/Tester.
update public.invitations i set role_id = q.id
from public.project_roles old_role, public.project_roles q
where i.role_id = old_role.id and old_role.name = 'QA Reviewer'
  and q.project_id = old_role.project_id and q.name = 'QA/Tester';
update public.project_members pm set role_id = q.id
from public.project_roles old_role, public.project_roles q
where pm.role_id = old_role.id and old_role.name = 'QA Reviewer'
  and q.project_id = old_role.project_id and q.name = 'QA/Tester';
delete from public.project_roles where name = 'QA Reviewer';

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

-- Record migration 003 for the Supabase CLI.
do $$
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    begin
      execute $q$insert into supabase_migrations.schema_migrations (version, name) values ('003', 'roles_and_auto_allocation') on conflict do nothing$q$;
    exception when others then
      raise notice 'Could not record the migration for the CLI: %', sqlerrm;
    end;
  end if;
end $$;
