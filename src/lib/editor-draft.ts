import type {
  EditorSession,
  EditorSessionBlock,
  EditorSessionExercise,
  EditorWeek,
} from "@/lib/editor-types";
import { WEEKDAYS, weekdayLabel, type BlockType } from "@/lib/labels";
import { emptySessionBlockFields } from "@/lib/session-blocks";
import type {
  Exercise,
  IntensityKind,
  SessionType,
  TargetUnit,
} from "@/lib/supabase/models";

function titleForCopiedSession(
  sourceTitle: string,
  sourceWeekday: number,
  targetWeekday: number,
): string {
  const trimmed = sourceTitle.trim();
  const sourceDay = weekdayLabel(sourceWeekday);
  const targetDay = weekdayLabel(targetWeekday);
  if (!trimmed) return targetDay;
  const lower = trimmed.toLowerCase();
  // Titre = nom de jour (source ou autre) → adapter au jour cible
  if (lower === sourceDay.toLowerCase()) return targetDay;
  if (WEEKDAYS.some((day) => day.label.toLowerCase() === lower)) {
    return targetDay;
  }
  return trimmed;
}

const LOCAL_PREFIX = "local:";

export function isLocalId(id: string): boolean {
  return id.startsWith(LOCAL_PREFIX);
}

export function newLocalId(): string {
  return `${LOCAL_PREFIX}${crypto.randomUUID()}`;
}

/** Remplace les ids locaux de séances par les ids réels renvoyés après sync. */
export function remapSessionIds(
  week: EditorWeek,
  sessionIdMap: Record<string, string>,
): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) => {
      const nextId = sessionIdMap[session.id] ?? session.id;
      return nextId === session.id ? session : { ...session, id: nextId };
    }),
  };
}

export function sanitizeRestSeconds(value: number | null | undefined): number | null {
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value);
}

function normalizeSessionExercises(
  exercises: EditorSessionExercise[],
): EditorSessionExercise[] {
  return exercises.map((exercise, index) => ({
    ...exercise,
    sort_order: index,
  }));
}

function updateSession(
  week: EditorWeek,
  sessionId: string,
  updater: (session: EditorSession) => EditorSession,
): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) =>
      session.id === sessionId ? updater(session) : session,
    ),
  };
}

function findExercise(
  week: EditorWeek,
  sessionExerciseId: string,
): { session: EditorSession; exercise: EditorSessionExercise; index: number } | null {
  for (const session of week.sessions) {
    const index = session.session_exercises.findIndex(
      (exercise) => exercise.id === sessionExerciseId,
    );
    if (index >= 0) {
      return { session, exercise: session.session_exercises[index], index };
    }
  }
  return null;
}

export function addSessionLocal(
  week: EditorWeek,
  weekday: number,
  title: string,
): EditorWeek {
  const session: EditorSession = {
    id: newLocalId(),
    program_week_id: week.id,
    weekday,
    scheduled_date: null,
    title: title.trim() || `Jour ${week.sessions.length + 1}`,
    session_type: "workout",
    rest_details: "",
    suggested_time: null,
    estimated_minutes: null,
    sort_order: weekday,
    created_at: "",
    updated_at: "",
    session_exercises: [],
    blocks: [],
  };

  return {
    ...week,
    sessions: [...week.sessions, session].sort((a, b) => a.weekday - b.weekday),
  };
}

/**
 * Garantit que chaque exercice appartient à un bloc existant.
 * Les orphelins (sans block_id) sont regroupés en blocs classic
 * (même superset_group_id → même bloc).
 */
export function ensureExercisesHaveBlocks(
  sessionId: string,
  exercises: EditorSessionExercise[],
  existingBlocks: EditorSessionBlock[],
): {
  exercises: EditorSessionExercise[];
  blocks: EditorSessionBlock[];
} {
  const blocks = [...existingBlocks];
  const knownBlockIds = new Set(blocks.map((block) => block.id));
  const nextExercises = exercises.map((exercise) => ({ ...exercise }));

  let index = 0;
  while (index < nextExercises.length) {
    const current = nextExercises[index];
    if (current.block_id && knownBlockIds.has(current.block_id)) {
      index += 1;
      continue;
    }

    const block = createLocalBlock(sessionId, blocks.length, "classic");
    blocks.push(block);
    knownBlockIds.add(block.id);

    const groupId = current.superset_group_id;
    let cursor = index;
    while (cursor < nextExercises.length) {
      const item = nextExercises[cursor];
      if (item.block_id && knownBlockIds.has(item.block_id)) break;
      if (cursor > index) {
        if (!groupId || item.superset_group_id !== groupId) break;
      }
      nextExercises[cursor] = {
        ...item,
        block_id: block.id,
        // Dans un vrai bloc, le group id n’est plus écrit à la sync
        superset_group_id: groupId,
      };
      cursor += 1;
      if (!groupId) break;
    }
    index = cursor;
  }

  return {
    exercises: nextExercises,
    blocks: blocks.map((block, sortOrder) => ({ ...block, sort_order: sortOrder })),
  };
}

