"use server";

import { revalidatePath } from "next/cache";
import { requireCoach } from "@/lib/auth";
import { addDaysISO, mondayOfWeekISO } from "@/lib/dates";
import { isLocalId, sanitizeRestSeconds, type WeekSyncPayload } from "@/lib/editor-draft";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  BlockType,
  IntensityKind,
  SessionType,
  TargetUnit,
} from "@/lib/supabase/models";

function revalidateEditor() {
  revalidatePath("/editeur");
  revalidatePath("/");
  revalidatePath("/sportifs");
}

async function getOwnedAthlete(athleteId: string) {
  const { profile } = await requireCoach();
  const supabase = await createClient();
  const { data: athlete } = await supabase
    .from("athletes")
    .select("*")
    .eq("id", athleteId)
    .eq("coach_id", profile.id)
    .maybeSingle();

  if (!athlete) {
    return { error: "Sportif introuvable." as const, athlete: null, supabase, profile };
  }
  return { error: null, athlete, supabase, profile };
}

export async function ensureDraftWeek(athleteId: string, weekNumber: number) {
  const owned = await getOwnedAthlete(athleteId);
  if (owned.error || !owned.athlete) return { error: owned.error ?? "Erreur." };

  const { supabase } = owned;
  const { data: existing } = await supabase
    .from("program_weeks")
    .select("id")
    .eq("athlete_id", athleteId)
    .eq("week_number", weekNumber)
    .maybeSingle();

  if (existing) {
    revalidateEditor();
    return { error: null, weekId: existing.id };
  }

  const { data, error } = await supabase
    .from("program_weeks")
    .insert({
      athlete_id: athleteId,
      week_number: weekNumber,
      status: "draft",
    })
    .select("id")
    .single();

  if (error || !data) {
    return { error: error?.message ?? "Impossible de créer la semaine." };
  }

  revalidateEditor();
  return { error: null, weekId: data.id };
}

