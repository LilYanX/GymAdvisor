import { requireCoach } from "@/lib/auth";
import { getExerciseLibrary } from "@/lib/exercise-library";
import { bestEstimatedOneRm } from "@/lib/one-rm-formula";
import { createClient } from "@/lib/supabase/server";
import type {
  EditorData,
  EditorOverviewAthlete,
  EditorWeek,
  PreviousWeekPerf,
} from "@/lib/editor-types";
import { formatBlockScore } from "@/lib/session-blocks";
import type { Exercise, SessionExercise, SetLog } from "@/lib/supabase/models";

export type {
  EditorData,
  EditorSession,
  EditorSessionExercise,
  EditorWeek,
} from "@/lib/editor-types";

/** Nombre de semaines récentes pour estimer les 1RM (évite le full scan). */
const ONE_RM_LOOKBACK_WEEKS = 8;

export async function getEditorData(
  athleteId: string | undefined,
  requestedWeek?: number,
): Promise<
  | { ok: true; data: EditorData }
  | { ok: false; overview: EditorOverviewAthlete[] }
> {
  const { profile } = await requireCoach();
  const supabase = await createClient();

  if (!athleteId) {
    const { data: athletes } = await supabase
      .from("athletes")
      .select("id, first_name, last_name, email, current_week, total_weeks")
      .eq("coach_id", profile.id)
      .is("archived_at", null)
      .order("first_name");

    const overviewRows = athletes ?? [];
    const athleteIds = overviewRows.map((athlete) => athlete.id);

    const { data: weekRows } = athleteIds.length
      ? await supabase
          .from("program_weeks")
          .select("athlete_id, week_number, status")
          .in("athlete_id", athleteIds)
          .order("week_number", { ascending: false })
      : { data: [] };

    const latestStatusByAthlete = new Map<string, "draft" | "published">();
    for (const week of weekRows ?? []) {
      if (!latestStatusByAthlete.has(week.athlete_id)) {
        latestStatusByAthlete.set(week.athlete_id, week.status);
      }
    }

    return {
      ok: false,
      overview: overviewRows.map((athlete) => ({
        ...athlete,
        latestWeekStatus: latestStatusByAthlete.get(athlete.id) ?? null,
      })),
    };
  }

  const [{ data: athleteList }, { data: athleteFull }, exercises, { data: weeks }] =
    await Promise.all([
      supabase
        .from("athletes")
        .select("id, first_name, last_name")
        .eq("coach_id", profile.id)
        .is("archived_at", null)
        .order("first_name"),
      supabase
        .from("athletes")
        .select("*")
        .eq("id", athleteId)
        .eq("coach_id", profile.id)
        .maybeSingle(),
      getExerciseLibrary(),
      supabase
        .from("program_weeks")
        .select("week_number")
        .eq("athlete_id", athleteId)
        .order("week_number"),
    ]);

  if (!athleteFull) {
    return { ok: false, overview: [] };
  }

  const list = (athleteList ?? []).map(({ id, first_name, last_name }) => ({
    id,
    first_name,
    last_name,
  }));

  const availableWeeks = (weeks ?? []).map((week) => week.week_number);
  const maxWeek = availableWeeks.length > 0 ? Math.max(...availableWeeks) : 0;
  const weekNumber =
    requestedWeek && requestedWeek > 0
      ? requestedWeek
      : maxWeek > 0
        ? maxWeek
        : athleteFull.current_week;

  const [week, previousWeekPerf, estimatedOneRmByExerciseId] =
    await Promise.all([
      loadEditorWeek(supabase, athleteFull.id, weekNumber, exercises),
      loadPreviousWeekPerf(
        supabase,
        athleteFull.id,
        weekNumber - 1,
        exercises,
      ),
      loadEstimatedOneRm(
        supabase,
        athleteFull.id,
        exercises,
        ONE_RM_LOOKBACK_WEEKS,
      ),
    ]);

  return {
    ok: true,
    data: {
      athlete: athleteFull,
      athletes: list,
      exercises,
      estimatedOneRmByExerciseId,
      week,
      weekNumber,
      availableWeeks,
      previousWeekPerf,
    },
  };
}