export function ensureWeekBlocks(week: EditorWeek): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) => {
      const ensured = ensureExercisesHaveBlocks(
        session.id,
        session.session_exercises,
        session.blocks ?? [],
      );
      return {
        ...session,
        blocks: ensured.blocks,
        session_exercises: ensured.exercises,
      };
    }),
  };
}

/** Clone une séance vers un weekday libre (nouveaux IDs local:, remap blocs). */
export function copySessionLocal(
  week: EditorWeek,
  sourceSessionId: string,
  targetWeekday: number,
): EditorWeek {
  const source = week.sessions.find((session) => session.id === sourceSessionId);
  if (!source) return week;
  if (week.sessions.some((session) => session.weekday === targetWeekday)) {
    return week;
  }

  // Normalise la source au cas où des exos n’ont pas encore de block_id
  const sourceEnsured = ensureExercisesHaveBlocks(
    source.id,
    source.session_exercises,
    source.blocks ?? [],
  );

  const newSessionId = newLocalId();
  const groupMap = new Map<string, string>();
  const blockMap = new Map<string, string>();

  const blocks = sourceEnsured.blocks.map((block, index) => {
    const newId = newLocalId();
    blockMap.set(block.id, newId);
    return {
      ...block,
      id: newId,
      session_id: newSessionId,
      sort_order: index,
      created_at: "",
      updated_at: "",
    };
  });

  const session_exercises: EditorSessionExercise[] = sourceEnsured.exercises.map(
    (exercise, index) => {
      let groupId = exercise.superset_group_id;
      if (groupId) {
        if (!groupMap.has(groupId)) groupMap.set(groupId, newLocalId());
        groupId = groupMap.get(groupId)!;
      }
      const sourceBlockId = exercise.block_id;
      const blockId = sourceBlockId
        ? (blockMap.get(sourceBlockId) ?? null)
        : null;
      return {
        ...exercise,
        id: newLocalId(),
        session_id: newSessionId,
        sort_order: index,
        superset_group_id: groupId,
        block_id: blockId,
        created_at: "",
        updated_at: "",
      };
    },
  );

  const ensured = ensureExercisesHaveBlocks(
    newSessionId,
    session_exercises,
    blocks,
  );

  const copied: EditorSession = {
    ...source,
    id: newSessionId,
    program_week_id: week.id,
    weekday: targetWeekday,
    title: titleForCopiedSession(source.title, source.weekday, targetWeekday),
    scheduled_date: null,
    sort_order: targetWeekday,
    created_at: "",
    updated_at: "",
    session_exercises: ensured.exercises,
    blocks: ensured.blocks,
  };

  return {
    ...week,
    sessions: [...week.sessions, copied].sort((a, b) => a.weekday - b.weekday),
  };
}

export function deleteSessionLocal(week: EditorWeek, sessionId: string): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.filter((session) => session.id !== sessionId),
  };
}

export function createLocalBlock(
  sessionId: string,
  sortOrder: number,
  blockType: BlockType = "classic",
): EditorSessionBlock {
  return {
    id: newLocalId(),
    session_id: sessionId,
    sort_order: sortOrder,
    ...emptySessionBlockFields(blockType),
    created_at: "",
    updated_at: "",
  };
}

export function addBlockToSessionLocal(
  week: EditorWeek,
  sessionId: string,
  blockType: BlockType,
): EditorWeek {
  return updateSession(week, sessionId, (session) => {
    const block = createLocalBlock(
      sessionId,
      session.blocks?.length ?? 0,
      blockType,
    );
    return {
      ...session,
      blocks: [...(session.blocks ?? []), block],
    };
  });
}