/** Copie le contenu d'une semaine source dans la semaine cible (remplace les jours existants). */
export async function copyProgramWeek(input: {
  athleteId: string;
  sourceWeekNumber: number;
  targetWeekNumber: number;
}): Promise<{ error: string | null }> {
  const { athleteId, sourceWeekNumber, targetWeekNumber } = input;
  if (sourceWeekNumber === targetWeekNumber) {
    return { error: "Choisis une semaine source différente de la semaine actuelle." };
  }
  if (sourceWeekNumber < 1 || targetWeekNumber < 1) {
    return { error: "Numéro de semaine invalide." };
  }

  const owned = await getOwnedAthlete(athleteId);
  if (owned.error || !owned.athlete) return { error: owned.error ?? "Erreur." };
  const { supabase } = owned;

  const { data: sourceWeek } = await supabase
    .from("program_weeks")
    .select("id")
    .eq("athlete_id", athleteId)
    .eq("week_number", sourceWeekNumber)
    .maybeSingle();
  if (!sourceWeek) return { error: "La semaine source est introuvable." };

  const { data: sourceSessions } = await supabase
    .from("sessions")
    .select("*")
    .eq("program_week_id", sourceWeek.id)
    .order("weekday");

  const sourceSessionRows = sourceSessions ?? [];
  if (sourceSessionRows.length === 0) {
    return { error: "La semaine source n’a aucun jour à copier." };
  }

  const sourceSessionIds = sourceSessionRows.map((session) => session.id);
  const [{ data: sourceExercises }, { data: sourceBlocks }] = await Promise.all([
    supabase
      .from("session_exercises")
      .select("*")
      .in("session_id", sourceSessionIds)
      .order("sort_order"),
    supabase
      .from("session_blocks")
      .select("*")
      .in("session_id", sourceSessionIds)
      .order("sort_order"),
  ]);

  let targetWeekId: string;
  const { data: existingTarget } = await supabase
    .from("program_weeks")
    .select("id")
    .eq("athlete_id", athleteId)
    .eq("week_number", targetWeekNumber)
    .maybeSingle();

  if (existingTarget) {
    targetWeekId = existingTarget.id;
    const { error: clearError } = await supabase
      .from("sessions")
      .delete()
      .eq("program_week_id", targetWeekId);
    if (clearError) return { error: clearError.message };
  } else {
    const { data: created, error: createError } = await supabase
      .from("program_weeks")
      .insert({
        athlete_id: athleteId,
        week_number: targetWeekNumber,
        status: "draft",
      })
      .select("id")
      .single();
    if (createError || !created) {
      return { error: createError?.message ?? "Impossible de créer la semaine cible." };
    }
    targetWeekId = created.id;
  }

  const groupIdMap = new Map<string, string>();

  for (const session of sourceSessionRows) {
    const { data: newSession, error: sessionError } = await supabase
      .from("sessions")
      .insert({
        program_week_id: targetWeekId,
        weekday: session.weekday,
        title: session.title,
        session_type: session.session_type,
        rest_details: session.rest_details,
        suggested_time: session.suggested_time,
        estimated_minutes: session.estimated_minutes,
        sort_order: session.sort_order,
        scheduled_date: null,
      })
      .select("id")
      .single();
    if (sessionError || !newSession) {
      return { error: sessionError?.message ?? "Impossible de copier un jour." };
    }

    const blockIdMap = new Map<string, string>();
    const blocksForSession = (sourceBlocks ?? []).filter(
      (block) => block.session_id === session.id,
    );
    for (const block of blocksForSession) {
      const { data: newBlock, error: blockError } = await supabase
        .from("session_blocks")
        .insert({
          session_id: newSession.id,
          sort_order: block.sort_order,
          block_type: block.block_type,
          duration_seconds: block.duration_seconds,
          emom_every_seconds: block.emom_every_seconds,
          emom_mode: block.emom_mode,
          reps_scheme: block.reps_scheme,
          time_cap_seconds: block.time_cap_seconds,
          interval_reps: block.interval_reps,
          interval_rest_seconds: block.interval_rest_seconds,
          interval_rest_type: block.interval_rest_type,
        })
        .select("id")
        .single();
      if (blockError || !newBlock) {
        return {
          error: blockError?.message ?? "Impossible de copier un bloc.",
        };
      }
      blockIdMap.set(block.id, newBlock.id);
    }

    const exercises = (sourceExercises ?? []).filter(
      (item) => item.session_id === session.id,
    );
    if (exercises.length === 0) continue;

    const rows = exercises.map((exercise) => {
      let groupId = exercise.superset_group_id;
      if (groupId) {
        if (!groupIdMap.has(groupId)) {
          groupIdMap.set(groupId, crypto.randomUUID());
        }
        groupId = groupIdMap.get(groupId)!;
      }
      const blockId = exercise.block_id
        ? (blockIdMap.get(exercise.block_id) ?? null)
        : null;
      return {
        session_id: newSession.id,
        exercise_id: exercise.exercise_id,
        sort_order: exercise.sort_order,
        sets_count: exercise.sets_count,
        target_reps: exercise.target_reps,
        target_unit: exercise.target_unit ?? "reps",
        target_secondary_reps: exercise.target_secondary_reps ?? null,
        target_weight_kg: exercise.target_weight_kg,
        target_percent: exercise.target_percent,
        target_rpe: exercise.target_rpe,
        rest_seconds: sanitizeRestSeconds(exercise.rest_seconds),
        tempo: exercise.tempo ?? "",
        coach_note: exercise.coach_note,
        superset_group_id: blockId ? null : groupId,
        block_id: blockId,
        intensity_kind: exercise.intensity_kind ?? null,
        intensity_value: exercise.intensity_value ?? null,
        target_cadence: exercise.target_cadence ?? null,
      };
    });

    const { error: exercisesError } = await supabase
      .from("session_exercises")
      .insert(rows);
    if (exercisesError) return { error: exercisesError.message };
  }

  const { error: statusError } = await supabase
    .from("program_weeks")
    .update({ status: "draft", published_at: null })
    .eq("id", targetWeekId);
  if (statusError) return { error: statusError.message };

  revalidateEditor();
  return { error: null };
}

export async function addSession(weekId: string, weekday: number, title: string) {
  const { profile } = await requireCoach();
  const supabase = await createClient();

  const { data: week } = await supabase
    .from("program_weeks")
    .select("id, athlete_id")
    .eq("id", weekId)
    .maybeSingle();
  if (!week) return { error: "Semaine introuvable." };

  const owned = await getOwnedAthlete(week.athlete_id);
  if (owned.error) return { error: owned.error };

  const { count } = await supabase
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("program_week_id", weekId);

  const { error } = await supabase.from("sessions").insert({
    program_week_id: weekId,
    weekday,
    title: title.trim() || `Jour ${(count ?? 0) + 1}`,
    session_type: "workout",
    sort_order: weekday,
  });

  if (error) {
    if (error.code === "23505") {
      return { error: "Ce jour existe déjà dans la semaine." };
    }
    return { error: error.message };
  }

  void profile;
  return { error: null };
}

