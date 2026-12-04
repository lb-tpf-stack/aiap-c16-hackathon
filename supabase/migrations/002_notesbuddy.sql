-- NotesBuddy: meeting transcripts -> AI summary, decisions and suggested actions.
-- Suggested actions wait for review by someone with the `review_actions` permission
-- (Project Admins have it; they can grant it to other roles); approving one creates a Backlog task on a milestone.

insert into public.permissions (key, label, sort) values
  ('review_actions', 'Review meeting actions', 11);

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.meetings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  held_at timestamptz not null default now(),
  source text not null check (source in ('paste', 'txt', 'vtt')),
  transcript text not null check (length(transcript) between 20 and 2000000),
  status text not null default 'processing' check (status in ('processing', 'ready', 'failed')),
  summary text,
  decisions jsonb not null default '[]'::jsonb,
  error text,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index on public.meetings (project_id, created_at desc);

create table public.meeting_actions (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  position int not null default 0,
  title text not null check (length(trim(title)) between 1 and 300),
  details text,
  suggested_owner_name text,
  suggested_owner_id uuid references public.profiles (id) on delete set null,
  suggested_due_at timestamptz,
  suggested_milestone_id uuid references public.milestones (id) on delete set null,
  priority public.task_priority not null default 'medium',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  task_id uuid references public.tasks (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.meeting_actions (project_id, status);
create index on public.meeting_actions (meeting_id, position);

-- The action must belong to the same project as its meeting, and suggestions must stay in-project.
create or replace function public.meeting_actions_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select project_id from public.meetings where id = new.meeting_id) is distinct from new.project_id then
    raise exception 'Action belongs to a different project' using errcode = '23514';
  end if;
  if new.suggested_milestone_id is not null
     and (select project_id from public.milestones where id = new.suggested_milestone_id) is distinct from new.project_id then
    new.suggested_milestone_id := null;
  end if;
  if new.suggested_owner_id is not null
     and not exists (select 1 from public.project_members where project_id = new.project_id and user_id = new.suggested_owner_id) then
    new.suggested_owner_id := null;
  end if;
  new.status := 'pending';
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.task_id := null;
  return new;
end;
$$;
create trigger meeting_actions_before_insert
  before insert on public.meeting_actions
  for each row execute function public.meeting_actions_before_insert();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.meetings enable row level security;
alter table public.meeting_actions enable row level security;

create policy "meetings: visible" on public.meetings for select to authenticated
  using (public.can_view_project(project_id));
create policy "meetings: create" on public.meetings for insert to authenticated
  with check (public.has_project_permission(project_id, 'create_tasks') and created_by = auth.uid());
-- The uploader records the AI result on their own meeting; reviewers may also update it.
create policy "meetings: update" on public.meetings for update to authenticated
  using (created_by = auth.uid() or public.has_project_permission(project_id, 'review_actions'))
  with check (created_by = auth.uid() or public.has_project_permission(project_id, 'review_actions'));
create policy "meetings: delete" on public.meetings for delete to authenticated
  using (created_by = auth.uid() or public.has_project_permission(project_id, 'review_actions'));

create policy "meeting actions: visible" on public.meeting_actions for select to authenticated
  using (public.can_view_project(project_id));
-- Suggestions are written by the uploader while the meeting is still processing.
create policy "meeting actions: create" on public.meeting_actions for insert to authenticated
  with check (exists (
    select 1 from public.meetings m
    where m.id = meeting_id and m.created_by = auth.uid() and m.status = 'processing'
  ));
create policy "meeting actions: clear failed run" on public.meeting_actions for delete to authenticated
  using (status = 'pending' and exists (
    select 1 from public.meetings m
    where m.id = meeting_id and m.created_by = auth.uid() and m.status in ('processing', 'failed')
  ));
-- Edits and decisions go through review_meeting_action(); no direct updates.

-- ---------------------------------------------------------------------------
-- Review RPC: approve (creates a Backlog task) or reject.
-- ---------------------------------------------------------------------------
create or replace function public.review_meeting_action(
  p_action uuid,
  p_approve boolean,
  p_title text default null,
  p_milestone uuid default null,
  p_priority public.task_priority default null,
  p_due_at timestamptz default null
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  a public.meeting_actions;
  m public.meetings;
  new_task uuid;
  note text;
begin
  select * into a from public.meeting_actions where id = p_action for update;
  if not found then
    raise exception 'Action not found' using errcode = 'P0002';
  end if;
  if not public.has_project_permission(a.project_id, 'review_actions') then
    raise exception 'Only a Project Admin can approve or reject meeting actions'
      using errcode = '42501';
  end if;
  if a.status <> 'pending' then
    raise exception 'This action has already been reviewed' using errcode = '23514';
  end if;
  select * into m from public.meetings where id = a.meeting_id;

  if not p_approve then
    update public.meeting_actions
      set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now()
      where id = p_action;
    return null;
  end if;

  if coalesce(p_milestone, a.suggested_milestone_id) is null then
    raise exception 'Choose a milestone before approving' using errcode = '23514';
  end if;

  note := concat_ws(E'\n\n',
    nullif(trim(coalesce(a.details, '')), ''),
    'From meeting "' || m.title || '" (NotesBuddy).',
    case when a.suggested_owner_name is not null then 'Suggested owner: ' || a.suggested_owner_name || '.' end
  );

  -- Approved actions land in Backlog with no owner, so members can assign or take them.
  insert into public.tasks (project_id, milestone_id, title, description, status, priority, owner_id, due_at, created_by)
  values (
    a.project_id,
    coalesce(p_milestone, a.suggested_milestone_id),
    coalesce(nullif(trim(p_title), ''), a.title),
    note,
    'backlog',
    coalesce(p_priority, a.priority),
    null,
    coalesce(p_due_at, a.suggested_due_at),
    auth.uid()
  )
  returning id into new_task;

  update public.meeting_actions
    set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), task_id = new_task,
        title = coalesce(nullif(trim(p_title), ''), title),
        suggested_milestone_id = coalesce(p_milestone, suggested_milestone_id),
        priority = coalesce(p_priority, priority),
        suggested_due_at = coalesce(p_due_at, suggested_due_at)
    where id = p_action;

  perform public.log_activity(new_task, a.project_id, 'created_from_meeting',
    jsonb_build_object('meeting_id', m.id, 'meeting_title', m.title), auth.uid());
  return new_task;
end;
$$;
revoke all on function public.review_meeting_action(uuid, boolean, text, uuid, public.task_priority, timestamptz) from public, anon;
grant execute on function public.review_meeting_action(uuid, boolean, text, uuid, public.task_priority, timestamptz) to authenticated;

-- Tell reviewers when a meeting has actions waiting for them.
create or replace function public.notify_reviewers(p_meeting uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  m public.meetings;
  pending int;
  sent int := 0;
begin
  select * into m from public.meetings where id = p_meeting;
  if not found or m.created_by is distinct from auth.uid() then
    raise exception 'Meeting not found' using errcode = 'P0002';
  end if;
  select count(*) into pending from public.meeting_actions where meeting_id = p_meeting and status = 'pending';
  if pending = 0 then
    return 0;
  end if;
  insert into public.notifications (user_id, project_id, actor_id, kind, data)
  select r.user_id, m.project_id, auth.uid(), 'actions_to_review',
         jsonb_build_object('title', m.title, 'meeting_id', m.id, 'count', pending,
                            'excerpt', pending || ' suggested action(s) from "' || m.title || '" need your review')
  from (
    select pm.user_id from public.project_members pm
    join public.project_roles pr on pr.id = pm.role_id
    where pm.project_id = m.project_id and (pr.is_admin or 'review_actions' = any (pr.permissions))
  ) r
  where r.user_id <> auth.uid();
  get diagnostics sent = row_count;
  return sent;
end;
$$;
revoke all on function public.notify_reviewers(uuid) from public, anon;
grant execute on function public.notify_reviewers(uuid) to authenticated;

alter publication supabase_realtime add table public.meetings, public.meeting_actions;