async function loadEditorWeek(
  supabase: Awaited<ReturnType<typeof createClient>>,
  athleteId: string,
  weekNumber: number,
  exercises: Exercise[],
): Promise<EditorWeek | null> {
  const { data: weekRow } = await supabase
    .from("program_weeks")
    .select("*")
    .eq("athlete_id", athleteId)
    .eq("week_number", weekNumber)
    .maybeSingle();

  if (!weekRow) return null;

  const { data: sessions } = await supabase
    .from("sessions")
    .select("*")
    .eq("program_week_id", weekRow.id)
    .order("weekday");

  const sessionRows = sessions ?? [];
  const sessionIds = sessionRows.map((session) => session.id);

  const [{ data: sessionExercises }, { data: sessionBlocks }] =
    sessionIds.length
      ? await Promise.all([
          supabase
            .from("session_exercises")
            .select("*")
            .in("session_id", sessionIds)
            .order("sort_order"),
          supabase
            .from("session_blocks")
            .select("*")
            .in("session_id", sessionIds)
            .order("sort_order"),
        ])
      : [{ data: [] }, { data: [] }];

  const exerciseById = new Map(exercises.map((item) => [item.id, item]));

  return {
    ...weekRow,
    sessions: sessionRows.map((session) => ({
      ...session,
      blocks: (sessionBlocks ?? []).filter(
        (block) => block.session_id === session.id,
      ),
      session_exercises: (sessionExercises ?? [])
        .filter((item) => item.session_id === session.id)
        .map((item) => ({
          ...item,
          intensity_kind: item.intensity_kind ?? null,
          intensity_value: item.intensity_value ?? null,
          target_cadence: item.target_cadence ?? null,
          block_id: item.block_id ?? null,
          exercise: exerciseById.get(item.exercise_id) ?? null,
        })),
    })),
  };
}

async function loadEstimatedOneRm(
  supabase: Awaited<ReturnType<typeof createClient>>,
  athleteId: string,
  exercises: Exercise[],
  lookbackWeeks: number,
): Promise<Record<string, number>> {
  const { data: recentWeeks } = await supabase
    .from("program_weeks")
    .select("id")
    .eq("athlete_id", athleteId)
    .order("week_number", { ascending: false })
    .limit(lookbackWeeks);

  const weekIds = (recentWeeks ?? []).map((week) => week.id);
  if (weekIds.length === 0) return {};

  const { data: sessions } = await supabase
    .from("sessions")
    .select("id")
    .in("program_week_id", weekIds);

  const sessionIds = (sessions ?? []).map((session) => session.id);
  if (sessionIds.length === 0) return {};

  const { data: seRows } = await supabase
    .from("session_exercises")
    .select("id, exercise_id")
    .in("session_id", sessionIds);

  const sessionExercises = (seRows ?? []) as Pick<
    SessionExercise,
    "id" | "exercise_id"
  >[];
  const seIds = sessionExercises.map((row) => row.id);
  if (seIds.length === 0) return {};

  const { data: athleteSetLogs } = await supabase
    .from("set_logs")
    .select("weight_kg, reps, completed, session_exercise_id")
    .eq("athlete_id", athleteId)
    .eq("completed", true)
    .in("session_exercise_id", seIds);

  const setLogRows = (athleteSetLogs ?? []) as Pick<
    SetLog,
    "weight_kg" | "reps" | "completed" | "session_exercise_id"
  >[];

  const exerciseIdBySe = new Map(
    sessionExercises.map((row) => [row.id, row.exercise_id]),
  );
  const exerciseById = new Map(exercises.map((item) => [item.id, item]));
  const setsByExerciseId = new Map<
    string,
    Array<{ weight_kg: number | null; reps: number | null }>
  >();

  for (const set of setLogRows) {
    const exerciseId = exerciseIdBySe.get(set.session_exercise_id);
    if (!exerciseId) continue;
    const list = setsByExerciseId.get(exerciseId) ?? [];
    list.push({ weight_kg: set.weight_kg, reps: set.reps });
    setsByExerciseId.set(exerciseId, list);
  }

  const estimatedOneRmByExerciseId: Record<string, number> = {};
  for (const [exerciseId, sets] of setsByExerciseId) {
    const formula = exerciseById.get(exerciseId)?.one_rm_formula;
    const best = bestEstimatedOneRm(formula, sets);
    if (best != null) estimatedOneRmByExerciseId[exerciseId] = best;
  }
  return estimatedOneRmByExerciseId;
}