export async function updateSession(
  sessionId: string,
  patch: {
    title?: string;
    session_type?: SessionType;
    rest_details?: string;
    scheduled_date?: string | null;
    weekday?: number;
  },
) {
  await requireCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("sessions").update(patch).eq("id", sessionId);
  if (error) return { error: error.message };
  return { error: null };
}

export async function deleteSession(sessionId: string) {
  await requireCoach();
  const supabase = await createClient();
  const { error } = await supabase.from("sessions").delete().eq("id", sessionId);
  if (error) return { error: error.message };
  return { error: null };
}

async function applySessionExerciseOrder(
  supabase: Awaited<ReturnType<typeof createClient>>,
  targetSessionId: string,
  orderedIds: string[],
  movedId: string,
  fromSessionId: string,
  previousSupersetGroupId: string | null,
) {
  const crossSession = fromSessionId !== targetSessionId;
  const tempOffset = 100_000;

  for (let index = 0; index < orderedIds.length; index += 1) {
    const id = orderedIds[index];
    const patch: {
      sort_order: number;
      session_id?: string;
      superset_group_id?: null;
    } = { sort_order: tempOffset + index };

    if (id === movedId && crossSession) {
      patch.session_id = targetSessionId;
      patch.superset_group_id = null;
    }

    const { error } = await supabase
      .from("session_exercises")
      .update(patch)
      .eq("id", id);
    if (error) return { error: error.message };
  }

  for (let index = 0; index < orderedIds.length; index += 1) {
    const { error } = await supabase
      .from("session_exercises")
      .update({ sort_order: index })
      .eq("id", orderedIds[index]);
    if (error) return { error: error.message };
  }

  if (crossSession && previousSupersetGroupId) {
    const { data: siblings } = await supabase
      .from("session_exercises")
      .select("id")
      .eq("superset_group_id", previousSupersetGroupId)
      .neq("id", movedId);
    if (siblings?.length === 1) {
      await supabase
        .from("session_exercises")
        .update({ superset_group_id: null })
        .eq("id", siblings[0].id);
    }
  }

  return { error: null };
}

export async function moveSessionExercise(
  sessionExerciseId: string,
  targetSessionId: string,
  beforeExerciseId: string | null = null,
) {
  await requireCoach();
  const supabase = await createClient();

  const { data: item } = await supabase
    .from("session_exercises")
    .select("id, session_id, sort_order, superset_group_id")
    .eq("id", sessionExerciseId)
    .maybeSingle();
  if (!item) return { error: "Exercice introuvable." };
  if (beforeExerciseId === sessionExerciseId) {
    return { error: null };
  }

  const { data: targetItems } = await supabase
    .from("session_exercises")
    .select("id, sort_order")
    .eq("session_id", targetSessionId)
    .order("sort_order");

  const ordered = (targetItems ?? [])
    .filter((row) => row.id !== sessionExerciseId)
    .map((row) => row.id);

  let insertIndex = ordered.length;
  if (beforeExerciseId) {
    const index = ordered.indexOf(beforeExerciseId);
    if (index >= 0) insertIndex = index;
  }

  ordered.splice(insertIndex, 0, sessionExerciseId);

  const result = await applySessionExerciseOrder(
    supabase,
    targetSessionId,
    ordered,
    sessionExerciseId,
    item.session_id,
    item.superset_group_id,
  );
  if (result.error) return result;

  return { error: null };
}

export async function addExerciseToSession(
  sessionId: string,
  exerciseId: string,
  beforeExerciseId: string | null = null,
) {
  const { profile } = await requireCoach();
  void profile;
  const supabase = await createClient();

  const { data: exercise } = await supabase
    .from("exercises")
    .select("id")
    .eq("id", exerciseId)
    .maybeSingle();
  if (!exercise) return { error: "Exercice introuvable." };

  const { data: targetItems } = await supabase
    .from("session_exercises")
    .select("sort_order")
    .eq("session_id", sessionId);

  const maxOrder = (targetItems ?? []).reduce(
    (max, row) => Math.max(max, row.sort_order),
    -1,
  );

  const { data: inserted, error } = await supabase
    .from("session_exercises")
    .insert({
      session_id: sessionId,
      exercise_id: exerciseId,
      sort_order: maxOrder + 1,
      sets_count: 4,
      target_reps: 8,
      target_unit: "reps",
      rest_seconds: 120,
      tempo: "",
    })
    .select("id")
    .single();

  if (error || !inserted) return { error: error?.message ?? "Insertion impossible." };

  const moveResult = await moveSessionExercise(
    inserted.id,
    sessionId,
    beforeExerciseId,
  );
  return moveResult;
}

