-- Unités cardio + kind exercice + intensité / cadence

do $$
begin
  if not exists (
    select 1 from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'target_unit' and e.enumlabel = 'calories'
  ) then
    alter type public.target_unit add value 'calories';
  end if;
  if not exists (
    select 1 from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    where t.typname = 'target_unit' and e.enumlabel = 'kilometers'
  ) then
    alter type public.target_unit add value 'kilometers';
  end if;
end $$;

alter table public.exercises
  add column if not exists exercise_kind text not null default 'renfo';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'exercises_exercise_kind_check'
  ) then
    alter table public.exercises
      add constraint exercises_exercise_kind_check
      check (exercise_kind in ('renfo', 'cardio'));
  end if;
end $$;

update public.exercises
set exercise_kind = 'cardio'
where muscle_group = 'cardio' and exercise_kind <> 'cardio';

alter table public.session_exercises
  add column if not exists intensity_kind text,
  add column if not exists intensity_value text,
  add column if not exists target_cadence integer;

alter table public.workout_template_exercises
  add column if not exists intensity_kind text,
  add column if not exists intensity_value text,
  add column if not exists target_cadence integer;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'session_exercises_intensity_kind_check'
  ) then
    alter table public.session_exercises
      add constraint session_exercises_intensity_kind_check
      check (
        intensity_kind is null
        or intensity_kind in ('allure', 'vitesse', 'watts', 'pct_vma', 'zone_fc', 'cadence')
      );
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'workout_template_exercises_intensity_kind_check'
  ) then
    alter table public.workout_template_exercises
      add constraint workout_template_exercises_intensity_kind_check
      check (
        intensity_kind is null
        or intensity_kind in ('allure', 'vitesse', 'watts', 'pct_vma', 'zone_fc', 'cadence')
      );
  end if;
end $$;

comment on column public.exercises.exercise_kind is
  'renfo = charge/reps ; cardio = distance/durée/calories/allure';
comment on column public.session_exercises.intensity_kind is
  'Type d’intensité cardio (allure, watts, zone FC, …)';
comment on column public.session_exercises.intensity_value is
  'Valeur d’intensité libre (ex. 1''55, 12, Z4)';
comment on column public.session_exercises.target_cadence is
  'Cadence cible spm/rpm (ergos), indépendante de intensity_kind';

insert into public.exercises (
  coach_id, name, muscle_group, exercise_kind, video_url, cues, vigilance_points
)
select null, v.name, 'cardio'::public.muscle_group, 'cardio', null, '{}'::text[], ''
from (
  values
    ('Course'),
    ('Course tapis'),
    ('Rameur'),
    ('SkiErg'),
    ('Assault bike'),
    ('Air bike'),
    ('BikeErg'),
    ('Corde à sauter')
) as v(name)
where not exists (
  select 1 from public.exercises e
  where lower(e.name) = lower(v.name)
);