export function updateBlockLocal(
  week: EditorWeek,
  blockId: string,
  patch: Partial<EditorSessionBlock>,
): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) => ({
      ...session,
      blocks: (session.blocks ?? []).map((block) =>
        block.id === blockId ? { ...block, ...patch } : block,
      ),
    })),
  };
}

/** Supprime un bloc et tous ses exercices. */
export function removeBlockLocal(
  week: EditorWeek,
  blockId: string,
): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) => {
      const hasBlock = (session.blocks ?? []).some(
        (block) => block.id === blockId,
      );
      if (!hasBlock) return session;
      return {
        ...session,
        blocks: (session.blocks ?? [])
          .filter((block) => block.id !== blockId)
          .map((block, index) => ({ ...block, sort_order: index })),
        session_exercises: normalizeSessionExercises(
          session.session_exercises.filter(
            (exercise) => exercise.block_id !== blockId,
          ),
        ),
      };
    }),
  };
}

export function addExerciseToSessionLocal(
  week: EditorWeek,
  sessionId: string,
  exercise: Exercise,
  beforeExerciseId: string | null = null,
  targetBlockId: string | null = null,
): EditorWeek {
  const isCardio =
    exercise.exercise_kind === "cardio" || exercise.muscle_group === "cardio";
  const newExercise: EditorSessionExercise = {
    id: newLocalId(),
    session_id: sessionId,
    exercise_id: exercise.id,
    sort_order: 0,
    sets_count: isCardio ? 1 : 4,
    target_reps: isCardio ? 500 : 8,
    target_unit: isCardio ? "meters" : "reps",
    target_secondary_reps: null,
    target_weight_kg: null,
    target_percent: null,
    target_rpe: null,
    rest_seconds: isCardio ? 90 : 120,
    tempo: "",
    coach_note: "",
    superset_group_id: null,
    block_id: null,
    intensity_kind: null,
    intensity_value: null,
    target_cadence: null,
    created_at: "",
    updated_at: "",
    exercise,
  };

  return updateSession(week, sessionId, (session) => {
    const exercises = [...session.session_exercises];
    let insertIndex = exercises.length;
    if (beforeExerciseId) {
      const index = exercises.findIndex((item) => item.id === beforeExerciseId);
      if (index >= 0) insertIndex = index;
    }

    let blocks = [...(session.blocks ?? [])];
    let blockId = targetBlockId;
    if (!blockId && beforeExerciseId) {
      const before = exercises.find((item) => item.id === beforeExerciseId);
      blockId = before?.block_id ?? null;
    }
    if (!blockId && blocks.length > 0) {
      const lastBlock = blocks[blocks.length - 1];
      if (lastBlock.block_type === "classic") blockId = lastBlock.id;
    }
    if (!blockId) {
      const block = createLocalBlock(sessionId, blocks.length, "classic");
      blocks = [...blocks, block];
      blockId = block.id;
    }
    newExercise.block_id = blockId;

    exercises.splice(insertIndex, 0, newExercise);
    return {
      ...session,
      blocks,
      session_exercises: normalizeSessionExercises(exercises),
    };
  });
}

export function removeSessionExerciseLocal(
  week: EditorWeek,
  sessionExerciseId: string,
): EditorWeek {
  const located = findExercise(week, sessionExerciseId);
  if (!located) return week;

  const removedGroupId = located.exercise.superset_group_id;
  const removedBlockId = located.exercise.block_id;

  return updateSession(week, located.session.id, (session) => {
    let exercises = session.session_exercises.filter(
      (exercise) => exercise.id !== sessionExerciseId,
    );

    if (removedGroupId) {
      const siblings = exercises.filter(
        (exercise) => exercise.superset_group_id === removedGroupId,
      );
      if (siblings.length === 1) {
        exercises = exercises.map((exercise) =>
          exercise.superset_group_id === removedGroupId
            ? { ...exercise, superset_group_id: null }
            : exercise,
        );
      }
    }

    let blocks = session.blocks ?? [];
    if (removedBlockId) {
      const stillUsed = exercises.some(
        (exercise) => exercise.block_id === removedBlockId,
      );
      if (!stillUsed) {
        blocks = blocks.filter((block) => block.id !== removedBlockId);
      }
    }

    return {
      ...session,
      blocks,
      session_exercises: normalizeSessionExercises(exercises),
    };
  });
}