export async function updateSessionExercise(
  id: string,
  patch: {
    sets_count?: number;
    target_reps?: number;
    target_unit?: TargetUnit;
    target_secondary_reps?: number | null;
    target_weight_kg?: number | null;
    target_percent?: number | null;
    target_rpe?: number | null;
    rest_seconds?: number | null;
    tempo?: string;
    coach_note?: string;
    superset_group_id?: string | null;
    block_id?: string | null;
    intensity_kind?: IntensityKind | null;
    intensity_value?: string | null;
    target_cadence?: number | null;
  },
) {
  await requireCoach();
  const supabase = await createClient();
  if (
    patch.sets_count !== undefined &&
    (!Number.isFinite(patch.sets_count) || patch.sets_count < 1)
  ) {
    return { error: "Le nombre de séries doit être au moins 1." };
  }
  const sanitized = {
    ...patch,
    rest_seconds:
      patch.rest_seconds !== undefined
        ? sanitizeRestSeconds(patch.rest_seconds)
        : undefined,
  };
  const { error } = await supabase.from("session_exercises").update(sanitized).eq("id", id);
  if (error) return { error: error.message };
  return { error: null };
}

export async function removeSessionExercise(id: string) {
  await requireCoach();
  const supabase = await createClient();

  const { data: item } = await supabase
    .from("session_exercises")
    .select("superset_group_id")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("session_exercises").delete().eq("id", id);
  if (error) return { error: error.message };

  if (item?.superset_group_id) {
    const { data: siblings } = await supabase
      .from("session_exercises")
      .select("id")
      .eq("superset_group_id", item.superset_group_id);
    if (siblings?.length === 1) {
      await supabase
        .from("session_exercises")
        .update({ superset_group_id: null })
        .eq("id", siblings[0].id);
    }
  }

  return { error: null };
}

export type WeekDraftPayload = {
  sessions: Array<{
    id: string;
    title: string;
    session_type: SessionType;
    rest_details: string | null;
    session_exercises: Array<{
      id: string;
      sets_count: number;
      target_reps: number;
      target_unit: "reps" | "meters" | "seconds";
      target_secondary_reps: number | null;
      target_weight_kg: number | null;
      target_percent: number | null;
      target_rpe: number | null;
      rest_seconds: number | null;
      tempo: string;
      coach_note: string;
    }>;
  }>;
};

