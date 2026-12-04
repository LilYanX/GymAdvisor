import type { AthleteExercise } from "@/lib/athlete-types";
import type { SetLog, TargetUnit } from "@/lib/supabase/models";

/** Quantité à préremplir pour le logging sportif. */
export function loggingRepsForExercise(item: {
  target_reps: number;
  target_unit?: TargetUnit | null;
  target_secondary_reps?: number | null;
}): number | null {
  const unit = item.target_unit ?? "reps";
  if (unit === "meters" || unit === "kilometers" || unit === "calories") {
    return item.target_reps;
  }
  if (unit === "seconds") return item.target_secondary_reps ?? null;
  return item.target_reps;
}

export function resolveExerciseSets(item: AthleteExercise): SetLog[] {
  const byNumber = new Map(item.sets.map((set) => [set.set_number, set]));
  const defaultReps = loggingRepsForExercise(item);
  const isCardio =
    item.exercise?.exercise_kind === "cardio" ||
    item.exercise?.muscle_group === "cardio";

  return Array.from({ length: item.sets_count }, (_, index) => {
    const setNumber = index + 1;
    const existing = byNumber.get(setNumber);
    if (existing) return existing;

    return {
      id: `local-${setNumber}`,
      session_exercise_id: item.id,
      athlete_id: "",
      set_number: setNumber,
      weight_kg: isCardio ? null : item.target_weight_kg,
      reps: defaultReps,
      completed: false,
      created_at: "",
      updated_at: "",
    };
  });
}