async function loadPreviousWeekPerf(
  supabase: Awaited<ReturnType<typeof createClient>>,
  athleteId: string,
  previousWeekNumber: number,
  exercises: Exercise[],
): Promise<PreviousWeekPerf | null> {
  if (previousWeekNumber < 1) return null;

  const { data: prevWeek } = await supabase
    .from("program_weeks")
    .select("id, week_number")
    .eq("athlete_id", athleteId)
    .eq("week_number", previousWeekNumber)
    .maybeSingle();

  if (!prevWeek) return null;

  const { data: sessions } = await supabase
    .from("sessions")
    .select("*")
    .eq("program_week_id", prevWeek.id)
    .in("session_type", ["workout", "optional"])
    .order("weekday");

  const sessionRows = sessions ?? [];
  if (sessionRows.length === 0) {
    return { weekNumber: previousWeekNumber, sessions: [] };
  }

  const sessionIds = sessionRows.map((session) => session.id);
  const [{ data: sessionExercises }, { data: sessionBlocks }] =
    await Promise.all([
      supabase
        .from("session_exercises")
        .select("*")
        .in("session_id", sessionIds)
        .order("sort_order"),
      supabase
        .from("session_blocks")
        .select("*")
        .in("session_id", sessionIds)
        .order("sort_order"),
    ]);

  const seRows = sessionExercises ?? [];
  const blockRows = sessionBlocks ?? [];
  const seIds = seRows.map((item) => item.id);
  const blockIds = blockRows.map((item) => item.id);

  const [{ data: setLogs }, { data: exerciseLogs }, { data: blockLogs }] =
    await Promise.all([
      seIds.length
        ? supabase
            .from("set_logs")
            .select("*")
            .eq("athlete_id", athleteId)
            .in("session_exercise_id", seIds)
            .order("set_number")
        : Promise.resolve({ data: [] }),
      seIds.length
        ? supabase
            .from("session_exercise_logs")
            .select("session_exercise_id, rpe, rir, comment")
            .eq("athlete_id", athleteId)
            .in("session_exercise_id", seIds)
        : Promise.resolve({ data: [] }),
      blockIds.length
        ? supabase
            .from("session_block_logs")
            .select("*")
            .eq("athlete_id", athleteId)
            .in("session_block_id", blockIds)
        : Promise.resolve({ data: [] }),
    ]);

  const exerciseById = new Map(exercises.map((item) => [item.id, item]));
  const setsBySe = new Map<string, SetLog[]>();
  for (const set of (setLogs ?? []) as SetLog[]) {
    const list = setsBySe.get(set.session_exercise_id) ?? [];
    list.push(set);
    setsBySe.set(set.session_exercise_id, list);
  }
  const feedbackBySe = new Map(
    (exerciseLogs ?? []).map((log) => [log.session_exercise_id, log]),
  );
  const logByBlock = new Map(
    (blockLogs ?? []).map((log) => [log.session_block_id, log]),
  );

  return {
    weekNumber: previousWeekNumber,
    sessions: sessionRows.map((session) => ({
      sessionId: session.id,
      title: session.title,
      weekday: session.weekday,
      scheduledDate: session.scheduled_date,
      blocks: blockRows
        .filter(
          (block) =>
            block.session_id === session.id && block.block_type !== "classic",
        )
        .map((block) => {
          const log = logByBlock.get(block.id);
          const names = seRows
            .filter((item) => item.block_id === block.id)
            .map(
              (item) =>
                exerciseById.get(item.exercise_id)?.name ?? "Exercice",
            );
          return {
            sessionBlockId: block.id,
            blockType: block.block_type,
            durationSeconds: block.duration_seconds,
            scoreLabel: log
              ? formatBlockScore({
                  blockType: block.block_type,
                  emomSuccessCount: log.emom_success_count,
                  emomFailedMinutes: log.emom_failed_minutes,
                  durationSeconds: block.duration_seconds,
                  amrapRounds: log.amrap_rounds,
                  amrapExtraReps: log.amrap_extra_reps,
                  fortimeSeconds: log.fortime_seconds,
                  fortimeRepsDone: log.fortime_reps_done,
                  intervalSplits: Array.isArray(log.interval_splits)
                    ? (log.interval_splits as Array<{
                        rep: number;
                        time_seconds: number | null;
                        pace: string | null;
                        completed: boolean;
                      }>)
                    : [],
                })
              : null,
            rpe: log?.rpe ?? null,
            comment: log?.comment?.trim() ? log.comment : null,
            exerciseNames: names,
          };
        }),
      exercises: seRows
        .filter((item) => item.session_id === session.id)
        .map((item) => {
          const sets = setsBySe.get(item.id) ?? [];
          const feedback = feedbackBySe.get(item.id);
          return {
            sessionExerciseId: item.id,
            exerciseName:
              exerciseById.get(item.exercise_id)?.name ?? "Exercice",
            prescribedSets: item.sets_count,
            prescribedReps: item.target_reps,
            prescribedUnit: item.target_unit ?? "reps",
            prescribedWeightKg: item.target_weight_kg,
            sets: sets.map((set) => ({
              setNumber: set.set_number,
              weightKg: set.weight_kg,
              reps: set.reps,
              completed: set.completed,
            })),
            rpe: feedback?.rpe ?? null,
            rir: feedback?.rir ?? null,
            comment: feedback?.comment?.trim() ? feedback.comment : null,
          };
        }),
    })),
  };
}