export async function syncWeekDraft(weekId: string, payload: WeekSyncPayload) {
  const { profile } = await requireCoach();
  const supabase = await createClient();

  const { data: week } = await supabase
    .from("program_weeks")
    .select("athlete_id")
    .eq("id", weekId)
    .maybeSingle();
  if (!week) return { error: "Semaine introuvable." };

  const owned = await getOwnedAthlete(week.athlete_id);
  if (owned.error) return { error: owned.error };

  const { data: existingSessions } = await supabase
    .from("sessions")
    .select("id, weekday")
    .eq("program_week_id", weekId);

  const keptSessionIds = new Set(
    payload.sessions.filter((session) => !isLocalId(session.id)).map((session) => session.id),
  );

  for (const session of existingSessions ?? []) {
    if (!keptSessionIds.has(session.id)) {
      const { error } = await supabase.from("sessions").delete().eq("id", session.id);
      if (error) return { error: error.message };
    }
  }

  const sessionIdMap = new Map<string, string>();
  const existingKept = (existingSessions ?? []).filter((session) =>
    keptSessionIds.has(session.id),
  );

  // Phase 0 : garer les séances existantes sur des weekdays temporaires
  // (101–107) pour éviter un conflit unique lors d’échanges / ajouts de jours.
  // Sans cela, un INSERT ou UPDATE vers un jour encore occupé en base échoue
  // même si le brouillon local est cohérent.
  for (let index = 0; index < existingKept.length; index += 1) {
    const session = existingKept[index];
    const parkWeekday = 101 + index;
    const { error } = await supabase
      .from("sessions")
      .update({ weekday: parkWeekday, sort_order: parkWeekday })
      .eq("id", session.id);
    if (error) {
      if (error.code === "23505") {
        return {
          error:
            "Conflit de jour dans la semaine. Réessaie, ou recharge la page si le problème persiste.",
        };
      }
      return { error: error.message };
    }
  }

  for (const session of payload.sessions) {
    if (isLocalId(session.id)) {
      const { data, error } = await supabase
        .from("sessions")
        .insert({
          program_week_id: weekId,
          weekday: session.weekday,
          scheduled_date: session.scheduled_date,
          title: session.title.trim() || session.title,
          session_type: session.session_type,
          rest_details: session.rest_details ?? "",
          sort_order: session.weekday,
        })
        .select("id")
        .single();
      if (error || !data) {
        if (error?.code === "23505") {
          return {
            error:
              "Ce jour existe déjà dans la semaine. Recharge la page puis réessaie.",
          };
        }
        return { error: error?.message ?? "Impossible de créer le jour." };
      }
      sessionIdMap.set(session.id, data.id);
    } else {
      const { error } = await supabase
        .from("sessions")
        .update({
          weekday: session.weekday,
          scheduled_date: session.scheduled_date,
          title: session.title.trim() || session.title,
          session_type: session.session_type,
          rest_details: session.rest_details ?? "",
          sort_order: session.weekday,
        })
        .eq("id", session.id);
      if (error) {
        if (error.code === "23505") {
          return {
            error:
              "Conflit de jour dans la semaine. Recharge la page puis réessaie.",
          };
        }
        return { error: error.message };
      }
      sessionIdMap.set(session.id, session.id);
    }
  }

  const realSessionIds = [...sessionIdMap.values()];
  const { data: existingExercises } = realSessionIds.length
    ? await supabase
        .from("session_exercises")
        .select("id, session_id")
        .in("session_id", realSessionIds)
    : { data: [] };

  const keptExerciseIds = new Set(
    payload.sessions.flatMap((session) =>
      session.session_exercises
        .filter((exercise) => !isLocalId(exercise.id))
        .map((exercise) => exercise.id),
    ),
  );

  const mappedSessions = () => Object.fromEntries(sessionIdMap);
  const failAfterSessions = (message: string) => ({
    error: message,
    sessionIdMap: mappedSessions(),
  });

  for (const exercise of existingExercises ?? []) {
    if (!keptExerciseIds.has(exercise.id)) {
      const { error } = await supabase
        .from("session_exercises")
        .delete()
        .eq("id", exercise.id);
      if (error) return failAfterSessions(error.message);
    }
  }

  const groupIdMap = new Map<string, string>();
  const blockIdMap = new Map<string, string>();
  const tempOffset = 100_000;

  // Blocks d’abord (FK session_exercises.block_id)
  for (const session of payload.sessions) {
    const realSessionId = sessionIdMap.get(session.id);
    if (!realSessionId) continue;

    const blocks = session.blocks ?? [];
    const keptBlockIds = new Set<string>();

    for (let index = 0; index < blocks.length; index += 1) {
      const block = blocks[index];
      const fields = {
        session_id: realSessionId,
        sort_order: index,
        block_type: block.block_type,
        duration_seconds: block.duration_seconds,
        emom_every_seconds: block.emom_every_seconds,
        emom_mode: block.emom_mode,
        reps_scheme: block.reps_scheme,
        time_cap_seconds: block.time_cap_seconds,
        interval_reps: block.interval_reps,
        interval_rest_seconds: block.interval_rest_seconds,
        interval_rest_type: block.interval_rest_type,
      };

      if (isLocalId(block.id)) {
        const { data, error } = await supabase
          .from("session_blocks")
          .insert(fields)
          .select("id")
          .single();
        if (error || !data) {
          return failAfterSessions(
            error?.message ?? "Impossible de créer le bloc.",
          );
        }
        blockIdMap.set(block.id, data.id);
        keptBlockIds.add(data.id);
      } else {
        const { error } = await supabase
          .from("session_blocks")
          .update(fields)
          .eq("id", block.id);
        if (error) return failAfterSessions(error.message);
        blockIdMap.set(block.id, block.id);
        keptBlockIds.add(block.id);
      }
    }

    const { data: existingBlocks } = await supabase
      .from("session_blocks")
      .select("id")
      .eq("session_id", realSessionId);

    for (const existing of existingBlocks ?? []) {
      if (!keptBlockIds.has(existing.id)) {
        const { error } = await supabase
          .from("session_blocks")
          .delete()
          .eq("id", existing.id);
        if (error) return failAfterSessions(error.message);
      }
    }
  }

  // Phase 1 : écrire tous les exercices (y compris déplacements inter-jours)
  // avec des sort_order temporaires, AVANT tout renumérotage.
  // Sinon, un exo encore sur l’ancien jour avec sort_order 0/1/… entre en
  // conflit avec le renumérotage du jour source.
  for (const session of payload.sessions) {
    const realSessionId = sessionIdMap.get(session.id);
    if (!realSessionId) continue;

    for (let index = 0; index < session.session_exercises.length; index += 1) {
      const exercise = session.session_exercises[index];
      let supersetGroupId = exercise.superset_group_id;
      if (supersetGroupId) {
        if (isLocalId(supersetGroupId)) {
          if (!groupIdMap.has(supersetGroupId)) {
            groupIdMap.set(supersetGroupId, crypto.randomUUID());
          }
          supersetGroupId = groupIdMap.get(supersetGroupId)!;
        }
      }

      let blockId = exercise.block_id ?? null;
      if (blockId) {
        blockId = blockIdMap.get(blockId) ?? (isLocalId(blockId) ? null : blockId);
      }

      const fields = {
        session_id: realSessionId,
        exercise_id: exercise.exercise_id,
        sort_order: tempOffset + index,
        superset_group_id: null as string | null,
        block_id: blockId,
        sets_count: exercise.sets_count,
        target_reps: exercise.target_reps,
        target_unit: exercise.target_unit ?? "reps",
        target_secondary_reps: exercise.target_secondary_reps ?? null,
        target_weight_kg: exercise.target_weight_kg,
        target_percent: exercise.target_percent,
        target_rpe: exercise.target_rpe,
        rest_seconds: sanitizeRestSeconds(exercise.rest_seconds),
        tempo: exercise.tempo ?? "",
        coach_note: exercise.coach_note,
        intensity_kind: exercise.intensity_kind ?? null,
        intensity_value: exercise.intensity_value ?? null,
        target_cadence: exercise.target_cadence ?? null,
      };

      // Compat lecture : conserver le group id si pas de block
      if (!blockId) {
        fields.superset_group_id = supersetGroupId;
      }

      if (isLocalId(exercise.id)) {
        const { error } = await supabase.from("session_exercises").insert(fields);
        if (error) return failAfterSessions(error.message);
      } else {
        const { error } = await supabase
          .from("session_exercises")
          .update(fields)
          .eq("id", exercise.id);
        if (error) return failAfterSessions(error.message);
      }
    }
  }

  // Phase 2 : renuméroter 0…n une fois tous les déplacements appliqués.
  for (const session of payload.sessions) {
    const realSessionId = sessionIdMap.get(session.id);
    if (!realSessionId) continue;

    const orderedIds = (
      await supabase
        .from("session_exercises")
        .select("id")
        .eq("session_id", realSessionId)
        .order("sort_order")
    ).data?.map((row) => row.id) ?? [];

    for (let index = 0; index < orderedIds.length; index += 1) {
      const { error } = await supabase
        .from("session_exercises")
        .update({ sort_order: tempOffset + 10_000 + index })
        .eq("id", orderedIds[index]);
      if (error) return failAfterSessions(error.message);
    }

    for (let index = 0; index < orderedIds.length; index += 1) {
      const { error } = await supabase
        .from("session_exercises")
        .update({ sort_order: index })
        .eq("id", orderedIds[index]);
      if (error) return failAfterSessions(error.message);
    }
  }

  const { error: weekError } = await supabase
    .from("program_weeks")
    .update({ status: "draft", published_at: null })
    .eq("id", weekId);
  if (weekError) return failAfterSessions(weekError.message);

  void profile;
  revalidateEditor();
  return {
    error: null,
    sessionIdMap: mappedSessions(),
  };
}

