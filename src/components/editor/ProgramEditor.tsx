"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type DragEvent, type WheelEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  EditorData,
  EditorSession,
  EditorSessionBlock,
  EditorSessionExercise,
  EditorWeek,
} from "@/lib/editor-types";
import {
  addBlockToSessionLocal,
  addExerciseToSessionLocal,
  addSessionLocal,
  copySessionLocal,
  deleteSessionLocal,
  ensureWeekBlocks,
  insertTemplateIntoSessionLocal,
  linkSupersetWithPreviousLocal,
  moveBlockLocal,
  moveSessionExerciseLocal,
  removeBlockLocal,
  remapSessionIds,
  removeSessionExerciseLocal,
  serializeWeekForSync,
  unlinkFromSupersetLocal,
  updateBlockLocal,
} from "@/lib/editor-draft";
import {
  copyProgramWeek,
  ensureDraftWeek,
  publishWeek,
  syncWeekDraft,
} from "@/lib/actions/program";
import type { SavedTemplate } from "@/components/editor/SubProgramEditor";
import {
  BLOCK_TYPE_LABELS,
  formatIntensity,
  formatPrescriptionQuantity,
  formatRest,
  INTENSITY_KIND_LABELS,
  TARGET_UNIT_LABELS,
  WEEKDAYS,
  weekdayLabel,
  type BlockType,
  type IntensityKind,
} from "@/lib/labels";
import {
  emptySessionBlockFields,
  hideExerciseSetsRest,
} from "@/lib/session-blocks";
import type { SessionType, TargetUnit } from "@/lib/supabase/models";
import {
  percentOfOneRm,
  weightFromPercentOneRm,
} from "@/lib/one-rm-formula";
import { IconCopy, IconPlus, IconTrash } from "@/components/icons";
import { ExerciseMedia } from "@/components/media/ExerciseMedia";
import { useLoading } from "@/components/layout/LoadingProvider";
import { SessionDatePicker } from "@/components/editor/SessionDatePicker";
import { PreviousWeekPerfPanel } from "@/components/editor/PreviousWeekPerfPanel";
import { isoWeekday } from "@/lib/dates";
import { useI18n } from "@/lib/i18n/context";
import type { Dictionary } from "@/lib/i18n/dictionaries";

type ExerciseGroup =
  | {
      kind: "block";
      block: EditorSessionBlock;
      items: EditorSessionExercise[];
      startIndex: number;
    }
  | { kind: "single"; item: EditorSessionExercise; index: number }
  | { kind: "superset"; items: EditorSessionExercise[]; startIndex: number };

function groupExercises(session: EditorSession): ExerciseGroup[] {
  const items = session.session_exercises;
  const blocks = session.blocks ?? [];
  if (blocks.length > 0) {
    const ordered = [...blocks].sort((a, b) => a.sort_order - b.sort_order);
    const used = new Set<string>();
    const groups: ExerciseGroup[] = [];
    for (const block of ordered) {
      const batch: EditorSessionExercise[] = [];
      let startIndex = -1;
      items.forEach((item, index) => {
        if (item.block_id === block.id) {
          if (startIndex < 0) startIndex = index;
          batch.push(item);
          used.add(item.id);
        }
      });
      if (batch.length === 0) {
        groups.push({ kind: "block", block, items: [], startIndex: items.length });
        continue;
      }
      groups.push({
        kind: "block",
        block,
        items: batch,
        startIndex,
      });
    }
    // Orphelins (sans block_id) : fallback superset
    const orphans = items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !used.has(item.id));
    if (orphans.length > 0) {
      let i = 0;
      while (i < orphans.length) {
        const { item, index } = orphans[i];
        const groupId = item.superset_group_id;
        if (!groupId) {
          groups.push({ kind: "single", item, index });
          i += 1;
          continue;
        }
        const batch = [item];
        let next = i + 1;
        while (
          next < orphans.length &&
          orphans[next].item.superset_group_id === groupId
        ) {
          batch.push(orphans[next].item);
          next += 1;
        }
        groups.push({ kind: "superset", items: batch, startIndex: index });
        i = next;
      }
    }
    return groups;
  }

  const groups: ExerciseGroup[] = [];
  let index = 0;
  while (index < items.length) {
    const item = items[index];
    const groupId = item.superset_group_id;
    if (!groupId) {
      groups.push({ kind: "single", item, index });
      index += 1;
      continue;
    }
    const batch = [item];
    let next = index + 1;
    while (next < items.length && items[next].superset_group_id === groupId) {
      batch.push(items[next]);
      next += 1;
    }
    groups.push({ kind: "superset", items: batch, startIndex: index });
    index = next;
  }
  return groups;
}

const LIBRARY_DRAG = "application/x-gymadvisor-library-exercise";
const SESSION_DRAG = "application/x-gymadvisor-session-exercise";
const SESSION_BLOCK_DRAG = "application/x-gymadvisor-session-block";

type DropTarget = {
  sessionId: string;
  beforeExerciseId: string | null;
};

function scrollContainerOnWheel(
  container: HTMLDivElement | null,
  event: WheelEvent,
) {
  if (!container || container.scrollHeight <= container.clientHeight) return;
  const { deltaY } = event;
  const atTop = container.scrollTop <= 0;
  const atBottom =
    container.scrollTop + container.clientHeight >= container.scrollHeight - 1;
  if ((deltaY < 0 && atTop) || (deltaY > 0 && atBottom)) return;
  container.scrollTop += deltaY;
  event.preventDefault();
  event.stopPropagation();
}

function groupLeadId(group: ExerciseGroup): string | null {
  if (group.kind === "single") return group.item.id;
  if (group.items.length > 0) return group.items[0].id;
  return null;
}

function patchExerciseInWeek(
  week: EditorWeek,
  exerciseId: string,
  patch: Partial<EditorSessionExercise>,
): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) => ({
      ...session,
      session_exercises: session.session_exercises.map((exercise) =>
        exercise.id === exerciseId ? { ...exercise, ...patch } : exercise,
      ),
    })),
  };
}

function patchSessionInWeek(
  week: EditorWeek,
  sessionId: string,
  patch: Partial<EditorSession>,
): EditorWeek {
  return {
    ...week,
    sessions: week.sessions.map((session) =>
      session.id === sessionId ? { ...session, ...patch } : session,
    ),
  };
}

function editorWeekStatusLabel(
  week: EditorWeek,
  dirty: boolean,
  t: Dictionary,
): string {
  if (dirty) return t.common.unsavedChanges;
  if (week.status === "published") return t.editor.publishedStatus;
  return t.editor.draftStatus;
}

