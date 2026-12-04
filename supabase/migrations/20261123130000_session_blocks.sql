-- Blocs de séance (classic / emom / amrap / fortime / intervals) + logs

create table if not exists public.session_blocks (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  sort_order integer not null default 0,
  block_type text not null default 'classic'
    check (block_type in ('classic', 'emom', 'amrap', 'fortime', 'intervals')),
  duration_seconds integer,
  emom_every_seconds integer default 60,
  emom_mode text check (emom_mode is null or emom_mode in ('same', 'alternate')),
  reps_scheme text,
  time_cap_seconds integer,
  interval_reps integer,
  interval_rest_seconds integer,
  interval_rest_type text
    check (interval_rest_type is null or interval_rest_type in ('active', 'passive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists session_blocks_session_id_idx
  on public.session_blocks (session_id);

create trigger session_blocks_set_updated_at
  before update on public.session_blocks
  for each row execute function public.set_updated_at();

alter table public.session_exercises
  add column if not exists block_id uuid references public.session_blocks (id) on delete set null;

create index if not exists session_exercises_block_id_idx
  on public.session_exercises (block_id);

-- Backfill : un bloc classic par exo (ou par groupe superset)
do $$
declare
  rec record;
  new_block_id uuid;
  group_map jsonb := '{}'::jsonb;
  map_key text;
begin
  for rec in
    select se.id as exercise_id,
           se.session_id,
           se.sort_order,
           se.superset_group_id
    from public.session_exercises se
    where se.block_id is null
    order by se.session_id, se.sort_order
  loop
    if rec.superset_group_id is not null then
      map_key := rec.session_id::text || ':' || rec.superset_group_id::text;
      if group_map ? map_key then
        new_block_id := (group_map ->> map_key)::uuid;
      else
        insert into public.session_blocks (session_id, sort_order, block_type)
        values (rec.session_id, rec.sort_order, 'classic')
        returning id into new_block_id;
        group_map := group_map || jsonb_build_object(map_key, new_block_id);
      end if;
    else
      insert into public.session_blocks (session_id, sort_order, block_type)
      values (rec.session_id, rec.sort_order, 'classic')
      returning id into new_block_id;
    end if;

    update public.session_exercises
    set block_id = new_block_id
    where id = rec.exercise_id;
  end loop;
end $$;

create table if not exists public.session_block_logs (
  id uuid primary key default gen_random_uuid(),
  session_block_id uuid not null references public.session_blocks (id) on delete cascade,
  athlete_id uuid not null references public.athletes (id) on delete cascade,
  emom_success_count integer,
  emom_failed_minutes integer[] default '{}',
  amrap_rounds integer,
  amrap_extra_reps integer,
  fortime_seconds integer,
  fortime_reps_done integer,
  interval_splits jsonb default '[]'::jsonb,
  rpe smallint,
  comment text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_block_id, athlete_id)
);

create index if not exists session_block_logs_athlete_id_idx
  on public.session_block_logs (athlete_id);

create trigger session_block_logs_set_updated_at
  before update on public.session_block_logs
  for each row execute function public.set_updated_at();

alter table public.session_blocks enable row level security;
alter table public.session_block_logs enable row level security;

create policy session_blocks_all_coach
  on public.session_blocks for all
  using (public.is_my_athlete(public.session_athlete_id(session_id)))
  with check (public.is_my_athlete(public.session_athlete_id(session_id)));

create policy session_blocks_select_athlete
  on public.session_blocks for select
  using (public.session_athlete_id(session_id) = public.my_athlete_id());

create policy session_block_logs_select_coach
  on public.session_block_logs for select
  using (public.is_my_athlete(athlete_id));

create policy session_block_logs_select_self
  on public.session_block_logs for select
  using (athlete_id = public.my_athlete_id());

create policy session_block_logs_write_self
  on public.session_block_logs for insert
  with check (athlete_id = public.my_athlete_id());

create policy session_block_logs_update_self
  on public.session_block_logs for update
  using (athlete_id = public.my_athlete_id())
  with check (athlete_id = public.my_athlete_id());

grant select, insert, update, delete on table public.session_blocks to authenticated;
grant select on table public.session_blocks to anon;
grant select, insert, update, delete on table public.session_block_logs to authenticated;
grant select on table public.session_block_logs to anon;