export async function saveWeekDraft(weekId: string, payload: WeekDraftPayload) {
  const { profile } = await requireCoach();
  const supabase = await createClient();

  const { data: week } = await supabase
    .from("program_weeks")
    .select("athlete_id")
    .eq("id", weekId)
    .maybeSingle();
  if (!week) return { error: "Semaine introuvable." };

  const owned = await getOwnedAthlete(week.athlete_id);
  if (owned.error) return { error: owned.error };

  for (const session of payload.sessions) {
    const { error: sessionError } = await supabase
      .from("sessions")
      .update({
        title: session.title.trim() || session.title,
        session_type: session.session_type,
        rest_details: session.rest_details ?? undefined,
      })
      .eq("id", session.id);
    if (sessionError) return { error: sessionError.message };

    for (const exercise of session.session_exercises) {
      const { error: exerciseError } = await supabase
        .from("session_exercises")
        .update({
          sets_count: exercise.sets_count,
          target_reps: exercise.target_reps,
          target_unit: exercise.target_unit ?? "reps",
          target_secondary_reps: exercise.target_secondary_reps ?? null,
          target_weight_kg: exercise.target_weight_kg,
          target_percent: exercise.target_percent,
          target_rpe: exercise.target_rpe,
          rest_seconds: sanitizeRestSeconds(exercise.rest_seconds),
          tempo: exercise.tempo ?? "",
          coach_note: exercise.coach_note,
        })
        .eq("id", exercise.id);
      if (exerciseError) return { error: exerciseError.message };
    }
  }

  const { error: weekError } = await supabase
    .from("program_weeks")
    .update({ status: "draft", published_at: null })
    .eq("id", weekId);
  if (weekError) return { error: weekError.message };

  void profile;
  return { error: null };
}

