-- Proddle: initial schema
-- Multi-tenant task management for distributed teams.
-- Organisation -> Projects -> Objectives -> Milestones -> Tasks.
-- All timestamps are timestamptz (stored as UTC).

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.task_status as enum ('backlog', 'todo', 'in_progress', 'blocked', 'in_review', 'done');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.org_role as enum ('owner', 'member');

-- The fixed list of permissions a project role can hold.
create table public.permissions (
  key text primary key,
  label text not null,
  sort int not null
);

insert into public.permissions (key, label, sort) values
  ('view', 'View the project', 1),
  ('comment', 'Comment and @mention', 2),
  ('create_tasks', 'Create tasks', 3),
  ('edit_own_tasks', 'Edit tasks they own or created', 4),
  ('edit_any_task', 'Edit and delete any task', 5),
  ('assign_tasks', 'Assign and reassign owners', 6),
  ('manage_dependencies', 'Add and remove blockers', 7),
  ('manage_objectives', 'Manage objectives and milestones', 8),
  ('manage_members', 'Invite and manage members', 9),
  ('manage_roles', 'Create and edit roles', 10);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text,
  timezone text,               -- IANA zone, e.g. Europe/London. Null until onboarding.
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One person belongs to at most one organisation (user_id is unique).
create table public.organization_members (
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  role public.org_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  description text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.projects (org_id);

create table public.project_roles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  description text,
  permissions text[] not null default '{view}',
  is_admin boolean not null default false,   -- the locked Project Admin role
  created_at timestamptz not null default now(),
  unique (project_id, name)
);
create index on public.project_roles (project_id);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_id uuid not null references public.project_roles (id),
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index on public.project_members (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  role_id uuid not null references public.project_roles (id) on delete cascade,
  email text not null,
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  accepted_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz
);
create index on public.invitations (project_id);
create index on public.invitations (lower(email));

