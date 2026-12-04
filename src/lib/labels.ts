import type { MuscleGroup, SessionType, TargetUnit } from "@/lib/supabase/models";

export const TARGET_UNIT_LABELS: Record<TargetUnit, string> = {
  reps: "Reps",
  meters: "Mètres",
  seconds: "Secondes",
  minutes: "Minutes",
  respirations: "Respirations",
  calories: "Calories",
  kilometers: "Kilomètres",
};

export function formatPrescriptionQuantity(
  setsCount: number,
  quantity: number,
  unit: TargetUnit,
  secondaryReps: number | null,
): string {
  const quantityLabel =
    unit === "meters"
      ? `${quantity} m`
      : unit === "kilometers"
        ? `${quantity} km`
        : unit === "calories"
          ? `${quantity} cal`
          : unit === "seconds"
            ? `${quantity} s`
            : unit === "minutes"
              ? `${quantity} min`
              : unit === "respirations"
                ? `${quantity} resp.`
                : `${quantity}`;
  const base = `${setsCount} × ${quantityLabel}`;
  if (unit === "seconds" && secondaryReps != null) {
    return `${base} · ${secondaryReps} reps`;
  }
  return base;
}

export function quantityUnitShort(unit: TargetUnit): string {
  switch (unit) {
    case "meters":
      return "m";
    case "kilometers":
      return "km";
    case "calories":
      return "cal";
    case "seconds":
      return "s";
    case "minutes":
      return "min";
    case "respirations":
      return "resp.";
    default:
      return "reps";
  }
}

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  jambe: "Jambe",
  push: "Push",
  pull: "Pull",
  core: "Core",
  cardio: "Cardio / Ergo",
  mobilite: "Mobilité",
  balistique: "Balistique",
  pliometrie: "Pliométrie",
  etirement: "Étirement",
  objectif: "Objectif",
};

export type DifficultyLevel = "basique" | "intermediaire" | "avance";

export const DIFFICULTY_LEVEL_LABELS: Record<DifficultyLevel, string> = {
  basique: "Basique",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export type ExerciseKind = "renfo" | "cardio";

export const EXERCISE_KIND_LABELS: Record<ExerciseKind, string> = {
  renfo: "Renfo",
  cardio: "Cardio",
};

export type IntensityKind =
  | "allure"
  | "vitesse"
  | "watts"
  | "pct_vma"
  | "zone_fc"
  | "cadence";

export const INTENSITY_KIND_LABELS: Record<IntensityKind, string> = {
  allure: "Allure",
  vitesse: "Vitesse",
  watts: "Watts",
  pct_vma: "% VMA",
  zone_fc: "Zone FC",
  cadence: "Cadence",
};

export type BlockType = "classic" | "emom" | "amrap" | "fortime" | "intervals";

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  classic: "Classique / Superset",
  emom: "EMOM",
  amrap: "AMRAP",
  fortime: "For Time",
  intervals: "Intervalles",
};

export function formatIntensity(
  kind: IntensityKind | null | undefined,
  value: string | null | undefined,
): string | null {
  if (!kind || !value?.trim()) return null;
  const label = INTENSITY_KIND_LABELS[kind];
  const v = value.trim();
  if (kind === "allure") return `${v}`;
  if (kind === "vitesse") return `${v} km/h`;
  if (kind === "watts") return `${v} W`;
  if (kind === "pct_vma") return `${v} % VMA`;
  if (kind === "zone_fc") return v.toUpperCase().startsWith("Z") ? v : `Z${v}`;
  if (kind === "cadence") return `${v} rpm`;
  return `${label} ${v}`;
}

export const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  workout: "Séance",
  rest: "Repos",
  optional: "Optionnel",
};

export const WEEKDAYS = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 7, label: "Dimanche" },
] as const;

export const WEEKDAY_SHORT = ["L", "M", "M", "J", "V", "S", "D"] as const;

export function weekdayShort(weekday: number): string {
  return WEEKDAY_SHORT[weekday - 1] ?? "?";
}

export function weekdayLabel(weekday: number): string {
  return WEEKDAYS.find((day) => day.value === weekday)?.label ?? `Jour ${weekday}`;
}

export function formatRest(seconds: number | null | undefined): string {
  if (seconds == null || seconds <= 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m}'`;
  return `${m}'${String(s).padStart(2, "0")}`;
}
