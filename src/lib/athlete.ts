import { createClient } from "@/lib/supabase/server";
import {
  isoWeekday,
  sessionDoneCalendarDate,
  todayISO,
  yesterdayISO,
} from "@/lib/dates";
import type {
  Athlete,
  AthleteActivity,
  Exercise,
  ProgramWeek,
  Session,
  SessionExercise,
  SessionExerciseLog,
  SessionLog,
  SetLog,
} from "@/lib/supabase/models";
import type {
  AthleteCalendarMarker,
  AthleteDay,
  AthleteExercise,
  AthleteProgram,
  AthleteSessionView,
  DayKind,
} from "@/lib/athlete-types";

export type {
  AthleteDay,
  AthleteExercise,
  AthleteProgram,
  AthleteSessionView,
  DayKind,
} from "@/lib/athlete-types";

function dayDate(session: Session): string | null {
  return session.scheduled_date;
}

function isToday(session: Session, today: string): boolean {
  if (session.scheduled_date) return session.scheduled_date === today;
  return session.weekday === isoWeekday(today);
}

function isPast(session: Session, today: string): boolean {
  if (session.scheduled_date) return session.scheduled_date < today;
  return session.weekday < isoWeekday(today);
}

function isTrackableSession(session: { session_type: string }): boolean {
  return session.session_type === "workout" || session.session_type === "optional";
}

function kindFor(session: AthleteSessionView, today: string): DayKind {
  if (session.session_type === "rest") return "rest";
  if (session.log?.status === "completed" || session.log?.status === "skipped") {
    return "completed";
  }
  if (isToday(session, today)) return "today";
  if (isPast(session, today) && isTrackableSession(session)) return "missed";
  return "upcoming";
}

async function loadWeekDays(
  athlete: Athlete,
): Promise<{ week: ProgramWeek | null; days: AthleteDay[] }> {
  const supabase = await createClient();
  const today = todayISO();

  const { data: weeks } = await supabase
    .from("program_weeks")
    .select("*")
    .eq("athlete_id", athlete.id)
    .eq("status", "published")
    .order("week_number");

  const published = weeks ?? [];
  // Ne jamais sauter vers une semaine plus récente que current_week
  // (ex. coach qui publie S+1 pendant que le sportif est encore sur S).
  const week =
    published.find((item) => item.week_number === athlete.current_week) ??
    published
      .filter((item) => item.week_number <= athlete.current_week)
      .at(-1) ??
    null;

  if (!week) return { week: null, days: [] };

  const { data: sessions } = await supabase
    .from("sessions")
    .select("*")
    .eq("program_week_id", week.id)
    .order("weekday");

  const sessionRows = sessions ?? [];
  if (sessionRows.length === 0) return { week, days: [] };

  const sessionIds = sessionRows.map((session) => session.id);

  const [{ data: logs }, { data: sessionExercises }] = await Promise.all([
    supabase.from("session_logs").select("*").eq("athlete_id", athlete.id).in("session_id", sessionIds),
    supabase
      .from("session_exercises")
      .select("*")
      .in("session_id", sessionIds)
      .order("sort_order"),
  ]);

  const exerciseIds = [
    ...new Set((sessionExercises ?? []).map((item) => item.exercise_id)),
  ];
  const { data: exercises } =
    exerciseIds.length > 0
      ? await supabase.from("exercises").select("*").in("id", exerciseIds)
      : { data: [] };

  const exerciseById = new Map((exercises ?? []).map((item) => [item.id, item]));
  const logBySession = new Map((logs ?? []).map((item) => [item.session_id, item]));

  const days: AthleteDay[] = sessionRows.map((session) => {
    const view: AthleteSessionView = {
      ...session,
      log: logBySession.get(session.id) ?? null,
      blocks: [],
      blockLogs: [],
      exercises: (sessionExercises ?? [])
        .filter((item) => item.session_id === session.id)
        .map((item) => ({
          ...item,
          exercise: exerciseById.get(item.exercise_id) ?? null,
          log: null,
          sets: [],
          variantOptions: [],
        })),
    };
    return { session: view, kind: kindFor(view, today) };
  });

  return { week, days };
}