/** Déplace tous les exercices d’un bloc (et le bloc lui-même). */
export function moveBlockLocal(
  week: EditorWeek,
  memberExerciseId: string,
  targetSessionId: string,
  beforeExerciseId: string | null = null,
): EditorWeek {
  const located = findExercise(week, memberExerciseId);
  if (!located) return week;

  const blockId = located.exercise.block_id;
  if (!blockId) {
    return moveSupersetLocal(
      week,
      memberExerciseId,
      targetSessionId,
      beforeExerciseId,
    );
  }

  const members = located.session.session_exercises.filter(
    (exercise) => exercise.block_id === blockId,
  );
  if (members.length === 0) return week;

  const memberIds = new Set(members.map((item) => item.id));
  if (
    located.session.id === targetSessionId &&
    beforeExerciseId != null &&
    memberIds.has(beforeExerciseId)
  ) {
    return week;
  }

  const sourceBlock = (located.session.blocks ?? []).find(
    (block) => block.id === blockId,
  );
  const moving = members.map((item) => ({
    ...item,
    session_id: targetSessionId,
  }));

  let next = updateSession(week, located.session.id, (session) => ({
    ...session,
    blocks: (session.blocks ?? []).filter((block) => block.id !== blockId),
    session_exercises: normalizeSessionExercises(
      session.session_exercises.filter((exercise) => !memberIds.has(exercise.id)),
    ),
  }));

  next = updateSession(next, targetSessionId, (session) => {
    const exercises = [...session.session_exercises];
    let insertIndex = exercises.length;
    if (beforeExerciseId && !memberIds.has(beforeExerciseId)) {
      const index = exercises.findIndex((item) => item.id === beforeExerciseId);
      if (index >= 0) insertIndex = index;
    }
    exercises.splice(insertIndex, 0, ...moving);

    const blocks = [...(session.blocks ?? [])];
    if (sourceBlock && !blocks.some((block) => block.id === blockId)) {
      let blockInsert = blocks.length;
      if (beforeExerciseId) {
        const before = exercises.find((item) => item.id === beforeExerciseId);
        const beforeBlockIndex = blocks.findIndex(
          (block) => block.id === before?.block_id,
        );
        if (beforeBlockIndex >= 0) blockInsert = beforeBlockIndex;
      }
      blocks.splice(blockInsert, 0, {
        ...sourceBlock,
        session_id: targetSessionId,
      });
    }

    return {
      ...session,
      blocks: blocks.map((block, index) => ({ ...block, sort_order: index })),
      session_exercises: normalizeSessionExercises(exercises),
    };
  });

  return next;
}

export function moveSessionExerciseLocal(
  week: EditorWeek,
  sessionExerciseId: string,
  targetSessionId: string,
  beforeExerciseId: string | null = null,
): EditorWeek {
  const located = findExercise(week, sessionExerciseId);
  if (!located) return week;

  const crossSession = located.session.id !== targetSessionId;
  let moving = { ...located.exercise };
  if (crossSession) {
    moving = { ...moving, superset_group_id: null, session_id: targetSessionId };
  }

  const without = updateSession(week, located.session.id, (session) => ({
    ...session,
    session_exercises: normalizeSessionExercises(
      session.session_exercises.filter((exercise) => exercise.id !== sessionExerciseId),
    ),
  }));

  return updateSession(without, targetSessionId, (session) => {
    const exercises = [...session.session_exercises];
    let insertIndex = exercises.length;
    if (beforeExerciseId && beforeExerciseId !== sessionExerciseId) {
      const index = exercises.findIndex((item) => item.id === beforeExerciseId);
      if (index >= 0) insertIndex = index;
    }
    exercises.splice(insertIndex, 0, moving);
    return {
      ...session,
      session_exercises: normalizeSessionExercises(exercises),
    };
  });
}

