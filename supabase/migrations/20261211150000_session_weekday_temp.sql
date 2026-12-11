-- Autorise des weekdays temporaires (101–107) pour le sync brouillon :
-- parking des séances existantes avant réaffectation, afin d’éviter
-- le conflit unique (program_week_id, weekday) lors des échanges de jours.

do $$
declare
  constraint_name text;
begin
  select con.conname
  into constraint_name
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace nsp on nsp.oid = rel.relnamespace
  where nsp.nspname = 'public'
    and rel.relname = 'sessions'
    and con.contype = 'c'
    and pg_get_constraintdef(con.oid) ilike '%weekday%';

  if constraint_name is not null then
    execute format('alter table public.sessions drop constraint %I', constraint_name);
  end if;
end $$;

alter table public.sessions
  add constraint sessions_weekday_check
  check (
    (weekday between 1 and 7)
    or (weekday between 101 and 107)
  );