create table public.objectives (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  description text,
  owner_id uuid references public.profiles (id) on delete set null,
  due_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.objectives (project_id);

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  objective_id uuid not null references public.objectives (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  description text,
  owner_id uuid references public.profiles (id) on delete set null,
  due_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.milestones (objective_id);
create index on public.milestones (project_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  milestone_id uuid not null references public.milestones (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 300),
  description text,
  status public.task_status not null default 'backlog',
  priority public.task_priority not null default 'medium',
  owner_id uuid references public.profiles (id) on delete set null,
  due_at timestamptz,
  blocked_reason text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Feature 1: no unowned task in an active status.
  constraint tasks_active_needs_owner check (
    status in ('backlog', 'done') or owner_id is not null
  ),
  -- Feature 3: Blocked needs a reason.
  constraint tasks_blocked_needs_reason check (
    status <> 'blocked' or (blocked_reason is not null and length(trim(blocked_reason)) > 0)
  )
);
create index on public.tasks (project_id, status);
create index on public.tasks (owner_id);
create index on public.tasks (milestone_id);
create index on public.tasks (due_at);

create table public.task_dependencies (
  task_id uuid not null references public.tasks (id) on delete cascade,
  blocked_by_task_id uuid not null references public.tasks (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (task_id, blocked_by_task_id),
  check (task_id <> blocked_by_task_id)
);
create index on public.task_dependencies (blocked_by_task_id);
create index on public.task_dependencies (project_id);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  parent_id uuid references public.task_comments (id) on delete cascade,
  author_id uuid references public.profiles (id) on delete set null,
  body text not null check (length(trim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);
create index on public.task_comments (task_id, created_at);

create table public.comment_mentions (
  comment_id uuid not null references public.task_comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  primary key (comment_id, user_id)
);

create table public.task_activity (
  id bigint generated always as identity primary key,
  task_id uuid not null references public.tasks (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null,  -- created, status_changed, owner_changed, priority_changed, due_changed, title_changed, milestone_changed, dependency_added, dependency_removed, commented
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index on public.task_activity (task_id, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  task_id uuid references public.tasks (id) on delete cascade,
  comment_id uuid references public.task_comments (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  kind text not null,  -- mention, assigned
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (emailed_at) where emailed_at is null;

-- ---------------------------------------------------------------------------
-- Helper functions (security definer so RLS policies can call them without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.my_org_id()
returns uuid language sql stable security definer set search_path = public as $$
  select org_id from public.organization_members where user_id = auth.uid()
$$;

create or replace function public.is_org_owner(p_org uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members
    where org_id = p_org and user_id = auth.uid() and role = 'owner'
  )
$$;

create or replace function public.project_org(p_project uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select org_id from public.projects where id = p_project
$$;

-- Org owners hold every permission on their organisation's projects.
create or replace function public.has_project_permission(p_project uuid, p_perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select
    public.is_org_owner(public.project_org(p_project))
    or exists (
      select 1
      from public.project_members m
      join public.project_roles r on r.id = m.role_id
      where m.project_id = p_project
        and m.user_id = auth.uid()
        and (r.is_admin or p_perm = any (r.permissions))
    )
$$;

create or replace function public.can_view_project(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_org_owner(public.project_org(p_project))
      or exists (select 1 from public.project_members where project_id = p_project and user_id = auth.uid())
$$;

create or replace function public.shares_org_with(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members a
    join public.organization_members b on a.org_id = b.org_id
    where a.user_id = auth.uid() and b.user_id = p_user
  )
$$;

-- ---------------------------------------------------------------------------
-- Profile creation on sign-up
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger objectives_touch before update on public.objectives for each row execute function public.touch_updated_at();
create trigger milestones_touch before update on public.milestones for each row execute function public.touch_updated_at();

-- Profile timezone must be a real IANA zone.
create or replace function public.validate_profile()
returns trigger language plpgsql as $$
begin
  if new.timezone is not null and not exists (select 1 from pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;
create trigger profiles_validate before insert or update on public.profiles for each row execute function public.validate_profile();

-- ---------------------------------------------------------------------------
-- Task rules: audit fields, owner permission, Done guard, activity log
-- ---------------------------------------------------------------------------
create or replace function public.tasks_before_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  open_blockers int;
  ms_project uuid;
begin
  select project_id into ms_project from public.milestones where id = new.milestone_id;
  if ms_project is distinct from new.project_id then
    raise exception 'Milestone belongs to a different project' using errcode = '23514';
  end if;

  if new.owner_id is not null
     and not exists (select 1 from public.project_members where project_id = new.project_id and user_id = new.owner_id)
     and not exists (select 1 from public.organization_members om
                     where om.user_id = new.owner_id and om.role = 'owner' and om.org_id = public.project_org(new.project_id)) then
    raise exception 'Owner must be a member of this project' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_by := coalesce(auth.uid(), new.created_by);
    if auth.uid() is not null
       and new.owner_id is not null and new.owner_id <> auth.uid()
       and not public.has_project_permission(new.project_id, 'assign_tasks') then
      raise exception 'You do not have permission to assign tasks to others' using errcode = '42501';
    end if;
  else
    new.updated_at := now();
    new.updated_by := coalesce(auth.uid(), new.updated_by);
    new.created_by := old.created_by;
    new.project_id := old.project_id;
    -- Reassigning needs assign_tasks, except claiming an unowned task for yourself.
    if auth.uid() is not null
       and new.owner_id is distinct from old.owner_id
       and not public.has_project_permission(new.project_id, 'assign_tasks')
       and not (old.owner_id is null and new.owner_id = auth.uid()) then
      raise exception 'You do not have permission to reassign this task' using errcode = '42501';
    end if;
  end if;

  if new.status <> 'blocked' then
    new.blocked_reason := null;
  end if;

  -- Feature 3: cannot be Done while upstream blockers are incomplete.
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

create trigger tasks_before_write
  before insert or update on public.tasks
  for each row execute function public.tasks_before_write();

create or replace function public.log_activity(p_task uuid, p_project uuid, p_kind text, p_data jsonb, p_actor uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.task_activity (task_id, project_id, actor_id, kind, data)
  values (p_task, p_project, p_actor, p_kind, coalesce(p_data, '{}'::jsonb));
$$;

create or replace function public.tasks_after_write()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor uuid := coalesce(auth.uid(), new.updated_by, new.created_by);
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.id, new.project_id, 'created',
      jsonb_build_object('title', new.title, 'status', new.status, 'owner_id', new.owner_id), actor);
    if new.owner_id is not null and new.owner_id is distinct from actor then
      insert into public.notifications (user_id, project_id, task_id, actor_id, kind, data)
      values (new.owner_id, new.project_id, new.id, actor, 'assigned', jsonb_build_object('title', new.title));
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    perform public.log_activity(new.id, new.project_id, 'status_changed',
      jsonb_build_object('from', old.status, 'to', new.status, 'reason', new.blocked_reason), actor);
  end if;
  if new.owner_id is distinct from old.owner_id then
    perform public.log_activity(new.id, new.project_id, 'owner_changed',
      jsonb_build_object('from', old.owner_id, 'to', new.owner_id), actor);
    if new.owner_id is not null and new.owner_id is distinct from actor then
      insert into public.notifications (user_id, project_id, task_id, actor_id, kind, data)
      values (new.owner_id, new.project_id, new.id, actor, 'assigned', jsonb_build_object('title', new.title));
    end if;
  end if;
  if new.priority is distinct from old.priority then
    perform public.log_activity(new.id, new.project_id, 'priority_changed',
      jsonb_build_object('from', old.priority, 'to', new.priority), actor);
  end if;
  if new.due_at is distinct from old.due_at then
    perform public.log_activity(new.id, new.project_id, 'due_changed',
      jsonb_build_object('from', old.due_at, 'to', new.due_at), actor);
  end if;
  if new.title is distinct from old.title then
    perform public.log_activity(new.id, new.project_id, 'title_changed',
      jsonb_build_object('from', old.title, 'to', new.title), actor);
  end if;
  if new.milestone_id is distinct from old.milestone_id then
    perform public.log_activity(new.id, new.project_id, 'milestone_changed',
      jsonb_build_object('from', old.milestone_id, 'to', new.milestone_id), actor);
  end if;
  return new;
end;
$$;

create trigger tasks_after_write
  after insert or update on public.tasks
  for each row execute function public.tasks_after_write();

-- Dependencies: same project, no cycles, activity log.
create or replace function public.deps_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  a_project uuid;
  b_project uuid;
  creates_cycle boolean;
begin
  select project_id into a_project from public.tasks where id = new.task_id;
  select project_id into b_project from public.tasks where id = new.blocked_by_task_id;
  if a_project is distinct from b_project then
    raise exception 'Both tasks must be in the same project' using errcode = '23514';
  end if;
  new.project_id := a_project;
  new.created_by := coalesce(new.created_by, auth.uid());

  -- Would blocked_by_task_id (transitively) depend on task_id? Then this is a cycle.
  with recursive upstream(id) as (
    select blocked_by_task_id from public.task_dependencies where task_id = new.blocked_by_task_id
    union
    select d.blocked_by_task_id from public.task_dependencies d join upstream u on d.task_id = u.id
  )
  select exists (select 1 from upstream where id = new.task_id) into creates_cycle;
  if creates_cycle then
    raise exception 'That dependency would create a cycle' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger deps_before_insert
  before insert on public.task_dependencies
  for each row execute function public.deps_before_insert();

create or replace function public.deps_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  r record;
  t text;
begin
  if tg_op = 'INSERT' then r := new; else r := old; end if;
  select title into t from public.tasks where id = r.blocked_by_task_id;
  perform public.log_activity(r.task_id, r.project_id,
    case when tg_op = 'INSERT' then 'dependency_added' else 'dependency_removed' end,
    jsonb_build_object('blocked_by_task_id', r.blocked_by_task_id, 'title', t),
    coalesce(auth.uid(), r.created_by));
  return null;
end;
$$;

create trigger deps_after_change
  after insert or delete on public.task_dependencies
  for each row execute function public.deps_after_change();

-- ---------------------------------------------------------------------------
-- Progress views (security_invoker so RLS of the caller applies)
-- ---------------------------------------------------------------------------
create view public.milestone_progress with (security_invoker = true) as
select
  m.id as milestone_id,
  m.objective_id,
  m.project_id,
  count(t.id)::int as total_tasks,
  count(t.id) filter (where t.status = 'done')::int as done_tasks,
  case when count(t.id) = 0 then 0
       else round(100.0 * count(t.id) filter (where t.status = 'done') / count(t.id))::int end as percent
from public.milestones m
left join public.tasks t on t.milestone_id = m.id
group by m.id;

create view public.objective_progress with (security_invoker = true) as
select
  o.id as objective_id,
  o.project_id,
  count(t.id)::int as total_tasks,
  count(t.id) filter (where t.status = 'done')::int as done_tasks,
  case when count(t.id) = 0 then 0
       else round(100.0 * count(t.id) filter (where t.status = 'done') / count(t.id))::int end as percent
from public.objectives o
left join public.milestones m on m.objective_id = o.id
left join public.tasks t on t.milestone_id = m.id
group by o.id;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Sign-up flow: the first user creates the organisation and becomes its owner.
create or replace function public.create_organization(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from public.organization_members where user_id = auth.uid()) then
    raise exception 'You already belong to an organisation' using errcode = '23505';
  end if;
  insert into public.organizations (name, created_by) values (trim(p_name), auth.uid()) returning id into new_id;
  insert into public.organization_members (org_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end;
$$;

-- Creates a project plus its four default roles. Org owners only.
create or replace function public.create_project(p_org uuid, p_name text, p_description text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  new_id uuid;
begin
  if not public.is_org_owner(p_org) then
    raise exception 'Only the organisation owner can create projects' using errcode = '42501';
  end if;
  insert into public.projects (org_id, name, description, created_by)
  values (p_org, trim(p_name), p_description, auth.uid()) returning id into new_id;

  insert into public.project_roles (project_id, name, description, permissions, is_admin) values
    (new_id, 'Project Admin', 'Runs the project: members, invites and roles.',
      array(select key from public.permissions order by sort), true),
    (new_id, 'Lead', 'Contributor, plus edit any task, reassign owners, manage objectives and milestones.',
      array['view','comment','create_tasks','edit_own_tasks','edit_any_task','assign_tasks','manage_dependencies','manage_objectives'], false),
    (new_id, 'Contributor', 'Create tasks, edit tasks they own, comment, set dependencies.',
      array['view','comment','create_tasks','edit_own_tasks','manage_dependencies'], false),
    (new_id, 'Viewer', 'Read and comment only.',
      array['view','comment'], false);
  return new_id;
end;
$$;

-- Invite someone to a project with a role. Granting Project Admin needs the org owner
-- or an existing Project Admin; any other role needs manage_members.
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
  if clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  if role_row.is_admin then
    if not (public.is_org_owner(org) or public.has_project_permission(p_project, 'manage_roles')) then
      raise exception 'Only the organisation owner or a Project Admin can invite Project Admins' using errcode = '42501';
    end if;
  elsif not public.has_project_permission(p_project, 'manage_members') then
    raise exception 'You do not have permission to invite members' using errcode = '42501';
  end if;

  -- One organisation per person.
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

  -- Replace any open invite for the same email and project.
  update public.invitations set revoked_at = now()
  where project_id = p_project and lower(email) = clean_email and accepted_at is null and revoked_at is null;

  return query
  insert into public.invitations (org_id, project_id, role_id, email, invited_by)
  values (org, p_project, p_role, clean_email, auth.uid())
  returning public.invitations.id, public.invitations.token, public.invitations.expires_at;
end;
$$;

-- Public preview of an invitation (for the accept page), by token only.
create or replace function public.get_invitation(p_token uuid)
returns table (
  email text, org_name text, project_name text, role_name text,
  invited_by_name text, expires_at timestamptz, status text
)
language sql stable security definer set search_path = public as $$
  select i.email, o.name, p.name, r.name, coalesce(ib.display_name, ib.email), i.expires_at,
    case
      when i.revoked_at is not null then 'revoked'
      when i.accepted_at is not null then 'accepted'
      when i.expires_at < now() then 'expired'
      else 'pending'
    end
  from public.invitations i
  join public.organizations o on o.id = i.org_id
  join public.projects p on p.id = i.project_id
  join public.project_roles r on r.id = i.role_id
  left join public.profiles ib on ib.id = i.invited_by
  where i.token = p_token
$$;

create or replace function public.accept_invitation(p_token uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  inv public.invitations;
  my_email text;
  my_org uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to accept this invitation' using errcode = '42501';
  end if;
  select * into inv from public.invitations where token = p_token for update;
  if inv.id is null then raise exception 'Invitation not found' using errcode = '22023'; end if;
  if inv.revoked_at is not null then raise exception 'This invitation was revoked' using errcode = '22023'; end if;
  if inv.accepted_at is not null then raise exception 'This invitation was already used' using errcode = '22023'; end if;
  if inv.expires_at < now() then raise exception 'This invitation has expired' using errcode = '22023'; end if;

  select email into my_email from public.profiles where id = auth.uid();
  if lower(my_email) <> lower(inv.email) then
    raise exception 'This invitation was sent to %. Sign in with that email to accept it.', inv.email using errcode = '42501';
  end if;

  select org_id into my_org from public.organization_members where user_id = auth.uid();
  if my_org is not null and my_org <> inv.org_id then
    raise exception 'You already belong to another organisation' using errcode = '23505';
  end if;
  if my_org is null then
    insert into public.organization_members (org_id, user_id, role) values (inv.org_id, auth.uid(), 'member');
  end if;

  insert into public.project_members (project_id, user_id, role_id, added_by)
  values (inv.project_id, auth.uid(), inv.role_id, inv.invited_by)
  on conflict (project_id, user_id) do update set role_id = excluded.role_id;

  update public.invitations set accepted_at = now(), accepted_by = auth.uid() where id = inv.id;
  return inv.project_id;
end;
$$;

-- Add a comment with structured @mentions. Mentions are limited to project members
-- and each one creates an in-app notification.
create or replace function public.add_comment(p_task uuid, p_body text, p_parent uuid default null, p_mentions uuid[] default '{}')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  t public.tasks;
  new_id uuid;
  m uuid;
begin
  select * into t from public.tasks where id = p_task;
  if t.id is null then raise exception 'Task not found' using errcode = '22023'; end if;
  if not public.has_project_permission(t.project_id, 'comment') then
    raise exception 'You do not have permission to comment' using errcode = '42501';
  end if;
  if p_parent is not null and not exists (select 1 from public.task_comments where id = p_parent and task_id = p_task) then
    raise exception 'Reply target not found' using errcode = '22023';
  end if;

  insert into public.task_comments (task_id, project_id, parent_id, author_id, body)
  values (p_task, t.project_id, p_parent, auth.uid(), trim(p_body)) returning id into new_id;

  perform public.log_activity(p_task, t.project_id, 'commented', jsonb_build_object('comment_id', new_id), auth.uid());

  foreach m in array coalesce(p_mentions, '{}') loop
    if exists (select 1 from public.project_members where project_id = t.project_id and user_id = m)
       or exists (select 1 from public.organization_members om
                  where om.user_id = m and om.role = 'owner' and om.org_id = public.project_org(t.project_id)) then
      insert into public.comment_mentions (comment_id, user_id, project_id) values (new_id, m, t.project_id)
      on conflict do nothing;
      if m <> auth.uid() then
        insert into public.notifications (user_id, project_id, task_id, comment_id, actor_id, kind, data)
        values (m, t.project_id, p_task, new_id, auth.uid(), 'mention',
          jsonb_build_object('title', t.title, 'excerpt', left(trim(p_body), 200)));
      end if;
    end if;
  end loop;
  return new_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------------
alter table public.permissions enable row level security;
alter table public.profiles enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.projects enable row level security;
alter table public.project_roles enable row level security;
alter table public.project_members enable row level security;
alter table public.invitations enable row level security;
alter table public.objectives enable row level security;
alter table public.milestones enable row level security;
alter table public.tasks enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.task_comments enable row level security;
alter table public.comment_mentions enable row level security;
alter table public.task_activity enable row level security;
alter table public.notifications enable row level security;

create policy "permissions readable" on public.permissions for select to authenticated using (true);

create policy "profiles: self or same org" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_org_with(id));
create policy "profiles: update self" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "orgs: members read" on public.organizations for select to authenticated
  using (id = public.my_org_id());
create policy "orgs: owner updates" on public.organizations for update to authenticated
  using (public.is_org_owner(id)) with check (public.is_org_owner(id));

create policy "org members: same org reads" on public.organization_members for select to authenticated
  using (org_id = public.my_org_id());

create policy "projects: visible" on public.projects for select to authenticated
  using (public.can_view_project(id));
create policy "projects: owner or admin updates" on public.projects for update to authenticated
  using (public.has_project_permission(id, 'manage_roles')) with check (public.has_project_permission(id, 'manage_roles'));
create policy "projects: owner deletes" on public.projects for delete to authenticated
  using (public.is_org_owner(org_id));

create policy "roles: visible" on public.project_roles for select to authenticated
  using (public.can_view_project(project_id));
create policy "roles: create" on public.project_roles for insert to authenticated
  with check (public.has_project_permission(project_id, 'manage_roles') and not is_admin);
create policy "roles: update custom" on public.project_roles for update to authenticated
  using (public.has_project_permission(project_id, 'manage_roles') and not is_admin)
  with check (public.has_project_permission(project_id, 'manage_roles') and not is_admin);
create policy "roles: delete custom" on public.project_roles for delete to authenticated
  using (public.has_project_permission(project_id, 'manage_roles') and not is_admin);

create policy "members: visible" on public.project_members for select to authenticated
  using (public.can_view_project(project_id));
create policy "members: manage" on public.project_members for update to authenticated
  using (public.has_project_permission(project_id, 'manage_members'))
  with check (public.has_project_permission(project_id, 'manage_members'));
create policy "members: remove" on public.project_members for delete to authenticated
  using (public.has_project_permission(project_id, 'manage_members') or user_id = auth.uid());

create policy "invites: managers read" on public.invitations for select to authenticated
  using (public.has_project_permission(project_id, 'manage_members') or invited_by = auth.uid());
create policy "invites: managers revoke" on public.invitations for update to authenticated
  using (public.has_project_permission(project_id, 'manage_members'))
  with check (public.has_project_permission(project_id, 'manage_members'));

create policy "objectives: visible" on public.objectives for select to authenticated
  using (public.can_view_project(project_id));
create policy "objectives: insert" on public.objectives for insert to authenticated
  with check (public.has_project_permission(project_id, 'manage_objectives'));
create policy "objectives: update" on public.objectives for update to authenticated
  using (public.has_project_permission(project_id, 'manage_objectives'))
  with check (public.has_project_permission(project_id, 'manage_objectives'));
create policy "objectives: delete" on public.objectives for delete to authenticated
  using (public.has_project_permission(project_id, 'manage_objectives'));

create policy "milestones: visible" on public.milestones for select to authenticated
  using (public.can_view_project(project_id));
create policy "milestones: insert" on public.milestones for insert to authenticated
  with check (public.has_project_permission(project_id, 'manage_objectives')
    and exists (select 1 from public.objectives o where o.id = objective_id and o.project_id = milestones.project_id));
create policy "milestones: update" on public.milestones for update to authenticated
  using (public.has_project_permission(project_id, 'manage_objectives'))
  with check (public.has_project_permission(project_id, 'manage_objectives'));
create policy "milestones: delete" on public.milestones for delete to authenticated
  using (public.has_project_permission(project_id, 'manage_objectives'));

create policy "tasks: visible" on public.tasks for select to authenticated
  using (public.can_view_project(project_id));
create policy "tasks: create" on public.tasks for insert to authenticated
  with check (public.has_project_permission(project_id, 'create_tasks'));
create policy "tasks: edit" on public.tasks for update to authenticated
  using (
    public.has_project_permission(project_id, 'edit_any_task')
    or (public.has_project_permission(project_id, 'edit_own_tasks') and (owner_id = auth.uid() or created_by = auth.uid()))
    or (public.has_project_permission(project_id, 'create_tasks') and owner_id is null)
  )
  with check (public.can_view_project(project_id));
create policy "tasks: delete" on public.tasks for delete to authenticated
  using (public.has_project_permission(project_id, 'edit_any_task'));

create policy "deps: visible" on public.task_dependencies for select to authenticated
  using (public.can_view_project(project_id));
create policy "deps: add" on public.task_dependencies for insert to authenticated
  with check (public.has_project_permission(
    (select t.project_id from public.tasks t where t.id = task_id), 'manage_dependencies'));
create policy "deps: remove" on public.task_dependencies for delete to authenticated
  using (public.has_project_permission(project_id, 'manage_dependencies'));

create policy "comments: visible" on public.task_comments for select to authenticated
  using (public.can_view_project(project_id));
create policy "comments: edit own" on public.task_comments for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "comments: delete own" on public.task_comments for delete to authenticated
  using (author_id = auth.uid() or public.has_project_permission(project_id, 'edit_any_task'));

create policy "mentions: visible" on public.comment_mentions for select to authenticated
  using (public.can_view_project(project_id));

create policy "activity: visible" on public.task_activity for select to authenticated
  using (public.can_view_project(project_id));

create policy "notifications: own" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "notifications: mark read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Functions that bypass RLS must not be callable anonymously.
revoke execute on function public.create_organization(text) from anon, public;
revoke execute on function public.create_project(uuid, text, text) from anon, public;
revoke execute on function public.create_invitation(uuid, text, uuid) from anon, public;
revoke execute on function public.accept_invitation(uuid) from anon, public;
revoke execute on function public.add_comment(uuid, text, uuid, uuid[]) from anon, public;
grant execute on function public.create_organization(text) to authenticated;
grant execute on function public.create_project(uuid, text, text) to authenticated;
grant execute on function public.create_invitation(uuid, text, uuid) to authenticated;
grant execute on function public.accept_invitation(uuid) to authenticated;
grant execute on function public.add_comment(uuid, text, uuid, uuid[]) to authenticated;
grant execute on function public.get_invitation(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: live cross-timezone updates
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.tasks, public.task_dependencies, public.task_comments, public.task_activity, public.notifications;