/** Déplace tous les exercices d’un même superset, en conservant l’ordre et le groupe. */
export function moveSupersetLocal(
  week: EditorWeek,
  memberExerciseId: string,
  targetSessionId: string,
  beforeExerciseId: string | null = null,
): EditorWeek {
  const located = findExercise(week, memberExerciseId);
  if (!located) return week;

  const groupId = located.exercise.superset_group_id;
  if (!groupId) {
    return moveSessionExerciseLocal(
      week,
      memberExerciseId,
      targetSessionId,
      beforeExerciseId,
    );
  }

  const members = located.session.session_exercises.filter(
    (exercise) => exercise.superset_group_id === groupId,
  );
  if (members.length === 0) return week;

  const memberIds = new Set(members.map((item) => item.id));
  if (
    located.session.id === targetSessionId &&
    beforeExerciseId != null &&
    memberIds.has(beforeExerciseId)
  ) {
    return week;
  }

  const moving = members.map((item) => ({
    ...item,
    session_id: targetSessionId,
  }));

  const without = updateSession(week, located.session.id, (session) => ({
    ...session,
    session_exercises: normalizeSessionExercises(
      session.session_exercises.filter((exercise) => !memberIds.has(exercise.id)),
    ),
  }));

  return updateSession(without, targetSessionId, (session) => {
    const exercises = [...session.session_exercises];
    let insertIndex = exercises.length;
    if (beforeExerciseId && !memberIds.has(beforeExerciseId)) {
      const index = exercises.findIndex((item) => item.id === beforeExerciseId);
      if (index >= 0) insertIndex = index;
    }
    exercises.splice(insertIndex, 0, ...moving);
    return {
      ...session,
      session_exercises: normalizeSessionExercises(exercises),
    };
  });
}

export function linkSupersetWithPreviousLocal(
  week: EditorWeek,
  sessionExerciseId: string,
): EditorWeek {
  const located = findExercise(week, sessionExerciseId);
  if (!located || located.index === 0) return week;

  const previous = located.session.session_exercises[located.index - 1];
  const groupId = previous.superset_group_id ?? newLocalId();
  const idsToUpdate = previous.superset_group_id
    ? [sessionExerciseId]
    : [previous.id, sessionExerciseId];
  const targetBlockId =
    previous.block_id ?? located.exercise.block_id ?? newLocalId();
  const orphanBlockId =
    located.exercise.block_id && located.exercise.block_id !== targetBlockId
      ? located.exercise.block_id
      : null;

  return updateSession(week, located.session.id, (session) => {
    let blocks = [...(session.blocks ?? [])];
    if (!blocks.some((block) => block.id === targetBlockId)) {
      if (previous.block_id) {
        // keep existing
      } else {
        blocks.push({
          ...createLocalBlock(session.id, blocks.length, "classic"),
          id: targetBlockId,
        });
      }
    }

    const exercises = session.session_exercises.map((exercise) =>
      idsToUpdate.includes(exercise.id)
        ? {
            ...exercise,
            superset_group_id: groupId,
            block_id: targetBlockId,
          }
        : exercise,
    );

    if (orphanBlockId) {
      const stillUsed = exercises.some(
        (exercise) => exercise.block_id === orphanBlockId,
      );
      if (!stillUsed) {
        blocks = blocks.filter((block) => block.id !== orphanBlockId);
      }
    }

    return { ...session, blocks, session_exercises: exercises };
  });
}

export function unlinkFromSupersetLocal(
  week: EditorWeek,
  sessionExerciseId: string,
): EditorWeek {
  const located = findExercise(week, sessionExerciseId);
  if (!located?.exercise.superset_group_id && !located?.exercise.block_id) {
    return week;
  }

  const groupId = located.exercise.superset_group_id;
  const oldBlockId = located.exercise.block_id;

  return updateSession(week, located.session.id, (session) => {
    const newBlock = createLocalBlock(
      session.id,
      (session.blocks ?? []).length,
      "classic",
    );
    let exercises = session.session_exercises.map((exercise) =>
      exercise.id === sessionExerciseId
        ? {
            ...exercise,
            superset_group_id: null,
            block_id: newBlock.id,
          }
        : exercise,
    );

    if (groupId) {
      const siblings = exercises.filter(
        (exercise) => exercise.superset_group_id === groupId,
      );
      if (siblings.length === 1) {
        exercises = exercises.map((exercise) =>
          exercise.superset_group_id === groupId
            ? { ...exercise, superset_group_id: null }
            : exercise,
        );
      }
    }

    let blocks = [...(session.blocks ?? []), newBlock];
    if (oldBlockId) {
      const stillUsed = exercises.some(
        (exercise) => exercise.block_id === oldBlockId,
      );
      if (!stillUsed) {
        blocks = blocks.filter((block) => block.id !== oldBlockId);
      }
    }

    return { ...session, blocks, session_exercises: exercises };
  });
}

export type TemplateExerciseForInsert = {
  exercise_id: string;
  exercise: Exercise | null;
  sets_count: number;
  target_reps: number;
  target_unit: TargetUnit;
  target_secondary_reps: number | null;
  target_weight_kg: number | null;
  target_percent: number | null;
  target_rpe: number | null;
  rest_seconds: number | null;
  tempo: string;
  coach_note: string;
  superset_group_id: string | null;
  intensity_kind?: IntensityKind | null;
  intensity_value?: string | null;
  target_cadence?: number | null;
};

