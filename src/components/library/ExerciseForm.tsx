"use client";

import { useActionState, useEffect, useState } from "react";
import {
  createExercise,
  type ExerciseFormState,
} from "@/lib/actions/exercises";
import {
  DIFFICULTY_LEVEL_LABELS,
  EXERCISE_KIND_LABELS,
  MUSCLE_GROUP_LABELS,
  type DifficultyLevel,
  type ExerciseKind,
} from "@/lib/labels";
import { uploadExerciseVideo } from "@/lib/storage/exercise-videos";
import { useLoading } from "@/components/layout/LoadingProvider";
import type { MuscleGroup } from "@/lib/supabase/models";

const initial: ExerciseFormState = { error: null };

export function ExerciseForm() {
  const { setLoading } = useLoading();
  const [state, formAction, pending] = useActionState(createExercise, initial);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [exerciseKind, setExerciseKind] = useState<ExerciseKind>("renfo");

  useEffect(() => {
    if (state.error) setUploading(false);
  }, [state.error]);

  async function handleSubmit(formData: FormData) {
    setLoading(true);
    setUploadError(null);

    try {
      const file = formData.get("video_file");
      if (file instanceof File && file.size > 0) {
        setUploading(true);
        const result = await uploadExerciseVideo(file);
        if ("error" in result) {
          setUploadError(result.error);
          return;
        }
        formData.set("video_url", result.url);
      }

      formData.delete("video_file");
      await formAction(formData);
    } finally {
      setUploading(false);
      setLoading(false);
    }
  }

  const busy = pending || uploading;

  return (
    <form
      action={handleSubmit}
      className="grid min-w-0 gap-3 rounded-xl border border-ga-border bg-ga-card p-5 sm:grid-cols-2 xl:grid-cols-3"
    >
      <label className="min-w-0 text-sm sm:col-span-2 xl:col-span-1">
        <span className="mb-1.5 block text-ga-muted">Nom</span>
        <input
          name="name"
          required
          placeholder="Squat arrière"
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
        />
      </label>
      <label className="min-w-0 text-sm">
        <span className="mb-1.5 block text-ga-muted">Groupe</span>
        <select
          name="muscle_group"
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          defaultValue="jambe"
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
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          value={exerciseKind}
          onChange={(event) =>
            setExerciseKind(event.target.value as ExerciseKind)
          }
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
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
          defaultValue=""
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
      <label className="min-w-0 text-sm">
        <span className="mb-1.5 block text-ga-muted">
          ID groupe variante (uuid partagé)
        </span>
        <input
          name="variant_group_id"
          placeholder="laisser vide si aucun"
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 font-mono text-sm outline-none focus:border-ga-lime"
        />
      </label>
      <label className="min-w-0 text-sm sm:col-span-2 xl:col-span-3">
        <span className="mb-1.5 block text-ga-muted">
          Vidéo MP4 depuis ton appareil
        </span>
        <input
          name="video_file"
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,.m4v"
          disabled={busy}
          onChange={(event) =>
            setFileName(event.target.files?.[0]?.name ?? null)
          }
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-ga-lime file:px-3 file:py-1 file:text-sm file:font-semibold file:text-black"
        />
        <span className="mt-1.5 block text-xs text-ga-muted">
          MP4, jusqu’à 50 Mo
          {fileName ? ` · ${fileName}` : ""}
        </span>
      </label>
      <label className="min-w-0 text-sm sm:col-span-2 xl:col-span-1">
        <span className="mb-1.5 block text-ga-muted">
          Ou URL (YouTube, GIF, lien)
        </span>
        <input
          name="video_url"
          type="url"
          placeholder="https://"
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
        />
      </label>
      <label className="min-w-0 text-sm sm:col-span-2">
        <span className="mb-1.5 block text-ga-muted">
          Consignes (une par ligne)
        </span>
        <textarea
          name="cues"
          rows={3}
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
        />
      </label>
      <label className="min-w-0 text-sm sm:col-span-2">
        <span className="mb-1.5 block text-ga-muted">Points de vigilance</span>
        <textarea
          name="vigilance_points"
          rows={2}
          className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 outline-none focus:border-ga-lime"
        />
      </label>
      {exerciseKind !== "cardio" ? (
        <label className="min-w-0 text-sm sm:col-span-2 xl:col-span-3">
          <span className="mb-1.5 block text-ga-muted">
            Formule 1RM estimée (optionnel)
          </span>
          <input
            name="one_rm_formula"
            placeholder="ex. poids * (1 + reps / 30)"
            className="w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 font-mono text-sm outline-none focus:border-ga-lime"
          />
          <span className="mt-1.5 block text-xs text-ga-muted">
            Variables : poids (ou weight), reps. Opérateurs : + − * / ( ).
          </span>
        </label>
      ) : null}
      {uploadError || state.error ? (
        <p className="text-sm text-ga-red sm:col-span-2 xl:col-span-3">
          {uploadError ?? state.error}
        </p>
      ) : null}
      <div className="sm:col-span-2 xl:col-span-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-ga-lime px-4 py-2 text-sm font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
        >
          {uploading
            ? "Envoi de la vidéo…"
            : pending
              ? "Ajout…"
              : "Ajouter à la bibliothèque"}
        </button>
      </div>
    </form>
  );
}