export async function fetchEditorWeek(weekId: string) {
  await requireCoach();
  const supabase = await createClient();

  const { data: weekRow } = await supabase
    .from("program_weeks")
    .select("*")
    .eq("id", weekId)
    .maybeSingle();
  if (!weekRow) return { error: "Semaine introuvable.", week: null };

  const owned = await getOwnedAthlete(weekRow.athlete_id);
  if (owned.error) return { error: owned.error, week: null };

  const [{ data: sessions }, { data: exercises }] = await Promise.all([
    supabase
      .from("sessions")
      .select("*")
      .eq("program_week_id", weekId)
      .order("weekday"),
    supabase.from("exercises").select("*"),
  ]);

  const sessionRows = sessions ?? [];
  const sessionIds = sessionRows.map((session) => session.id);

  const [{ data: sessionExercises }, { data: sessionBlocks }] = sessionIds.length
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

  const exerciseById = new Map((exercises ?? []).map((item) => [item.id, item]));

  return {
    error: null,
    week: {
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
            exercise: exerciseById.get(item.exercise_id) ?? null,
          })),
      })),
    },
  };
}

export async function linkSupersetWithPrevious(sessionExerciseId: string) {
  await requireCoach();
  const supabase = await createClient();

  const { data: current } = await supabase
    .from("session_exercises")
    .select("id, session_id, sort_order, superset_group_id")
    .eq("id", sessionExerciseId)
    .maybeSingle();
  if (!current) return { error: "Exercice introuvable." };

  const { data: previous } = await supabase
    .from("session_exercises")
    .select("id, superset_group_id")
    .eq("session_id", current.session_id)
    .lt("sort_order", current.sort_order)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!previous) {
    return { error: "Aucun exercice précédent dans cette séance." };
  }

  const groupId = previous.superset_group_id ?? crypto.randomUUID();
  const ids = previous.superset_group_id
    ? [sessionExerciseId]
    : [previous.id, sessionExerciseId];

  const { error } = await supabase
    .from("session_exercises")
    .update({ superset_group_id: groupId })
    .in("id", ids);

  if (error) return { error: error.message };
  return { error: null };
}

export async function unlinkFromSuperset(sessionExerciseId: string) {
  await requireCoach();
  const supabase = await createClient();

  const { data: current } = await supabase
    .from("session_exercises")
    .select("superset_group_id")
    .eq("id", sessionExerciseId)
    .maybeSingle();
  if (!current?.superset_group_id) return { error: null };

  const groupId = current.superset_group_id;
  const { error } = await supabase
    .from("session_exercises")
    .update({ superset_group_id: null })
    .eq("id", sessionExerciseId);
  if (error) return { error: error.message };

  const { data: siblings } = await supabase
    .from("session_exercises")
    .select("id")
    .eq("superset_group_id", groupId);
  if (siblings?.length === 1) {
    await supabase
      .from("session_exercises")
      .update({ superset_group_id: null })
      .eq("id", siblings[0].id);
  }

  return { error: null };
}

export async function publishWeek(weekId: string) {
  const owned = await requireCoach();
  const supabase = await createClient();

  const { data: week } = await supabase
    .from("program_weeks")
    .select("*")
    .eq("id", weekId)
    .maybeSingle();
  if (!week) return { error: "Semaine introuvable." };

  const athleteResult = await getOwnedAthlete(week.athlete_id);
  if (athleteResult.error || !athleteResult.athlete) {
    return { error: athleteResult.error ?? "Sportif introuvable." };
  }

  const result = await publishWeekCore(
    supabase,
    week,
    athleteResult.athlete.current_week,
  );
  if (result.error) return result;

  void owned;
  revalidateEditor();
  return { error: null };
}