/** Séances non terminées des semaines publiées antérieures (rattrapage). */
async function loadPastOverdue(
  athlete: Athlete,
  today: string,
): Promise<AthleteDay | null> {
  const supabase = await createClient();
  const { data: weeks } = await supabase
    .from("program_weeks")
    .select("id, week_number")
    .eq("athlete_id", athlete.id)
    .eq("status", "published")
    .lt("week_number", athlete.current_week)
    .order("week_number", { ascending: false });

  const pastWeeks = weeks ?? [];
  if (pastWeeks.length === 0) return null;

  const weekIds = pastWeeks.map((week) => week.id);
  const { data: sessions } = await supabase
    .from("sessions")
    .select("*")
    .in("program_week_id", weekIds)
    .in("session_type", ["workout", "optional"])
    .lt("scheduled_date", today)
    .order("scheduled_date", { ascending: false });

  const sessionRows = (sessions ?? []) as Session[];
  if (sessionRows.length === 0) return null;

  const sessionIds = sessionRows.map((session) => session.id);
  const { data: logs } = await supabase
    .from("session_logs")
    .select("*")
    .eq("athlete_id", athlete.id)
    .in("session_id", sessionIds);

  const logBySession = new Map(
    ((logs ?? []) as SessionLog[]).map((log) => [log.session_id, log]),
  );

  for (const session of sessionRows) {
    const log = logBySession.get(session.id) ?? null;
    if (log?.status === "completed" || log?.status === "skipped") continue;
    const view: AthleteSessionView = {
      ...session,
      log,
      blocks: [],
      blockLogs: [],
      exercises: [],
    };
    return { session: view, kind: "missed" };
  }

  return null;
}

export async function getAthleteProgram(
  athlete: Athlete,
): Promise<AthleteProgram> {
  const supabase = await createClient();
  const today = todayISO();
  const yesterday = yesterdayISO();

  const { data: coach } = await supabase
    .from("profiles")
    .select("first_name")
    .eq("id", athlete.coach_id)
    .maybeSingle();

  const { week, days } = await loadWeekDays(athlete);
  const todayDay = days.find((day) => isToday(day.session, today)) ?? null;
  const overdueCurrent =
    days.find(
      (day) =>
        isTrackableSession(day.session) &&
        dayDate(day.session) === yesterday &&
        day.kind === "missed",
    ) ??
    days.find((day) => day.kind === "missed") ??
    null;
  const overduePast = overdueCurrent
    ? null
    : await loadPastOverdue(athlete, today);
  const overdue = overdueCurrent ?? overduePast;

  const programJustPublished = Boolean(
    week?.published_at &&
      Date.now() - new Date(week.published_at).getTime() < 7 * 24 * 60 * 60 * 1000,
  );

  const { data: activities } = await supabase
    .from("athlete_activities")
    .select("*")
    .eq("athlete_id", athlete.id)
    .order("performed_on", { ascending: false })
    .limit(120);

  const activityRows = (activities ?? []) as AthleteActivity[];
  const calendarMarkers: Record<string, AthleteCalendarMarker> = {};

  for (const activity of activityRows) {
    const date = activity.performed_on;
    if (!date) continue;
    const current = calendarMarkers[date] ?? {
      activityCount: 0,
      hasPlannedSession: false,
    };
    current.activityCount += 1;
    calendarMarkers[date] = current;
  }

  const { data: publishedWeeks } = await supabase
    .from("program_weeks")
    .select("id")
    .eq("athlete_id", athlete.id)
    .eq("status", "published");

  const publishedWeekIds = (publishedWeeks ?? []).map((item) => item.id);
  if (publishedWeekIds.length > 0) {
    const { data: plannedSessions } = await supabase
      .from("sessions")
      .select("id, scheduled_date, session_type")
      .in("program_week_id", publishedWeekIds)
      .in("session_type", ["workout", "optional"]);

    const planned = plannedSessions ?? [];
    const plannedIds = planned.map((session) => session.id);
    const { data: plannedLogs } =
      plannedIds.length > 0
        ? await supabase
            .from("session_logs")
            .select("session_id, status, started_at, completed_at")
            .eq("athlete_id", athlete.id)
            .in("session_id", plannedIds)
        : { data: [] };

    const logsBySession = new Map(
      (plannedLogs ?? []).map((log) => [log.session_id, log]),
    );

    for (const session of planned) {
      const log = logsBySession.get(session.id);
      const done =
        log?.status === "completed" || log?.status === "skipped";

      if (done) {
        const performed = sessionDoneCalendarDate(
          log,
          session.scheduled_date,
        );
        if (!performed) continue;
        const current = calendarMarkers[performed] ?? {
          activityCount: 0,
          hasPlannedSession: false,
        };
        current.activityCount += 1;
        calendarMarkers[performed] = current;
        continue;
      }

      if (!session.scheduled_date) continue;
      const current = calendarMarkers[session.scheduled_date] ?? {
        activityCount: 0,
        hasPlannedSession: false,
      };
      current.hasPlannedSession = true;
      calendarMarkers[session.scheduled_date] = current;
    }
  }

  return {
    athlete,
    coachFirstName: coach?.first_name || "ton coach",
    week,
    days,
    today: todayDay,
    overdue,
    programJustPublished,
    activities: activityRows,
    todayISO: today,
    calendarMarkers,
  };
}

