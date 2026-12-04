"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteExercise,
  updateExercise,
  type ExerciseFormState,
} from "@/lib/actions/exercises";
import {
  DIFFICULTY_LEVEL_LABELS,
  EXERCISE_KIND_LABELS,
  MUSCLE_GROUP_LABELS,
  type DifficultyLevel,
  type ExerciseKind,
} from "@/lib/labels";
import { ExerciseVideoUpload } from "@/components/library/ExerciseVideoUpload";
import { useLoadingActive } from "@/components/layout/LoadingProvider";
import type { Exercise, MuscleGroup } from "@/lib/supabase/models";

const initial: ExerciseFormState = { error: null };

export function EditExerciseForm({ exercise }: { exercise: Exercise }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(updateExercise, initial);
  const [deleting, startDelete] = useTransition();
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [exerciseKind, setExerciseKind] = useState<ExerciseKind>(
    (exercise.exercise_kind as ExerciseKind) ?? "renfo",
  );
  useLoadingActive(pending || deleting);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <section className="min-w-0 rounded-xl border border-ga-border bg-ga-card p-5">
        <h2 className="text-base font-semibold">Vidéo</h2>
        <ExerciseVideoUpload
          key={exercise.id}
          exerciseId={exercise.id}
          currentUrl={exercise.video_url}
        />
      </section>

      <form
        key={exercise.updated_at}
        action={action}
        className="grid min-w-0 gap-3 rounded-xl border border-ga-border bg-ga-card p-5 sm:grid-cols-2"
      >
        <input type="hidden" name="exercise_id" value={exercise.id} />
        <label className="min-w-0 text-sm sm:col-span-2">
          <span className="mb-1.5 block text-ga-muted">Nom</span>
          <input
            name="name"
            required
            defaultValue={exercise.name}
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          />
        </label>
        <label className="min-w-0 text-sm">
          <span className="mb-1.5 block text-ga-muted">Groupe</span>
          <select
            name="muscle_group"
            defaultValue={exercise.muscle_group}
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          >
            {(Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[]).map((group) => (
              <option key={group} value={group}>
                {MUSCLE_GROUP_LABELS[group]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-sm">
          <span className="mb-1.5 block text-ga-muted">Type</span>
          <select
            name="exercise_kind"
            value={exerciseKind}
            onChange={(event) =>
              setExerciseKind(event.target.value as ExerciseKind)
            }
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          >
            {(Object.keys(EXERCISE_KIND_LABELS) as ExerciseKind[]).map((kind) => (
              <option key={kind} value={kind}>
                {EXERCISE_KIND_LABELS[kind]}
              </option>
            ))}
          </select>
        </label>
        <label className="min-w-0 text-sm">
          <span className="mb-1.5 block text-ga-muted">Niveau (variante)</span>
          <select
            name="difficulty_level"
            defaultValue={exercise.difficulty_level ?? ""}
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          >
            <option value="">—</option>
            {(Object.keys(DIFFICULTY_LEVEL_LABELS) as DifficultyLevel[]).map(
              (level) => (
                <option key={level} value={level}>
                  {DIFFICULTY_LEVEL_LABELS[level]}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="min-w-0 text-sm sm:col-span-2">
          <span className="mb-1.5 block text-ga-muted">
            ID groupe variante (uuid partagé entre niveaux)
          </span>
          <input
            name="variant_group_id"
            defaultValue={exercise.variant_group_id ?? ""}
            placeholder="même uuid = famille progressive"
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 font-mono text-sm outline-none focus:border-ga-lime"
          />
        </label>
        <label className="min-w-0 text-sm">
          <span className="mb-1.5 block text-ga-muted">URL vidéo / GIF</span>
          <input
            name="video_url"
            type="url"
            defaultValue={exercise.video_url ?? ""}
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          />
        </label>
        <label className="min-w-0 text-sm sm:col-span-2">
          <span className="mb-1.5 block text-ga-muted">Consignes (une par ligne)</span>
          <textarea
            name="cues"
            rows={4}
            defaultValue={exercise.cues.join("\n")}
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          />
        </label>
        <label className="min-w-0 text-sm sm:col-span-2">
          <span className="mb-1.5 block text-ga-muted">Points de vigilance</span>
          <textarea
            name="vigilance_points"
            rows={3}
            defaultValue={exercise.vigilance_points}
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          />
        </label>
        {exerciseKind !== "cardio" ? (
          <label className="min-w-0 text-sm sm:col-span-2">
            <span className="mb-1.5 block text-ga-muted">
              Formule 1RM estimée (optionnel)
            </span>
            <input
              name="one_rm_formula"
              defaultValue={exercise.one_rm_formula ?? ""}
              placeholder="ex. poids * (1 + reps / 30)"
              className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 font-mono text-sm outline-none focus:border-ga-lime"
            />
            <span className="mt-1.5 block text-xs text-ga-muted">
              Variables : poids (ou weight), reps. Opérateurs : + − * / ( ).
            </span>
          </label>
        ) : null}
        {state.error || deleteError ? (
          <p className="text-sm text-ga-red sm:col-span-2">
            {state.error ?? deleteError}
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button
            type="submit"
            disabled={pending || deleting}
            className="rounded-lg bg-ga-lime px-4 py-2 text-sm font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
          >
            {pending ? "Enregistrement…" : "Enregistrer"}
          </button>
          <button
            type="button"
            disabled={pending || deleting}
            onClick={() => {
              if (!confirm(`Supprimer « ${exercise.name} » ?`)) return;
              setDeleteError(null);
              startDelete(async () => {
                const result = await deleteExercise(exercise.id);
                if (result.error) {
                  setDeleteError(result.error);
                  return;
                }
                router.push("/bibliotheque");
                router.refresh();
              });
            }}
            className="rounded-lg border border-ga-red/40 px-4 py-2 text-sm text-ga-red hover:bg-ga-red/10 disabled:opacity-60"
          >
            {deleting ? "Suppression…" : "Supprimer"}
          </button>
        </div>
      </form>
    </div>
  );
}