export function ProgramEditor({
  data,
  templates = [],
}: {
  data: EditorData;
  templates?: SavedTemplate[];
}) {
  const router = useRouter();
  const { setLoading } = useLoading();
  const { t } = useI18n();
  const localizedWeekdays = WEEKDAYS.map((day, index) => ({
    ...day,
    label: t.labels.weekdays[index] ?? day.label,
  }));
  const localizedWeekdayLabel = (weekday: number) =>
    localizedWeekdays.find((day) => day.value === weekday)?.label ??
    weekdayLabel(weekday);
  const [creatingWeek, startCreateWeek] = useTransition();
  const [publishing, setPublishing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    data.week?.sessions[0]?.id ?? null,
  );
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [targetBlockId, setTargetBlockId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [dragOverSessionId, setDragOverSessionId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null);
  const [draftWeek, setDraftWeek] = useState<EditorWeek | null>(data.week);
  const [dirty, setDirty] = useState(false);
  const [insertSessionId, setInsertSessionId] = useState<string | null>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyDaySessionId, setCopyDaySessionId] = useState<string | null>(null);
  const [sourceWeek, setSourceWeek] = useState<number | "">("");
  const [copying, startCopy] = useTransition();
  const [prevPerfOpen, setPrevPerfOpen] = useState(true);
  const libraryScrollRef = useRef<HTMLDivElement>(null);
  const sessionScrollRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const week = data.week;
  const editorWeek = draftWeek ?? week;
  const sourceWeekOptions = data.availableWeeks.filter(
    (weekNumber) => weekNumber !== data.weekNumber,
  );

  useEffect(() => {
    // Recrée des blocs classic si des exos n’ont pas de block_id
    // (ex. semaine copiée avant la feature blocs).
    setDraftWeek(week ? ensureWeekBlocks(week) : null);
    setDirty(false);
    setCopyOpen(false);
    setCopyDaySessionId(null);
    setSourceWeek("");
    // updated_at change après copie / refresh serveur (même week.id).
  }, [data.weekNumber, data.athlete.id, week?.id, week?.updated_at]);

  useEffect(() => {
    const ids = editorWeek?.sessions.map((session) => session.id) ?? [];
    if (selectedSessionId && ids.includes(selectedSessionId)) return;
    setSelectedSessionId(ids[0] ?? null);
  }, [editorWeek, selectedSessionId]);

  const usedDays = new Set(editorWeek?.sessions.map((session) => session.weekday) ?? []);
  const freeDays = localizedWeekdays.filter((day) => !usedDays.has(day.value));

  const filteredExercises = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return data.exercises;
    return data.exercises.filter((exercise) =>
      exercise.name.toLowerCase().includes(needle),
    );
  }, [data.exercises, query]);

  function patchExercise(
    exerciseId: string,
    patch: Partial<EditorSessionExercise>,
  ) {
    setDraftWeek((current) => {
      if (!current) return current;
      return patchExerciseInWeek(current, exerciseId, patch);
    });
    setDirty(true);
  }

  function patchBlock(blockId: string, patch: Partial<EditorSessionBlock>) {
    setDraftWeek((current) => {
      if (!current) return current;
      return updateBlockLocal(current, blockId, patch);
    });
    setDirty(true);
  }

  function patchSession(sessionId: string, patch: Partial<EditorSession>) {
    setDraftWeek((current) => {
      if (!current) return current;
      return patchSessionInWeek(current, sessionId, patch);
    });
    setDirty(true);
  }

  function setSessionDate(sessionId: string, date: string) {
    setDraftWeek((current) => {
      if (!current) return current;
      const session = current.sessions.find((item) => item.id === sessionId);
      if (!session) return current;
      const nextWeekday = isoWeekday(date);
      const conflict = current.sessions.some(
        (item) => item.id !== sessionId && item.weekday === nextWeekday,
      );
      return patchSessionInWeek(current, sessionId, {
        scheduled_date: date,
        weekday: conflict ? session.weekday : nextWeekday,
        sort_order: conflict ? session.sort_order : nextWeekday,
      });
    });
    setDirty(true);
  }

  function applyWeek(nextWeek: EditorWeek) {
    setDraftWeek(nextWeek);
    setDirty(true);
    setError(null);
  }

  function applySyncedIds(
    base: EditorWeek,
    sessionIdMap: Record<string, string> | undefined,
  ): EditorWeek {
    if (!sessionIdMap || Object.keys(sessionIdMap).length === 0) return base;
    return remapSessionIds(base, sessionIdMap);
  }

  function saveDraft() {
    const currentWeek = draftWeek ?? week;
    if (!currentWeek) return;

    setError(null);
    setSavingDraft(true);
    setLoading(true);
    void (async () => {
      try {
        const synced = await syncWeekDraft(
          currentWeek.id,
          serializeWeekForSync(currentWeek),
        );
        if (synced.sessionIdMap) {
          setDraftWeek((current) =>
            current
              ? applySyncedIds(
                  { ...current, status: "draft" },
                  synced.sessionIdMap,
                )
              : current,
          );
        }
        if (synced.error) {
          setError(synced.error);
          return;
        }
        setDirty(false);
        setDraftWeek((current) =>
          current ? { ...current, status: "draft" } : current,
        );
        router.refresh();
      } finally {
        setSavingDraft(false);
        setLoading(false);
      }
    })();
  }

  function publish() {
    const currentWeek = draftWeek ?? week;
    if (!currentWeek) return;

    setError(null);
    setPublishing(true);
    setLoading(true);
    void (async () => {
      try {
        const synced = await syncWeekDraft(
          currentWeek.id,
          serializeWeekForSync(currentWeek),
        );
        const weekAfterSync = applySyncedIds(currentWeek, synced.sessionIdMap);
        if (synced.sessionIdMap) {
          setDraftWeek({ ...weekAfterSync, status: "draft" });
        }
        if (synced.error) {
          setError(synced.error);
          return;
        }

        const published = await publishWeek(weekAfterSync.id);
        if (published.error) {
          setError(published.error);
          return;
        }

        setDirty(false);
        setDraftWeek((current) =>
          current ? { ...current, status: "published" } : current,
        );
        router.refresh();
      } finally {
        setPublishing(false);
        setLoading(false);
      }
    })();
  }

  function handleDropAt(
    sessionId: string,
    beforeExerciseId: string | null,
    event: DragEvent<HTMLElement>,
  ) {
    event.preventDefault();
    event.stopPropagation();
    setDragOverSessionId(null);
    setDropTarget(null);

    const libraryExerciseId = event.dataTransfer.getData(LIBRARY_DRAG);
    const sessionBlockId = event.dataTransfer.getData(SESSION_BLOCK_DRAG);
    const sessionExerciseId = event.dataTransfer.getData(SESSION_DRAG);

    if (libraryExerciseId) {
      const currentWeek = draftWeek ?? week;
      const exercise = data.exercises.find((item) => item.id === libraryExerciseId);
      if (!currentWeek || !exercise) return;
      applyWeek(
        addExerciseToSessionLocal(
          currentWeek,
          sessionId,
          exercise,
          beforeExerciseId,
        ),
      );
      return;
    }
    if (sessionBlockId) {
      const currentWeek = draftWeek ?? week;
      if (!currentWeek) return;
      applyWeek(
        moveBlockLocal(
          currentWeek,
          sessionBlockId,
          sessionId,
          beforeExerciseId,
        ),
      );
      return;
    }
    if (sessionExerciseId) {
      const currentWeek = draftWeek ?? week;
      if (!currentWeek) return;
      applyWeek(
        moveSessionExerciseLocal(
          currentWeek,
          sessionExerciseId,
          sessionId,
          beforeExerciseId,
        ),
      );
    }
  }

  function bindDropZone(sessionId: string, beforeExerciseId: string | null) {
    return {
      active:
        dropTarget?.sessionId === sessionId &&
        dropTarget.beforeExerciseId === beforeExerciseId,
      onDragOver: (event: DragEvent<HTMLDivElement>) => {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        setDragOverSessionId(sessionId);
        setDropTarget({ sessionId, beforeExerciseId });
      },
      onDragLeave: () => {
        setDropTarget((current) =>
          current?.sessionId === sessionId &&
          current.beforeExerciseId === beforeExerciseId
            ? null
            : current,
        );
      },
      onDrop: (event: DragEvent<HTMLDivElement>) => {
        handleDropAt(sessionId, beforeExerciseId, event);
      },
    };
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-4 border-b border-ga-border px-6 py-4">
        <div>
          <h1 className="text-xl font-semibold">
            {t.editor.week} {data.weekNumber} - {data.athlete.first_name}
          </h1>
          <p className="mt-1 text-sm text-ga-muted">
            {editorWeek
              ? editorWeekStatusLabel(editorWeek, dirty, t)
              : t.editor.weekMissing}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              type="button"
              disabled={sourceWeekOptions.length === 0 || copying}
              aria-label="Copier une semaine existante"
              title={
                sourceWeekOptions.length === 0
                  ? "Aucune autre semaine à copier"
                  : "Copier une semaine existante"
              }
              onClick={() => {
                setError(null);
                setCopyOpen((current) => !current);
                if (sourceWeek === "" && sourceWeekOptions.length > 0) {
                  setSourceWeek(sourceWeekOptions[sourceWeekOptions.length - 1]);
                }
              }}
              className="inline-flex items-center justify-center rounded-lg bg-ga-elevated p-2 text-ga-muted hover:text-ga-fg disabled:cursor-not-allowed disabled:opacity-40"
            >
              <IconCopy className="h-4 w-4" />
            </button>
            {copyOpen ? (
              <div className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-ga-border bg-ga-card p-3 shadow-lg">
                <p className="text-xs text-ga-muted">
                  Remplace le contenu de la semaine {data.weekNumber} par une
                  copie d’une semaine déjà créée.
                </p>
                <label className="mt-3 block text-xs text-ga-muted">
                  Semaine source
                  <select
                    value={sourceWeek === "" ? "" : String(sourceWeek)}
                    onChange={(event) =>
                      setSourceWeek(
                        event.target.value === ""
                          ? ""
                          : Number(event.target.value),
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-ga-border bg-ga-elevated px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
                  >
                    <option value="" disabled>
                      Choisir…
                    </option>
                    {sourceWeekOptions.map((weekNumber) => (
                      <option key={weekNumber} value={weekNumber}>
                        Semaine {weekNumber}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCopyOpen(false)}
                    className="flex-1 rounded-lg border border-ga-border px-2 py-1.5 text-xs text-ga-muted hover:text-ga-fg"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    disabled={sourceWeek === "" || copying}
                    onClick={() => {
                      if (sourceWeek === "") return;
                      const hasContent =
                        (editorWeek?.sessions.length ?? 0) > 0;
                      if (
                        hasContent &&
                        !window.confirm(
                          `Remplacer le contenu de la semaine ${data.weekNumber} par la semaine ${sourceWeek} ?`,
                        )
                      ) {
                        return;
                      }
                      setError(null);
                      setLoading(true);
                      startCopy(async () => {
                        const result = await copyProgramWeek({
                          athleteId: data.athlete.id,
                          sourceWeekNumber: sourceWeek,
                          targetWeekNumber: data.weekNumber,
                        });
                        setLoading(false);
                        if (result.error) {
                          setError(result.error);
                          return;
                        }
                        // Lâche le brouillon local vide pour afficher les
                        // données serveur dès le refresh (même week.id).
                        setDraftWeek(null);
                        setDirty(false);
                        setCopyOpen(false);
                        router.refresh();
                      });
                    }}
                    className="flex-1 rounded-lg bg-ga-lime px-2 py-1.5 text-xs font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
                  >
                    {copying ? "Copie…" : "Copier"}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
          {data.weekNumber > 1 ? (
            <button
              type="button"
              onClick={() => setPrevPerfOpen((current) => !current)}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                prevPerfOpen
                  ? "bg-ga-lime/15 text-ga-lime"
                  : "bg-ga-elevated text-ga-muted hover:text-ga-fg"
              }`}
              title="Résumé réalisé semaine précédente"
            >
              Réalisé S{data.weekNumber - 1}
            </button>
          ) : null}
          <Link
            href={`/editeur?athlete=${data.athlete.id}&week=${Math.max(1, data.weekNumber - 1)}`}
            className="rounded-lg bg-ga-elevated px-3 py-1.5 text-sm text-ga-muted hover:text-ga-fg"
          >
            ←
          </Link>
          <Link
            href={`/editeur?athlete=${data.athlete.id}&week=${data.weekNumber + 1}`}
            className="rounded-lg bg-ga-elevated px-3 py-1.5 text-sm text-ga-muted hover:text-ga-fg"
          >
            →
          </Link>
        </div>
      </header>

      {!week ? (
        <div className="flex flex-1 items-center justify-center p-10">
          <button
            type="button"
            disabled={creatingWeek}
            onClick={() => {
              setError(null);
              startCreateWeek(async () => {
                const result = await ensureDraftWeek(
                  data.athlete.id,
                  data.weekNumber,
                );
                if (result.error) setError(result.error);
                else router.refresh();
              });
            }}
            className="rounded-lg bg-ga-lime px-4 py-2 text-sm font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
          >
            Créer la semaine {data.weekNumber}
          </button>
        </div>
      ) : editorWeek ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside
            className="flex w-64 shrink-0 flex-col border-r border-ga-border bg-ga-panel md:w-72 lg:w-80 xl:w-[26rem] 2xl:w-[30rem]"
            onWheel={(event) => scrollContainerOnWheel(libraryScrollRef.current, event)}
          >
            <div className="shrink-0 border-b border-ga-border p-4">
              <p className="text-sm font-medium">{t.editor.library}</p>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.editor.searchExercise}
                className="mt-3 w-full rounded-lg border border-ga-border bg-ga-elevated px-3 py-2 text-sm outline-none focus:border-ga-lime"
              />
            </div>
            <div
              ref={libraryScrollRef}
              className="ga-scrollbar-hidden min-h-0 flex-1 overflow-y-auto p-3"
            >
              {filteredExercises.length === 0 ? (
                <p className="px-1 text-sm text-ga-muted">
                  {query.trim()
                    ? "Aucun exercice trouvé."
                    : "Aucun exercice dans la bibliothèque."}{" "}
                  Ajoutes-en dans{" "}
                  <Link href="/bibliotheque" className="text-ga-lime hover:underline">
                    Bibliothèque
                  </Link>
                  .
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredExercises.map((exercise) => (
                    <button
                      key={exercise.id}
                      type="button"
                      draggable={!publishing}
                      disabled={publishing}
                      title="Glisser-déposer sur un jour ou cliquer pour ajouter au jour sélectionné"
                      onDragStart={(event) => {
                        event.dataTransfer.setData(LIBRARY_DRAG, exercise.id);
                        event.dataTransfer.effectAllowed = "copyMove";
                      }}
                      onDragEnd={() => {
                        setDragOverSessionId(null);
                        setDropTarget(null);
                      }}
                      onClick={() => {
                        if (!selectedSessionId) return;
                        const currentWeek = draftWeek ?? week;
                        if (!currentWeek) return;
                        setDropTarget(null);
                        setDragOverSessionId(null);
                        applyWeek(
                          addExerciseToSessionLocal(
                            currentWeek,
                            selectedSessionId,
                            exercise,
                            null,
                            targetBlockId,
                          ),
                        );
                        setTargetBlockId(null);
                      }}
                      className="cursor-grab rounded-lg border border-ga-border bg-ga-card p-2 text-left hover:border-ga-lime active:cursor-grabbing disabled:opacity-50"
                    >
                      <div className="mb-1.5 overflow-hidden rounded-md bg-ga-elevated">
                        <ExerciseMedia
                          url={exercise.video_url}
                          name={exercise.name}
                          className="h-10 w-full"
                          controls={false}
                          playing={false}
                        />
                      </div>
                      <p className="line-clamp-2 text-xs font-medium leading-snug">
                        {exercise.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ga-muted">
                        {t.labels.muscleGroups[exercise.muscle_group]}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>

          <div className="ga-scrollbar-hidden min-h-0 min-w-0 flex-1 overflow-x-auto p-5">
            <div className="flex h-full min-h-0 items-stretch gap-4">
              {editorWeek.sessions.map((session) => (
                <section
                  key={session.id}
                  className={`flex h-full max-h-full w-72 shrink-0 flex-col rounded-xl border bg-ga-card transition-shadow ${
                    selectedSessionId === session.id
                      ? "border-ga-lime"
                      : "border-ga-border"
                  } ${
                    dragOverSessionId === session.id
                      ? "ring-2 ring-ga-lime/50"
                      : ""
                  }`}
                  onWheel={(event) =>
                    scrollContainerOnWheel(
                      sessionScrollRefs.current.get(session.id) ?? null,
                      event,
                    )
                  }
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverSessionId(session.id);
                  }}
                  onDragLeave={(event) => {
                    if (event.currentTarget.contains(event.relatedTarget as Node)) {
                      return;
                    }
                    setDragOverSessionId((current) =>
                      current === session.id ? null : current,
                    );
                  }}
                  onDrop={(event) => handleDropAt(session.id, null, event)}
                >
                  <div className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSessionId(session.id)}
                    className="w-full px-4 pt-4 text-left"
                  >
                    <p className="text-xs text-ga-muted">
                      {localizedWeekdayLabel(session.weekday)}
                    </p>
                  </button>
                  <div className="flex items-start gap-2 px-4 pb-3">
                    <input
                      value={session.title}
                      onChange={(event) =>
                        patchSession(session.id, { title: event.target.value })
                      }
                      className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none"
                    />
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        disabled={publishing || freeDays.length === 0}
                        onClick={() =>
                          setCopyDaySessionId((current) =>
                            current === session.id ? null : session.id,
                          )
                        }
                        className="text-ga-muted hover:text-ga-fg disabled:opacity-40"
                        title={
                          freeDays.length === 0
                            ? "Aucun jour libre"
                            : "Copier vers…"
                        }
                      >
                        <IconCopy className="h-4 w-4" />
                      </button>
                      {copyDaySessionId === session.id && freeDays.length > 0 ? (
                        <div className="absolute right-0 z-20 mt-1 w-44 rounded-lg border border-ga-border bg-ga-card p-2 shadow-lg">
                          <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wide text-ga-muted">
                            Copier vers…
                          </p>
                          {freeDays.map((day) => (
                            <button
                              key={day.value}
                              type="button"
                              onClick={() => {
                                const currentWeek = draftWeek ?? week;
                                if (!currentWeek) return;
                                const nextWeek = copySessionLocal(
                                  currentWeek,
                                  session.id,
                                  day.value,
                                );
                                applyWeek(nextWeek);
                                setCopyDaySessionId(null);
                                const created = nextWeek.sessions.find(
                                  (s) => s.weekday === day.value,
                                );
                                if (created) setSelectedSessionId(created.id);
                              }}
                              className="block w-full rounded-md px-2 py-1.5 text-left text-xs hover:bg-ga-elevated"
                            >
                              {day.label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const currentWeek = draftWeek ?? week;
                        if (!currentWeek) return;
                        applyWeek(deleteSessionLocal(currentWeek, session.id));
                        if (selectedSessionId === session.id) {
                          setSelectedSessionId(null);
                        }
                      }}
                      className="text-ga-muted hover:text-ga-red"
                      title="Supprimer le jour"
                    >
                      <IconTrash className="h-4 w-4" />
                    </button>
                  </div>
                  <select
                    value={session.session_type}
                    onChange={(event) =>
                      patchSession(session.id, {
                        session_type: event.target.value as SessionType,
                      })
                    }
                    className="mx-4 mb-2 w-[calc(100%-2rem)] rounded-md border border-ga-border bg-ga-elevated px-2 py-1 text-xs"
                  >
                    {(Object.keys(t.labels.sessionTypes) as SessionType[]).map(
                      (type) => (
                        <option key={type} value={type}>
                          {t.labels.sessionTypes[type]}
                        </option>
                      ),
                    )}
                  </select>
                  <SessionDatePicker
                    value={session.scheduled_date}
                    onChange={(date) => setSessionDate(session.id, date)}
                  />
                  </div>
                  <div
                    ref={(node) => {
                      if (node) sessionScrollRefs.current.set(session.id, node);
                      else sessionScrollRefs.current.delete(session.id);
                    }}
                    className="ga-scrollbar-hidden min-h-0 flex-1 overflow-y-auto px-3 pb-3"
                  >
                    <div className="flex flex-col gap-2">
                    {groupExercises(session).map((group, groupIndex) => {
                      const beforeExerciseId = groupLeadId(group);
                      const zone = bindDropZone(session.id, beforeExerciseId);
                      const groupKey =
                        group.kind === "block"
                          ? group.block.id
                          : beforeExerciseId ?? `g-${groupIndex}`;
                      return (
                      <div key={groupKey}>
                        <DropZone {...zone} />
                    {group.kind === "block" ? (
                        <div className="rounded-lg border border-ga-blue/40 bg-ga-blue/5 p-2">
                          <BlockHeader
                            block={group.block}
                            exerciseCount={group.items.length}
                            pending={publishing}
                            dragMemberId={group.items[0]?.id ?? null}
                            onPatch={(patch) => patchBlock(group.block.id, patch)}
                            onRemove={() => {
                              const currentWeek = draftWeek ?? week;
                              if (!currentWeek) return;
                              if (targetBlockId === group.block.id) {
                                setTargetBlockId(null);
                              }
                              applyWeek(
                                removeBlockLocal(currentWeek, group.block.id),
                              );
                            }}
                            onDragEnd={() => {
                              setDragOverSessionId(null);
                              setDropTarget(null);
                            }}
                          />
                          <div className="flex flex-col gap-2">
                            {group.items.map((item, itemIndex) => (
                              <ExerciseBlock
                                key={item.id}
                                item={item}
                                estimatedOneRm={
                                  data.estimatedOneRmByExerciseId[item.exercise_id] ??
                                  null
                                }
                                expanded={expandedId === item.id}
                                pending={publishing}
                                inSuperset={group.items.length > 1}
                                canLinkSuperset={false}
                                hideSetsRest={hideExerciseSetsRest(
                                  group.block.block_type,
                                )}
                                schemeLocked={
                                  group.block.block_type === "fortime" &&
                                  Boolean(group.block.reps_scheme?.trim())
                                }
                                repsScheme={group.block.reps_scheme}
                                draggable={!publishing && expandedId !== item.id}
                                onDragEnd={() => {
                                  setDragOverSessionId(null);
                                  setDropTarget(null);
                                }}
                                onToggle={() =>
                                  setExpandedId((current) =>
                                    current === item.id ? null : item.id,
                                  )
                                }
                                onSave={(patch) => patchExercise(item.id, patch)}
                                onRemove={() => {
                                  const currentWeek = draftWeek ?? week;
                                  if (!currentWeek) return;
                                  applyWeek(
                                    removeSessionExerciseLocal(currentWeek, item.id),
                                  );
                                }}
                                onLinkSuperset={() => {
                                  const currentWeek = draftWeek ?? week;
                                  if (!currentWeek) return;
                                  applyWeek(
                                    linkSupersetWithPreviousLocal(currentWeek, item.id),
                                  );
                                }}
                                onUnlinkSuperset={() => {
                                  const currentWeek = draftWeek ?? week;
                                  if (!currentWeek) return;
                                  applyWeek(
                                    unlinkFromSupersetLocal(currentWeek, item.id),
                                  );
                                }}
                                showUnlink={itemIndex > 0 || group.items.length > 1}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSessionId(session.id);
                              setTargetBlockId(group.block.id);
                            }}
                            className={`mt-2 w-full rounded-md border border-dashed px-2 py-1.5 text-left text-[11px] ${
                              targetBlockId === group.block.id
                                ? "border-ga-lime text-ga-lime"
                                : "border-ga-border text-ga-muted hover:border-ga-lime"
                            }`}
                          >
                            {targetBlockId === group.block.id
                              ? "→ Clique un exercice dans la biblio à gauche"
                              : "+ Exercice dans ce bloc"}
                          </button>
                          {group.block.block_type === "emom" &&
                          group.block.emom_mode === "alternate" &&
                          group.items.length < 2 ? (
                            <p className="mt-1 text-[10px] text-ga-muted">
                              EMOM alterné : ajoute 2 exos (ex. SkiErg puis
                              Thrusters).
                            </p>
                          ) : null}
                        </div>
                      ) : group.kind === "superset" ? (
                        <div
                          className="rounded-lg border border-ga-blue/40 bg-ga-blue/5 p-2"
                        >
                          <p
                            draggable={!publishing && group.items[0] != null}
                            title="Glisser pour déplacer tout le bloc"
                            onDragStart={(event) => {
                              if (!group.items[0]) return;
                              event.dataTransfer.setData(
                                SESSION_BLOCK_DRAG,
                                group.items[0].id,
                              );
                              event.dataTransfer.effectAllowed = "move";
                            }}
                            onDragEnd={() => {
                              setDragOverSessionId(null);
                              setDropTarget(null);
                            }}
                            className={`mb-2 text-[10px] font-semibold uppercase tracking-wide text-ga-blue ${
                              publishing
                                ? ""
                                : "cursor-grab active:cursor-grabbing"
                            }`}
                          >
                            Superset · {group.items.length} exercices
                          </p>
                          <div className="flex flex-col gap-2">
                            {group.items.map((item) => (
                              <ExerciseBlock
                                key={item.id}
                                item={item}
                                estimatedOneRm={
                                  data.estimatedOneRmByExerciseId[item.exercise_id] ??
                                  null
                                }
                                expanded={expandedId === item.id}
                                pending={publishing}
                                inSuperset
                                canLinkSuperset={false}
                                draggable={!publishing && expandedId !== item.id}
                                onDragEnd={() => {
                                  setDragOverSessionId(null);
                                  setDropTarget(null);
                                }}
                                onToggle={() =>
                                  setExpandedId((current) =>
                                    current === item.id ? null : item.id,
                                  )
                                }
                                onSave={(patch) => patchExercise(item.id, patch)}
                                onRemove={() => {
                                  const currentWeek = draftWeek ?? week;
                                  if (!currentWeek) return;
                                  applyWeek(
                                    removeSessionExerciseLocal(currentWeek, item.id),
                                  );
                                }}
                                onLinkSuperset={() => {
                                  const currentWeek = draftWeek ?? week;
                                  if (!currentWeek) return;
                                  applyWeek(
                                    linkSupersetWithPreviousLocal(currentWeek, item.id),
                                  );
                                }}
                                onUnlinkSuperset={() => {
                                  const currentWeek = draftWeek ?? week;
                                  if (!currentWeek) return;
                                  applyWeek(
                                    unlinkFromSupersetLocal(currentWeek, item.id),
                                  );
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      ) : (
                        <ExerciseBlock
                          item={group.item}
                          estimatedOneRm={
                            data.estimatedOneRmByExerciseId[
                              group.item.exercise_id
                            ] ?? null
                          }
                          expanded={expandedId === group.item.id}
                          pending={publishing}
                          inSuperset={false}
                          canLinkSuperset={group.index > 0}
                          linkSupersetLabel={
                            group.index > 0 &&
                            session.session_exercises[group.index - 1]
                              ?.superset_group_id
                              ? "Ajouter au superset précédent"
                              : "Superset avec le précédent"
                          }
                          draggable={!publishing && expandedId !== group.item.id}
                          onDragEnd={() => {
                            setDragOverSessionId(null);
                            setDropTarget(null);
                          }}
                          onToggle={() =>
                            setExpandedId((current) =>
                              current === group.item.id ? null : group.item.id,
                            )
                          }
                          onSave={(patch) => patchExercise(group.item.id, patch)}
                          onRemove={() => {
                            const currentWeek = draftWeek ?? week;
                            if (!currentWeek) return;
                            applyWeek(
                              removeSessionExerciseLocal(currentWeek, group.item.id),
                            );
                          }}
                          onLinkSuperset={() => {
                            const currentWeek = draftWeek ?? week;
                            if (!currentWeek) return;
                            applyWeek(
                              linkSupersetWithPreviousLocal(
                                currentWeek,
                                group.item.id,
                              ),
                            );
                          }}
                          onUnlinkSuperset={() => {
                            const currentWeek = draftWeek ?? week;
                            if (!currentWeek) return;
                            applyWeek(
                              unlinkFromSupersetLocal(currentWeek, group.item.id),
                            );
                          }}
                        />
                      )}
                      </div>
                    );})}
                    <DropZone {...bindDropZone(session.id, null)} />
                    <div className="flex flex-col gap-2">
                      <label className="rounded-lg border border-dashed border-ga-blue/40 px-3 py-2 text-sm text-ga-blue">
                        <span className="block text-[11px] uppercase tracking-wide text-ga-muted">
                          Ajouter un bloc
                        </span>
                        <select
                          disabled={publishing}
                          value=""
                          onChange={(event) => {
                            const value = event.target.value as BlockType;
                            if (!value) return;
                            const currentWeek = draftWeek ?? week;
                            if (!currentWeek) return;
                            applyWeek(
                              addBlockToSessionLocal(
                                currentWeek,
                                session.id,
                                value,
                              ),
                            );
                            event.target.value = "";
                          }}
                          className="mt-1 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
                        >
                          <option value="">Choisir un type…</option>
                          {(Object.keys(BLOCK_TYPE_LABELS) as BlockType[]).map(
                            (key) => (
                              <option key={key} value={key}>
                                {BLOCK_TYPE_LABELS[key]}
                              </option>
                            ),
                          )}
                        </select>
                      </label>
                      <button
                        type="button"
                        onClick={() => setSelectedSessionId(session.id)}
                        className="rounded-lg border border-dashed border-ga-border px-3 py-2 text-left text-sm text-ga-muted hover:border-ga-lime hover:text-ga-fg"
                      >
                        + Ajouter un exercice
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setInsertSessionId((current) =>
                            current === session.id ? null : session.id,
                          )
                        }
                        className="rounded-lg border border-dashed border-ga-blue/40 px-3 py-2 text-left text-sm text-ga-blue hover:bg-ga-blue/10"
                      >
                        Insérer un sous-programme
                      </button>
                      {insertSessionId === session.id ? (
                        <div className="rounded-lg border border-ga-border bg-ga-elevated p-2">
                          {templates.length === 0 ? (
                            <p className="text-xs text-ga-muted">
                              Aucun sous-programme. Crée-en un dans l’onglet
                              Sous-programme (accessible aussi sans sportif
                              sélectionné).
                            </p>
                          ) : (
                            <>
                              <p className="mb-2 text-xs text-ga-muted">
                                Choisir un modèle
                              </p>
                              <div className="flex flex-col gap-1">
                                {templates.map((template) => (
                                  <button
                                    key={template.id}
                                    type="button"
                                    onClick={() => {
                                      const currentWeek = draftWeek ?? week;
                                      if (!currentWeek) return;
                                      applyWeek(
                                        insertTemplateIntoSessionLocal(
                                          currentWeek,
                                          session.id,
                                          template.exercises,
                                          template.kind === "day"
                                            ? "replace"
                                            : "append",
                                        ),
                                      );
                                      setInsertSessionId(null);
                                    }}
                                    className="rounded-md px-2 py-1.5 text-left text-xs hover:bg-ga-card"
                                  >
                                    <span className="font-medium">
                                      {template.name}
                                    </span>
                                    <span className="text-ga-muted">
                                      {" "}
                                      ·{" "}
                                      {template.kind === "day"
                                        ? "journée"
                                        : "bloc"}{" "}
                                      · {template.exercises.length} exo
                                      {template.exercises.length > 1 ? "s" : ""}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      ) : null}
                    </div>
                    </div>
                  </div>
                </section>
              ))}

              {freeDays.length > 0 ? (
                <div className="flex h-full shrink-0 items-center self-stretch">
                <div className="flex w-64 flex-col gap-2 rounded-xl border border-dashed border-ga-border p-4">
                  <p className="text-sm font-medium">{t.editor.addDay}</p>
                  {freeDays.map((day) => (
                    <button
                      key={day.value}
                      type="button"
                      disabled={publishing}
                      onClick={() => {
                        const currentWeek = draftWeek ?? week;
                        if (!currentWeek) return;
                        const nextWeek = addSessionLocal(
                          currentWeek,
                          day.value,
                          day.label,
                        );
                        applyWeek(nextWeek);
                        setSelectedSessionId(
                          nextWeek.sessions.find(
                            (session) => session.weekday === day.value,
                          )?.id ?? null,
                        );
                      }}
                      className="flex items-center gap-2 rounded-lg bg-ga-elevated px-3 py-2 text-sm text-ga-muted hover:text-ga-fg disabled:opacity-50"
                    >
                      <IconPlus className="h-4 w-4" />
                      {day.label}
                    </button>
                  ))}
                </div>
                </div>
              ) : null}
            </div>
          </div>
          <PreviousWeekPerfPanel
            open={prevPerfOpen && data.weekNumber > 1}
            onClose={() => setPrevPerfOpen(false)}
            previousWeekPerf={data.previousWeekPerf}
            currentWeekNumber={data.weekNumber}
          />
        </div>
      ) : null}

      {editorWeek ? (
        <footer className="shrink-0 border-t border-ga-border bg-ga-panel px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ga-muted">
              {error ? (
                <span className="text-ga-red">{error}</span>
              ) : (
                editorWeekStatusLabel(editorWeek, dirty, t)
              )}
              {savingDraft ? ` · ${t.editor.saving}` : ""}
              {publishing ? ` · ${t.editor.publishing}` : ""}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={publishing || savingDraft || !dirty}
                onClick={saveDraft}
                className="rounded-lg border border-ga-border px-4 py-2 text-sm font-medium text-ga-fg hover:bg-ga-elevated disabled:opacity-60"
              >
                {t.editor.saveDraft}
              </button>
              <button
                type="button"
                disabled={publishing || savingDraft}
                onClick={publish}
                className="rounded-lg bg-ga-lime px-4 py-2 text-sm font-semibold text-black hover:bg-lime-300 disabled:opacity-60"
              >
                {t.editor.publishWeek}
              </button>
            </div>
          </div>
        </footer>
      ) : null}
    </div>
  );
}

function DropZone({
  active,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  active: boolean;
  onDragOver: (event: DragEvent<HTMLDivElement>) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`my-0.5 h-2 shrink-0 rounded transition-colors ${
        active ? "bg-ga-lime/50" : "bg-transparent"
      }`}
    />
  );
}

function BlockHeader({
  block,
  exerciseCount,
  pending,
  dragMemberId,
  onPatch,
  onRemove,
  onDragEnd,
}: {
  block: EditorSessionBlock;
  exerciseCount: number;
  pending: boolean;
  dragMemberId: string | null;
  onPatch: (patch: Partial<EditorSessionBlock>) => void;
  onRemove: () => void;
  onDragEnd: () => void;
}) {
  const type = block.block_type as BlockType;
  return (
    <div className="mb-2 space-y-2">
      <div className="flex items-center gap-2">
        <p
          draggable={!pending && dragMemberId != null}
          title="Glisser pour déplacer tout le bloc"
          onDragStart={(event) => {
            if (!dragMemberId) return;
            event.dataTransfer.setData(SESSION_BLOCK_DRAG, dragMemberId);
            event.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={onDragEnd}
          className={`text-[10px] font-semibold uppercase tracking-wide text-ga-blue ${
            pending || !dragMemberId
              ? ""
              : "cursor-grab active:cursor-grabbing"
          }`}
        >
          {BLOCK_TYPE_LABELS[type]} · {exerciseCount} exo
          {exerciseCount > 1 ? "s" : ""}
        </p>
        <select
          value={type}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value as BlockType;
            onPatch(emptySessionBlockFields(next));
          }}
          className="ml-auto rounded border border-ga-border bg-ga-card px-1.5 py-0.5 text-[11px] text-ga-fg outline-none focus:border-ga-lime"
        >
          {(Object.keys(BLOCK_TYPE_LABELS) as BlockType[]).map((key) => (
            <option key={key} value={key}>
              {BLOCK_TYPE_LABELS[key]}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={pending}
          title="Supprimer ce bloc"
          onClick={onRemove}
          className="rounded border border-ga-border p-1 text-ga-muted hover:border-ga-red/40 hover:text-ga-red disabled:opacity-40"
        >
          <IconTrash className="h-3.5 w-3.5" />
        </button>
      </div>
      {type === "emom" || type === "amrap" ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-ga-muted">
            Durée (min)
            <input
              type="number"
              min={1}
              value={Math.round((block.duration_seconds ?? 600) / 60)}
              disabled={pending}
              onChange={(event) => {
                const mins = Number(event.target.value);
                onPatch({
                  duration_seconds:
                    Number.isFinite(mins) && mins > 0 ? mins * 60 : 60,
                });
              }}
              className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
            />
          </label>
          {type === "emom" ? (
            <label className="text-[11px] text-ga-muted">
              Mode
              <select
                value={block.emom_mode ?? "same"}
                disabled={pending}
                onChange={(event) =>
                  onPatch({
                    emom_mode: event.target.value as "same" | "alternate",
                  })
                }
                className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
              >
                <option value="same">Même chaque minute</option>
                <option value="alternate">Alterné</option>
              </select>
            </label>
          ) : null}
        </div>
      ) : null}
      {type === "fortime" ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-ga-muted">
            Schéma reps
            <input
              value={block.reps_scheme ?? ""}
              disabled={pending}
              placeholder="21-15-9"
              onChange={(event) =>
                onPatch({ reps_scheme: event.target.value || null })
              }
              className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
            />
          </label>
          <label className="text-[11px] text-ga-muted">
            Cap (min)
            <input
              type="number"
              min={1}
              value={
                block.time_cap_seconds != null
                  ? Math.round(block.time_cap_seconds / 60)
                  : ""
              }
              disabled={pending}
              onChange={(event) => {
                const raw = event.target.value.trim();
                if (raw === "") {
                  onPatch({ time_cap_seconds: null });
                  return;
                }
                const mins = Number(raw);
                onPatch({
                  time_cap_seconds:
                    Number.isFinite(mins) && mins > 0 ? mins * 60 : null,
                });
              }}
              className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
            />
          </label>
        </div>
      ) : null}
      {type === "intervals" ? (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-[11px] text-ga-muted">
            Répétitions
            <input
              type="number"
              min={1}
              value={block.interval_reps ?? 6}
              disabled={pending}
              onChange={(event) => {
                const n = Number(event.target.value);
                onPatch({
                  interval_reps: Number.isFinite(n) && n > 0 ? Math.round(n) : 1,
                });
              }}
              className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
            />
          </label>
          <label className="text-[11px] text-ga-muted">
            Récup (sec)
            <input
              type="number"
              min={0}
              value={block.interval_rest_seconds ?? 90}
              disabled={pending}
              onChange={(event) => {
                const n = Number(event.target.value);
                onPatch({
                  interval_rest_seconds:
                    Number.isFinite(n) && n >= 0 ? Math.round(n) : 0,
                });
              }}
              className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
            />
          </label>
          <label className="col-span-2 text-[11px] text-ga-muted">
            Type récup
            <select
              value={block.interval_rest_type ?? "passive"}
              disabled={pending}
              onChange={(event) =>
                onPatch({
                  interval_rest_type: event.target.value as
                    | "active"
                    | "passive",
                })
              }
              className="mt-0.5 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1 text-sm text-ga-fg outline-none focus:border-ga-lime"
            >
              <option value="passive">Passive</option>
              <option value="active">Active</option>
            </select>
          </label>
        </div>
      ) : null}
    </div>
  );
}

function ExerciseBlock({
  item,
  estimatedOneRm,
  expanded,
  pending,
  inSuperset,
  canLinkSuperset,
  linkSupersetLabel = "Superset avec le précédent",
  hideSetsRest = false,
  schemeLocked = false,
  repsScheme = null,
  showUnlink,
  draggable = false,
  onDragEnd,
  onToggle,
  onSave,
  onRemove,
  onLinkSuperset,
  onUnlinkSuperset,
}: {
  item: EditorSessionExercise;
  estimatedOneRm: number | null;
  expanded: boolean;
  pending: boolean;
  inSuperset: boolean;
  canLinkSuperset: boolean;
  linkSupersetLabel?: string;
  hideSetsRest?: boolean;
  schemeLocked?: boolean;
  repsScheme?: string | null;
  showUnlink?: boolean;
  draggable?: boolean;
  onDragEnd?: () => void;
  onToggle: () => void;
  onSave: (patch: Partial<EditorSessionExercise>) => void;
  onRemove: () => void;
  onLinkSuperset: () => void;
  onUnlinkSuperset: () => void;
}) {
  const isCardio =
    item.exercise?.exercise_kind === "cardio" ||
    item.exercise?.muscle_group === "cardio";
  const intensityLabel = formatIntensity(
    item.intensity_kind as IntensityKind | null,
    item.intensity_value,
  );
  const summary = [
    hideSetsRest
      ? schemeLocked && repsScheme
        ? `Schéma ${repsScheme}`
        : formatPrescriptionQuantity(
            1,
            item.target_reps,
            item.target_unit ?? "reps",
            item.target_secondary_reps ?? null,
          ).replace(/^1 × /, "")
      : formatPrescriptionQuantity(
          item.sets_count,
          item.target_reps,
          item.target_unit ?? "reps",
          item.target_secondary_reps ?? null,
        ),
    intensityLabel,
    item.target_cadence != null ? `${item.target_cadence} spm` : null,
    !isCardio && item.target_weight_kg != null
      ? `${item.target_weight_kg} kg`
      : null,
    !isCardio && item.tempo ? `tempo ${item.tempo}` : null,
    !hideSetsRest && item.rest_seconds != null
      ? `r ${formatRest(item.rest_seconds)}`
      : null,
    !isCardio && item.target_percent != null
      ? `${item.target_percent}% 1RM`
      : null,
    item.target_rpe != null ? `RPE ${item.target_rpe}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const unit = item.target_unit ?? "reps";

  function saveWeight(value: number | null) {
    const patch: Partial<EditorSessionExercise> = { target_weight_kg: value };
    if (value != null && estimatedOneRm != null) {
      const percent = percentOfOneRm(value, estimatedOneRm);
      if (percent != null) patch.target_percent = percent;
    }
    onSave(patch);
  }

  function savePercent(value: number | null) {
    const patch: Partial<EditorSessionExercise> = { target_percent: value };
    if (value != null && estimatedOneRm != null) {
      const weight = weightFromPercentOneRm(value, estimatedOneRm);
      if (weight != null) patch.target_weight_kg = weight;
    }
    onSave(patch);
  }

  return (
    <article
      draggable={draggable}
      onDragStart={(event) => {
        event.dataTransfer.setData(SESSION_DRAG, item.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => onDragEnd?.()}
      className={`rounded-lg border bg-ga-elevated ${
        expanded ? "border-ga-lime" : "border-transparent"
      } ${draggable ? "cursor-grab active:cursor-grabbing" : ""}`}
    >
      <div className="flex items-start justify-between gap-2 p-3">
        <button type="button" onClick={onToggle} className="min-w-0 flex-1 text-left">
          <p className="text-sm font-medium">
            {item.exercise?.name ?? "Exercice"}
          </p>
          <p className="mt-1 text-xs text-ga-muted">{summary}</p>
          {item.coach_note ? (
            <p className="mt-1 text-xs text-ga-muted">Note : {item.coach_note}</p>
          ) : null}
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="text-ga-muted hover:text-ga-red"
          title="Retirer"
        >
          <IconTrash className="h-3.5 w-3.5" />
        </button>
      </div>
      {expanded ? (
        <div className="grid grid-cols-2 gap-2 border-t border-ga-border p-3">
          {/* 1. Séries / reps / charge */}
          {!hideSetsRest ? (
            <NumberField
              label="Séries"
              value={item.sets_count}
              disabled={pending}
              min={1}
              onChange={(value) => {
                if (value == null || !Number.isFinite(value) || value < 1) return;
                onSave({ sets_count: Math.round(value) });
              }}
            />
          ) : null}
          <label className={`text-xs text-ga-muted ${hideSetsRest ? "col-span-2" : ""}`}>
            Unité
            <div className="mt-1 flex gap-1">
              <select
                value={unit}
                disabled={pending || schemeLocked}
                onChange={(event) => {
                  const next = event.target.value as TargetUnit;
                  onSave({
                    target_unit: next,
                    target_secondary_reps:
                      next === "seconds"
                        ? (item.target_secondary_reps ?? 1)
                        : null,
                  });
                }}
                className="w-[42%] shrink-0 rounded-md border border-ga-border bg-ga-card px-1.5 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
              >
                {(Object.keys(TARGET_UNIT_LABELS) as TargetUnit[]).map((key) => (
                  <option key={key} value={key}>
                    {TARGET_UNIT_LABELS[key]}
                  </option>
                ))}
              </select>
              {schemeLocked ? (
                <p className="flex min-w-0 flex-1 items-center rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-muted">
                  Reprises du schéma {repsScheme}
                </p>
              ) : (
                <input
                  type="number"
                  step="any"
                  value={item.target_reps}
                  disabled={pending}
                  onChange={(event) => {
                    const raw = event.target.value.trim();
                    const n = raw === "" ? NaN : Number(raw);
                    onSave({
                      target_reps:
                        Number.isFinite(n) && n >= 1 ? Math.round(n) : 1,
                    });
                  }}
                  className="min-w-0 flex-1 rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
                />
              )}
            </div>
          </label>
          {unit === "seconds" ? (
            <NumberField
              label="Reps"
              value={item.target_secondary_reps}
              disabled={pending}
              onChange={(value) =>
                onSave({
                  target_secondary_reps:
                    value != null && value >= 1 ? Math.round(value) : 1,
                })
              }
            />
          ) : null}
          {!isCardio ? (
            <NumberField
              label="Charge (kg)"
              value={item.target_weight_kg}
              disabled={pending}
              onChange={saveWeight}
            />
          ) : null}
          {isCardio ? (
            <>
              <label className="text-xs text-ga-muted">
                Intensité
                <select
                  value={item.intensity_kind ?? ""}
                  disabled={pending}
                  onChange={(event) =>
                    onSave({
                      intensity_kind:
                        (event.target.value as IntensityKind) || null,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
                >
                  <option value="">—</option>
                  {(Object.keys(INTENSITY_KIND_LABELS) as IntensityKind[]).map(
                    (key) => (
                      <option key={key} value={key}>
                        {INTENSITY_KIND_LABELS[key]}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className="text-xs text-ga-muted">
                Valeur intensité
                <input
                  value={item.intensity_value ?? ""}
                  disabled={pending}
                  placeholder="ex. 1'55 / Z4 / 220"
                  onChange={(event) =>
                    onSave({ intensity_value: event.target.value || null })
                  }
                  className="mt-1 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
                />
              </label>
              <NumberField
                label="Cadence (spm/rpm)"
                value={item.target_cadence}
                disabled={pending}
                min={0}
                onChange={(value) =>
                  onSave({
                    target_cadence:
                      value == null ? null : Math.round(value),
                  })
                }
              />
            </>
          ) : (
            <label className="col-span-2 text-xs text-ga-muted">
              Tempo
              <input
                value={item.tempo ?? ""}
                disabled={pending}
                onChange={(event) => onSave({ tempo: event.target.value })}
                className="mt-1 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
              />
            </label>
          )}
          {!hideSetsRest ? (
            <NumberField
              label="Repos (sec)"
              value={item.rest_seconds}
              disabled={pending}
              min={0}
              onChange={(value) => onSave({ rest_seconds: value })}
            />
          ) : null}
          {!isCardio ? (
            <>
              <NumberField
                label="% 1RM"
                value={item.target_percent}
                disabled={pending}
                onChange={savePercent}
              />
              {estimatedOneRm != null ? (
                <p className="col-span-2 text-[11px] text-ga-muted">
                  1RM estimée sportif :{" "}
                  <span className="font-medium text-ga-fg">
                    {estimatedOneRm} kg
                  </span>
                  {" · "}remplir charge ou % pour calculer l’autre
                </p>
              ) : item.exercise?.one_rm_formula ? (
                <p className="col-span-2 text-[11px] text-ga-muted">
                  % 1RM calculable après au moins une charge loggée sur cet
                  exercice
                </p>
              ) : null}
            </>
          ) : (
            <p className="col-span-2 text-[11px] text-ga-muted">
              
            </p>
          )}
          <NumberField
            label="RPE cible"
            value={item.target_rpe}
            disabled={pending}
            onChange={(value) => onSave({ target_rpe: value })}
          />
          <label className="col-span-2 text-xs text-ga-muted">
            Note
            <input
              value={item.coach_note}
              disabled={pending}
              onChange={(event) => onSave({ coach_note: event.target.value })}
              className="mt-1 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
            />
          </label>
          <div className="col-span-2 flex flex-wrap gap-2">
            {canLinkSuperset ? (
              <button
                type="button"
                disabled={pending}
                onClick={onLinkSuperset}
                className="rounded-md border border-ga-blue/40 px-2 py-1 text-xs text-ga-blue hover:bg-ga-blue/10 disabled:opacity-50"
              >
                {linkSupersetLabel}
              </button>
            ) : null}
            {(showUnlink ?? inSuperset) ? (
              <button
                type="button"
                disabled={pending}
                onClick={onUnlinkSuperset}
                className="rounded-md border border-ga-border px-2 py-1 text-xs text-ga-muted hover:text-ga-fg disabled:opacity-50"
              >
                Retirer du bloc / superset
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}

function NumberField({
  label,
  value,
  disabled,
  min,
  onChange,
}: {
  label: string;
  value: number | null;
  disabled: boolean;
  min?: number;
  onChange: (value: number | null) => void;
}) {
  return (
    <label className="text-xs text-ga-muted">
      {label}
      <input
        type="number"
        step="any"
        min={min}
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => {
          const raw = event.target.value.trim();
          if (raw === "") {
            onChange(null);
            return;
          }
          const n = Number(raw);
          if (!Number.isFinite(n)) {
            onChange(null);
            return;
          }
          if (min != null && n < min) {
            onChange(null);
            return;
          }
          onChange(n);
        }}
        className="mt-1 w-full rounded-md border border-ga-border bg-ga-card px-2 py-1.5 text-sm text-ga-fg outline-none focus:border-ga-lime"
      />
    </label>
  );
}