export async function getAthleteSession(
  athlete: Athlete,
  sessionId: string,
): Promise<AthleteSessionView | null> {
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("sessions")
    .select("*")
    .eq("id", sessionId)
    .maybeSingle();
  if (!session) return null;

  const { data: week } = await supabase
    .from("program_weeks")
    .select("*")
    .eq("id", session.program_week_id)
    .maybeSingle();
  if (!week || week.athlete_id !== athlete.id || week.status !== "published") {
    return null;
  }

  const [{ data: sessionExercises }, { data: log }, { data: sessionBlocks }] =
    await Promise.all([
      supabase
        .from("session_exercises")
        .select("*")
        .eq("session_id", session.id)
        .order("sort_order"),
      supabase
        .from("session_logs")
        .select("*")
        .eq("session_id", session.id)
        .eq("athlete_id", athlete.id)
        .maybeSingle(),
      supabase
        .from("session_blocks")
        .select("*")
        .eq("session_id", session.id)
        .order("sort_order"),
    ]);

  const items = sessionExercises ?? [];
  const blocks = sessionBlocks ?? [];
  const ids = items.map((item) => item.id);
  const exerciseIds = [...new Set(items.map((item) => item.exercise_id))];
  const blockIds = blocks.map((block) => block.id);

  const [
    { data: exercises },
    { data: setLogs },
    { data: exerciseLogs },
    { data: blockLogs },
  ] = await Promise.all([
    exerciseIds.length
      ? supabase.from("exercises").select("*").in("id", exerciseIds)
      : Promise.resolve({ data: [] }),
    ids.length
      ? supabase
          .from("set_logs")
          .select("*")
          .eq("athlete_id", athlete.id)
          .in("session_exercise_id", ids)
          .order("set_number")
      : Promise.resolve({ data: [] }),
    ids.length
      ? supabase
          .from("session_exercise_logs")
          .select("*")
          .eq("athlete_id", athlete.id)
          .in("session_exercise_id", ids)
      : Promise.resolve({ data: [] }),
    blockIds.length
      ? supabase
          .from("session_block_logs")
          .select("*")
          .eq("athlete_id", athlete.id)
          .in("session_block_id", blockIds)
      : Promise.resolve({ data: [] }),
  ]);

  const exerciseById = new Map((exercises ?? []).map((item) => [item.id, item]));
  const feedbackById = new Map(
    (exerciseLogs ?? []).map((item) => [item.session_exercise_id, item]),
  );

  const variantGroupIds = [
    ...new Set(
      (exercises ?? [])
        .map((item) => item.variant_group_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  const { data: variantRows } =
    variantGroupIds.length > 0
      ? await supabase
          .from("exercises")
          .select("*")
          .in("variant_group_id", variantGroupIds)
      : { data: [] };

  const variantsByGroup = new Map<string, Exercise[]>();
  for (const row of (variantRows ?? []) as Exercise[]) {
    if (!row.variant_group_id) continue;
    const list = variantsByGroup.get(row.variant_group_id) ?? [];
    list.push(row);
    variantsByGroup.set(row.variant_group_id, list);
  }

  return {
    ...session,
    log: log ?? null,
    blocks,
    blockLogs: blockLogs ?? [],
    exercises: items.map((item) => {
      const exercise = exerciseById.get(item.exercise_id) ?? null;
      const variantOptions =
        exercise?.variant_group_id
          ? (variantsByGroup.get(exercise.variant_group_id) ?? []).slice().sort(
              (a, b) =>
                (a.difficulty_level ?? "").localeCompare(
                  b.difficulty_level ?? "",
                ),
            )
          : [];
      return {
        ...item,
        exercise,
        log: feedbackById.get(item.id) ?? null,
        sets: (setLogs ?? []).filter((set) => set.session_exercise_id === item.id),
        variantOptions,
      };
    }),
  };
}
