import type { AthleteExercise } from "@/lib/athlete-types";
import { resolveExerciseSets } from "@/lib/athlete-sets";
import type { SessionBlock, SessionBlockLog } from "@/lib/supabase/models";

export type WorkoutGroup =
  | {
      kind: "block";
      block: SessionBlock;
      items: AthleteExercise[];
      blockLog: SessionBlockLog | null;
    }
  | { kind: "single"; item: AthleteExercise }
  | { kind: "superset"; items: AthleteExercise[] };

export function groupWorkoutExercises(
  items: AthleteExercise[],
  blocks: SessionBlock[] = [],
  blockLogs: SessionBlockLog[] = [],
): WorkoutGroup[] {
  const logByBlockId = new Map(
    blockLogs.map((log) => [log.session_block_id, log]),
  );

  if (blocks.length > 0) {
    const orderedBlocks = [...blocks].sort(
      (a, b) => a.sort_order - b.sort_order,
    );
    const used = new Set<string>();
    const groups: WorkoutGroup[] = [];

    for (const block of orderedBlocks) {
      const batch = items.filter((item) => item.block_id === block.id);
      for (const item of batch) used.add(item.id);
      if (batch.length === 0) continue;
      groups.push({
        kind: "block",
        block,
        items: batch,
        blockLog: logByBlockId.get(block.id) ?? null,
      });
    }

    const orphans = items.filter((item) => !used.has(item.id));
    if (orphans.length > 0) {
      groups.push(...groupBySupersetFallback(orphans));
    }
    return groups;
  }

  return groupBySupersetFallback(items);
}

function groupBySupersetFallback(items: AthleteExercise[]): WorkoutGroup[] {
  const groups: WorkoutGroup[] = [];
  let index = 0;

  while (index < items.length) {
    const item = items[index];
    const groupId = item.superset_group_id;

    if (!groupId) {
      groups.push({ kind: "single", item });
      index += 1;
      continue;
    }

    const batch = [item];
    let next = index + 1;
    while (next < items.length && items[next].superset_group_id === groupId) {
      batch.push(items[next]);
      next += 1;
    }
    groups.push({ kind: "superset", items: batch });
    index = next;
  }

  return groups;
}

export function workoutGroupItems(group: WorkoutGroup): AthleteExercise[] {
  if (group.kind === "single") return [group.item];
  return group.items;
}

export function workoutGroupBlock(
  group: WorkoutGroup,
): SessionBlock | null {
  return group.kind === "block" ? group.block : null;
}

export function isExerciseComplete(item: AthleteExercise): boolean {
  if (item.sets_count <= 0) return true;
  return resolveExerciseSets(item).every((set) => set.completed);
}

export function isTimedBlockComplete(
  block: SessionBlock,
  log: SessionBlockLog | null,
): boolean {
  if (!log) return false;
  if (block.block_type === "emom") {
    return log.emom_success_count != null;
  }
  if (block.block_type === "amrap") {
    return log.amrap_rounds != null;
  }
  if (block.block_type === "fortime") {
    return log.fortime_seconds != null || log.fortime_reps_done != null;
  }
  if (block.block_type === "intervals") {
    const splits = Array.isArray(log.interval_splits)
      ? log.interval_splits
      : [];
    return splits.length > 0;
  }
  return false;
}

export function isWorkoutGroupComplete(group: WorkoutGroup): boolean {
  if (group.kind === "block" && group.block.block_type !== "classic") {
    return isTimedBlockComplete(group.block, group.blockLog);
  }
  return workoutGroupItems(group).every(isExerciseComplete);
}

export function firstIncompleteGroupIndex(groups: WorkoutGroup[]): number {
  const index = groups.findIndex((group) => !isWorkoutGroupComplete(group));
  return index === -1 ? 0 : index;
}
