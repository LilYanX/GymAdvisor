import type { BlockType } from "@/lib/labels";
import type { SessionBlock } from "@/lib/supabase/models";

export type IntervalSplit = {
  rep: number;
  time_seconds: number | null;
  pace: string | null;
  completed: boolean;
};

export function emptySessionBlockFields(
  blockType: BlockType = "classic",
): Pick<
  SessionBlock,
  | "block_type"
  | "duration_seconds"
  | "emom_every_seconds"
  | "emom_mode"
  | "reps_scheme"
  | "time_cap_seconds"
  | "interval_reps"
  | "interval_rest_seconds"
  | "interval_rest_type"
> {
  switch (blockType) {
    case "emom":
      return {
        block_type: "emom",
        duration_seconds: 600,
        emom_every_seconds: 60,
        emom_mode: "same",
        reps_scheme: null,
        time_cap_seconds: null,
        interval_reps: null,
        interval_rest_seconds: null,
        interval_rest_type: null,
      };
    case "amrap":
      return {
        block_type: "amrap",
        duration_seconds: 900,
        emom_every_seconds: null,
        emom_mode: null,
        reps_scheme: null,
        time_cap_seconds: null,
        interval_reps: null,
        interval_rest_seconds: null,
        interval_rest_type: null,
      };
    case "fortime":
      return {
        block_type: "fortime",
        duration_seconds: null,
        emom_every_seconds: null,
        emom_mode: null,
        reps_scheme: "21-15-9",
        time_cap_seconds: 900,
        interval_reps: null,
        interval_rest_seconds: null,
        interval_rest_type: null,
      };
    case "intervals":
      return {
        block_type: "intervals",
        duration_seconds: null,
        emom_every_seconds: null,
        emom_mode: null,
        reps_scheme: null,
        time_cap_seconds: null,
        interval_reps: 6,
        interval_rest_seconds: 90,
        interval_rest_type: "passive",
      };
    default:
      return {
        block_type: "classic",
        duration_seconds: null,
        emom_every_seconds: null,
        emom_mode: null,
        reps_scheme: null,
        time_cap_seconds: null,
        interval_reps: null,
        interval_rest_seconds: null,
        interval_rest_type: null,
      };
  }
}

export function hideExerciseSetsRest(blockType: BlockType | string | null | undefined): boolean {
  return blockType === "emom" || blockType === "amrap" || blockType === "fortime";
}

export function formatBlockScore(input: {
  blockType: BlockType | string;
  emomSuccessCount?: number | null;
  emomFailedMinutes?: number[] | null;
  durationSeconds?: number | null;
  amrapRounds?: number | null;
  amrapExtraReps?: number | null;
  fortimeSeconds?: number | null;
  fortimeRepsDone?: number | null;
  intervalSplits?: IntervalSplit[] | null;
}): string | null {
  const type = input.blockType;
  if (type === "emom") {
    const total = Math.max(
      1,
      Math.round((input.durationSeconds ?? 600) / (60)),
    );
    const ok = input.emomSuccessCount ?? 0;
    return `EMOM ${ok}/${total}`;
  }
  if (type === "amrap") {
    const rounds = input.amrapRounds ?? 0;
    const extra = input.amrapExtraReps ?? 0;
    const mins = Math.round((input.durationSeconds ?? 0) / 60);
    return `AMRAP ${mins}' · ${rounds} r${extra > 0 ? ` + ${extra}` : ""}`;
  }
  if (type === "fortime") {
    if (input.fortimeSeconds == null) {
      if (input.fortimeRepsDone != null) {
        return `For Time · cap · ${input.fortimeRepsDone} reps`;
      }
      return null;
    }
    const m = Math.floor(input.fortimeSeconds / 60);
    const s = input.fortimeSeconds % 60;
    return `For Time · ${m}'${String(s).padStart(2, "0")}`;
  }
  if (type === "intervals") {
    const splits = input.intervalSplits ?? [];
    const done = splits.filter((split) => split.completed).length;
    if (splits.length === 0) return null;
    return `Intervalles · ${done}/${splits.length}`;
  }
  return null;
}

export function formatDurationMinutes(seconds: number | null | undefined): string {
  if (seconds == null || seconds <= 0) return "—";
  const m = Math.round(seconds / 60);
  return `${m}'`;
}