async function publishWeekCore(
  // Client utilisateur (coach) ou admin (auto-publish sportif).
  supabase: {
    from: Awaited<ReturnType<typeof createClient>>["from"];
  },
  week: {
    id: string;
    athlete_id: string;
    week_number: number;
  },
  athleteCurrentWeek: number,
) {
  const { data: sessions } = await supabase
    .from("sessions")
    .select("*")
    .eq("program_week_id", week.id);

  if (!sessions || sessions.length === 0) {
    return { error: "Ajoute au moins un jour avant de publier." };
  }

  const monday = mondayOfWeekISO();
  const offsetWeeks = week.week_number - athleteCurrentWeek;
  const weekMonday = addDaysISO(monday, offsetWeeks * 7);

  for (const session of sessions) {
    if (session.scheduled_date) continue;
    const { error } = await supabase
      .from("sessions")
      .update({ scheduled_date: addDaysISO(weekMonday, session.weekday - 1) })
      .eq("id", session.id);
    if (error) return { error: error.message };
  }

  const { error: weekError } = await supabase
    .from("program_weeks")
    .update({ status: "published", published_at: new Date().toISOString() })
    .eq("id", week.id);
  if (weekError) return { error: weekError.message };

  await supabase.from("reminder_logs").insert({
    athlete_id: week.athlete_id,
    kind: "week_prepare",
    channel: "email",
    program_week_id: week.id,
  });

  return { error: null };
}

/**
 * Si toutes les séances workout/optional de la semaine courante sont
 * terminées (ou sautées) et qu’un brouillon de la semaine suivante existe,
 * le publie automatiquement.
 * Utilise le client admin car le sportif n’a pas le droit d’écrire sur
 * program_weeks / sessions (RLS coach-only).
 */
export async function maybeAutoPublishNextDraftWeek(
  athleteId: string,
  completedSessionId: string,
) {
  const supabase = await createClient();

  const { data: session } = await supabase
    .from("sessions")
    .select("id, program_week_id, session_type")
    .eq("id", completedSessionId)
    .maybeSingle();
  if (!session?.program_week_id) return { published: false };

  // Le sportif ne voit que les semaines publiées : OK pour la semaine en cours.
  const { data: currentWeek } = await supabase
    .from("program_weeks")
    .select("id, athlete_id, week_number, status")
    .eq("id", session.program_week_id)
    .maybeSingle();
  if (
    !currentWeek ||
    currentWeek.athlete_id !== athleteId ||
    currentWeek.status !== "published"
  ) {
    return { published: false };
  }

  const { data: weekSessions } = await supabase
    .from("sessions")
    .select("id, session_type")
    .eq("program_week_id", currentWeek.id);

  const trackable = (weekSessions ?? []).filter(
    (item) => item.session_type === "workout" || item.session_type === "optional",
  );
  if (trackable.length === 0) return { published: false };

  const trackableIds = trackable.map((item) => item.id);
  const { data: logs } = await supabase
    .from("session_logs")
    .select("session_id, status")
    .eq("athlete_id", athleteId)
    .in("session_id", trackableIds);

  const doneBySession = new Map(
    (logs ?? []).map((log) => [log.session_id, log.status]),
  );
  const allDone = trackableIds.every((id) => {
    const status = doneBySession.get(id);
    return status === "completed" || status === "skipped";
  });
  if (!allDone) return { published: false };

  let admin;
  try {
    admin = createAdminClient();
  } catch {
    return { published: false, error: "Service role indisponible." };
  }

  const nextWeekNumber = currentWeek.week_number + 1;
  const { data: nextDraft } = await admin
    .from("program_weeks")
    .select("id, athlete_id, week_number, status")
    .eq("athlete_id", athleteId)
    .eq("week_number", nextWeekNumber)
    .eq("status", "draft")
    .maybeSingle();
  if (!nextDraft) return { published: false };

  const { data: athlete } = await admin
    .from("athletes")
    .select("current_week, total_weeks")
    .eq("id", athleteId)
    .maybeSingle();
  if (!athlete) return { published: false };

  const result = await publishWeekCore(
    admin,
    nextDraft,
    athlete.current_week,
  );
  if (result.error) return { published: false, error: result.error };

  // Ne pas avancer current_week ici : le sportif reste sur la semaine en cours.
  // L’avance calendaire reste gérée par syncAthleteCurrentWeek.
  void athlete;
  void nextWeekNumber;

  revalidateEditor();
  revalidatePath("/app");
  revalidatePath("/app/programme");
  return { published: true };
}