/** Insère une copie des exercices d'un template dans une séance (mode block = append, day = replace). */
export function insertTemplateIntoSessionLocal(
  week: EditorWeek,
  sessionId: string,
  templateExercises: TemplateExerciseForInsert[],
  mode: "append" | "replace",
): EditorWeek {
  const groupMap = new Map<string, string>();

  const copied: EditorSessionExercise[] = templateExercises.map((item, index) => {
    let groupId = item.superset_group_id;
    if (groupId) {
      if (!groupMap.has(groupId)) groupMap.set(groupId, newLocalId());
      groupId = groupMap.get(groupId)!;
    }
    return {
      id: newLocalId(),
      session_id: sessionId,
      exercise_id: item.exercise_id,
      sort_order: index,
      sets_count: item.sets_count,
      target_reps: item.target_reps,
      target_unit: item.target_unit ?? "reps",
      target_secondary_reps: item.target_secondary_reps ?? null,
      target_weight_kg: item.target_weight_kg,
      target_percent: item.target_percent,
      target_rpe: item.target_rpe,
      rest_seconds: item.rest_seconds,
      tempo: item.tempo ?? "",
      coach_note: item.coach_note,
      superset_group_id: groupId,
      block_id: null as string | null,
      intensity_kind: item.intensity_kind ?? null,
      intensity_value: item.intensity_value ?? null,
      target_cadence: item.target_cadence ?? null,
      created_at: "",
      updated_at: "",
      exercise: item.exercise,
    };
  });

  return updateSession(week, sessionId, (session) => {
    const base = mode === "replace" ? [] : session.session_exercises;
    const block = createLocalBlock(
      sessionId,
      mode === "replace" ? 0 : (session.blocks?.length ?? 0),
      "classic",
    );
    const withBlock = copied.map((exercise) => ({
      ...exercise,
      block_id: block.id,
    }));
    return {
      ...session,
      blocks:
        mode === "replace"
          ? [block]
          : [...(session.blocks ?? []), block],
      session_exercises: normalizeSessionExercises([...base, ...withBlock]),
    };
  });
}

export type WeekSyncPayload = {
  sessions: Array<{
    id: string;
    weekday: number;
    scheduled_date: string | null;
    title: string;
    session_type: SessionType;
    rest_details: string | null;
    session_exercises: Array<{
      id: string;
      exercise_id: string;
      sort_order: number;
      superset_group_id: string | null;
      block_id: string | null;
      sets_count: number;
      target_reps: number;
      target_unit: TargetUnit;
      target_secondary_reps: number | null;
      target_weight_kg: number | null;
      target_percent: number | null;
      target_rpe: number | null;
      rest_seconds: number | null;
      tempo: string;
      coach_note: string;
      intensity_kind: IntensityKind | null;
      intensity_value: string | null;
      target_cadence: number | null;
    }>;
    blocks?: Array<{
      id: string;
      sort_order: number;
      block_type: BlockType;
      duration_seconds: number | null;
      emom_every_seconds: number | null;
      emom_mode: "same" | "alternate" | null;
      reps_scheme: string | null;
      time_cap_seconds: number | null;
      interval_reps: number | null;
      interval_rest_seconds: number | null;
      interval_rest_type: "active" | "passive" | null;
      exercise_ids: string[];
    }>;
  }>;
};

export function serializeWeekForSync(week: EditorWeek): WeekSyncPayload {
  return {
    sessions: week.sessions.map((session) => ({
      id: session.id,
      weekday: session.weekday,
      scheduled_date: session.scheduled_date,
      title: session.title,
      session_type: session.session_type,
      rest_details: session.rest_details || null,
      session_exercises: session.session_exercises.map((exercise, index) => ({
        id: exercise.id,
        exercise_id: exercise.exercise_id,
        sort_order: index,
        superset_group_id: exercise.superset_group_id,
        block_id: exercise.block_id ?? null,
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
      })),
      blocks: (session.blocks ?? []).map((block, index) => ({
        id: block.id,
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
        exercise_ids: session.session_exercises
          .filter((exercise) => exercise.block_id === block.id)
          .map((exercise) => exercise.id),
      })),
    })),
  };
}
