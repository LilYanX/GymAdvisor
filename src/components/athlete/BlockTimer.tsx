"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { AthleteExercise } from "@/lib/athlete-types";
import {
  blockClockStorageKey,
  formatClock,
  useBlockClock,
} from "@/hooks/useBlockClock";
import {
  formatIntensity,
  formatPrescriptionQuantity,
  type IntensityKind,
} from "@/lib/labels";
import type { IntervalSplit } from "@/lib/session-blocks";
import type { SessionBlock, SessionBlockLog } from "@/lib/supabase/models";

type PersistedIntervals = {
  v: 1;
  phase: "work" | "rest";
  repIndex: number;
};

function readIntervalsMeta(blockId: string): PersistedIntervals | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      blockClockStorageKey(blockId, "intervals"),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedIntervals;
    if (parsed?.v !== 1) return null;
    if (parsed.phase !== "work" && parsed.phase !== "rest") return null;
    if (typeof parsed.repIndex !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeIntervalsMeta(blockId: string, value: PersistedIntervals) {
  try {
    window.localStorage.setItem(
      blockClockStorageKey(blockId, "intervals"),
      JSON.stringify(value),
    );
  } catch {
    // ignore
  }
}

function clearIntervalsMeta(blockId: string) {
  try {
    window.localStorage.removeItem(
      blockClockStorageKey(blockId, "intervals"),
    );
  } catch {
    // ignore
  }
}

export type BlockScoreDraft = {
  emomSuccessCount: number | null;
  emomFailedMinutes: number[];
  amrapRounds: number | null;
  amrapExtraReps: number | null;
  fortimeSeconds: number | null;
  fortimeRepsDone: number | null;
  intervalSplits: IntervalSplit[];
  rpe: number | null;
  comment: string;
};

export function buildBlockScoreDraft(
  block: SessionBlock,
  log: SessionBlockLog | null,
): BlockScoreDraft {
  const intervalCount = block.interval_reps ?? 0;
  const existingSplits = Array.isArray(log?.interval_splits)
    ? (log!.interval_splits as IntervalSplit[])
    : [];
  const intervalSplits =
    block.block_type === "intervals"
      ? Array.from({ length: intervalCount }, (_, index) => {
          const found = existingSplits.find((split) => split.rep === index + 1);
          return (
            found ?? {
              rep: index + 1,
              time_seconds: null,
              pace: null,
              completed: false,
            }
          );
        })
      : [];

  return {
    emomSuccessCount: log?.emom_success_count ?? null,
    emomFailedMinutes: log?.emom_failed_minutes ?? [],
    amrapRounds: log?.amrap_rounds ?? null,
    amrapExtraReps: log?.amrap_extra_reps ?? null,
    fortimeSeconds: log?.fortime_seconds ?? null,
    fortimeRepsDone: log?.fortime_reps_done ?? null,
    intervalSplits,
    rpe: log?.rpe ?? null,
    comment: log?.comment ?? "",
  };
}

function ExerciseList({ items }: { items: AthleteExercise[] }) {
  return (
    <ul className="mt-4 space-y-2">
      {items.map((item) => {
        const intensity = formatIntensity(
          item.intensity_kind as IntensityKind | null,
          item.intensity_value,
        );
        const qty = formatPrescriptionQuantity(
          1,
          item.target_reps,
          item.target_unit ?? "reps",
          item.target_secondary_reps ?? null,
        ).replace(/^1 × /, "");
        return (
          <li key={item.id} className="text-base">
            <span className="font-medium">
              {item.exercise?.name ?? "Exercice"}
            </span>
            <span className="mt-0.5 block text-sm text-ga-muted">
              {[qty, intensity, item.target_cadence != null ? `${item.target_cadence} spm` : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function BlockTimer({
  block,
  items,
  draft,
  onChange,
  disabled,
}: {
  block: SessionBlock;
  items: AthleteExercise[];
  draft: BlockScoreDraft;
  onChange: (draft: BlockScoreDraft) => void;
  disabled?: boolean;
}) {
  const [soundOn, setSoundOn] = useState(true);
  const type = block.block_type;

  if (type === "emom") {
    return (
      <EmomTimer
        block={block}
        items={items}
        draft={draft}
        onChange={onChange}
        disabled={disabled}
        soundOn={soundOn}
        onToggleSound={() => setSoundOn((v) => !v)}
      />
    );
  }
  if (type === "amrap") {
    return (
      <AmrapTimer
        block={block}
        items={items}
        draft={draft}
        onChange={onChange}
        disabled={disabled}
        soundOn={soundOn}
        onToggleSound={() => setSoundOn((v) => !v)}
      />
    );
  }
  if (type === "fortime") {
    return (
      <ForTimeTimer
        block={block}
        items={items}
        draft={draft}
        onChange={onChange}
        disabled={disabled}
        soundOn={soundOn}
        onToggleSound={() => setSoundOn((v) => !v)}
      />
    );
  }
  if (type === "intervals") {
    return (
      <IntervalsTimer
        block={block}
        items={items}
        draft={draft}
        onChange={onChange}
        disabled={disabled}
        soundOn={soundOn}
        onToggleSound={() => setSoundOn((v) => !v)}
      />
    );
  }

  return null;
}

function TimerChrome({
  title,
  clock,
  running,
  onStart,
  onPause,
  onReset,
  soundOn,
  onToggleSound,
  children,
}: {
  title: string;
  clock: string;
  running: boolean;
  onStart: () => void;
  onPause: () => void;
  onReset: () => void;
  soundOn: boolean;
  onToggleSound: () => void;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-ga-border bg-ga-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-ga-muted">
            {title}
          </p>
          <p className="mt-2 font-mono text-5xl font-semibold tracking-tight">
            {clock}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleSound}
          className="rounded-lg border border-ga-border px-2 py-1 text-xs text-ga-muted"
        >
          Son {soundOn ? "on" : "off"}
        </button>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {!running ? (
          <button
            type="button"
            onClick={onStart}
            className="rounded-xl bg-ga-lime px-4 py-2 text-sm font-semibold text-black"
          >
            Démarrer
          </button>
        ) : (
          <button
            type="button"
            onClick={onPause}
            className="rounded-xl border border-ga-border px-4 py-2 text-sm"
          >
            Pause
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="rounded-xl border border-ga-border px-4 py-2 text-sm text-ga-muted"
        >
          Reset
        </button>
      </div>
      {children}
    </section>
  );
}

function EmomTimer({
  block,
  items,
  draft,
  onChange,
  disabled,
  soundOn,
  onToggleSound,
}: {
  block: SessionBlock;
  items: AthleteExercise[];
  draft: BlockScoreDraft;
  onChange: (draft: BlockScoreDraft) => void;
  disabled?: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const every = block.emom_every_seconds ?? 60;
  const totalMinutes = Math.max(
    1,
    Math.round((block.duration_seconds ?? 600) / every),
  );
  const failed = new Set(draft.emomFailedMinutes);
  const clock = useBlockClock({
    mode: "down",
    durationMs: (block.duration_seconds ?? 600) * 1000,
    soundEnabled: soundOn,
    persistKey: blockClockStorageKey(block.id),
  });

  const currentMinute = Math.min(
    totalMinutes,
    Math.floor(clock.elapsedMs / (every * 1000)) + 1,
  );
  const currentExo =
    block.emom_mode === "alternate"
      ? items[(currentMinute - 1) % Math.max(items.length, 1)]
      : items[0];

  function toggleFailed(minute: number) {
    if (disabled) return;
    const next = new Set(failed);
    if (next.has(minute)) next.delete(minute);
    else next.add(minute);
    const failedMinutes = [...next].sort((a, b) => a - b);
    onChange({
      ...draft,
      emomFailedMinutes: failedMinutes,
      emomSuccessCount: totalMinutes - failedMinutes.length,
    });
  }

  return (
    <TimerChrome
      title={`EMOM · minute ${currentMinute}/${totalMinutes}`}
      clock={formatClock(clock.remainingMs)}
      running={clock.running}
      onStart={clock.start}
      onPause={clock.pause}
      onReset={clock.reset}
      soundOn={soundOn}
      onToggleSound={onToggleSound}
    >
      {currentExo ? (
        <p className="mt-4 text-base font-medium">
          {currentExo.exercise?.name ?? "Exercice"}
        </p>
      ) : null}
      <ExerciseList items={items} />
      <div className="mt-4 grid grid-cols-6 gap-2">
        {Array.from({ length: totalMinutes }, (_, index) => {
          const minute = index + 1;
          const isFailed = failed.has(minute);
          return (
            <button
              key={minute}
              type="button"
              disabled={disabled}
              onClick={() => toggleFailed(minute)}
              className={`rounded-lg py-2 text-sm font-semibold ${
                isFailed
                  ? "bg-ga-red/20 text-ga-red"
                  : "bg-ga-elevated text-ga-fg"
              }`}
            >
              {minute}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-ga-muted">
        Toucher une minute = ratée · OK{" "}
        {draft.emomSuccessCount ?? totalMinutes - failed.size}/{totalMinutes}
      </p>
      <ScoreMeta draft={draft} onChange={onChange} disabled={disabled} />
    </TimerChrome>
  );
}

function AmrapTimer({
  block,
  items,
  draft,
  onChange,
  disabled,
  soundOn,
  onToggleSound,
}: {
  block: SessionBlock;
  items: AthleteExercise[];
  draft: BlockScoreDraft;
  onChange: (draft: BlockScoreDraft) => void;
  disabled?: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const clock = useBlockClock({
    mode: "down",
    durationMs: (block.duration_seconds ?? 900) * 1000,
    soundEnabled: soundOn,
    persistKey: blockClockStorageKey(block.id),
  });

  return (
    <TimerChrome
      title={`AMRAP ${Math.round((block.duration_seconds ?? 900) / 60)}'`}
      clock={formatClock(clock.remainingMs)}
      running={clock.running}
      onStart={clock.start}
      onPause={clock.pause}
      onReset={clock.reset}
      soundOn={soundOn}
      onToggleSound={onToggleSound}
    >
      <ExerciseList items={items} />
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onChange({
              ...draft,
              amrapRounds: (draft.amrapRounds ?? 0) + 1,
            })
          }
          className="rounded-xl bg-ga-lime px-4 py-2 text-sm font-semibold text-black"
        >
          +1 round
        </button>
        <p className="text-lg font-semibold">{draft.amrapRounds ?? 0} rounds</p>
      </div>
      <label className="mt-3 block text-sm text-ga-muted">
        Reps partielles
        <input
          type="number"
          min={0}
          disabled={disabled}
          value={draft.amrapExtraReps ?? ""}
          onChange={(event) => {
            const raw = event.target.value.trim();
            onChange({
              ...draft,
              amrapExtraReps: raw === "" ? null : Number(raw),
            });
          }}
          className="mt-1 w-full rounded-xl border border-ga-border bg-ga-elevated px-3 py-2 text-base outline-none focus:border-ga-lime"
        />
      </label>
      <ScoreMeta draft={draft} onChange={onChange} disabled={disabled} />
    </TimerChrome>
  );
}

function ForTimeTimer({
  block,
  items,
  draft,
  onChange,
  disabled,
  soundOn,
  onToggleSound,
}: {
  block: SessionBlock;
  items: AthleteExercise[];
  draft: BlockScoreDraft;
  onChange: (draft: BlockScoreDraft) => void;
  disabled?: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const capMs = (block.time_cap_seconds ?? 0) * 1000;
  const clock = useBlockClock({
    mode: "up",
    durationMs: capMs || undefined,
    soundEnabled: soundOn,
    persistKey: blockClockStorageKey(block.id),
    onPhaseEnd: () => {
      // cap atteint : garde le temps
      onChange({
        ...draft,
        fortimeSeconds: Math.round(capMs / 1000),
      });
    },
  });

  const rounds = useMemo(
    () =>
      (block.reps_scheme ?? "")
        .split(/[-/,\s]+/)
        .map((part) => part.trim())
        .filter(Boolean),
    [block.reps_scheme],
  );

  const capped =
    capMs > 0 && clock.elapsedMs >= capMs && draft.fortimeSeconds != null;

  return (
    <TimerChrome
      title={
        block.reps_scheme
          ? `For Time · ${block.reps_scheme}`
          : "For Time"
      }
      clock={formatClock(clock.elapsedMs)}
      running={clock.running}
      onStart={clock.start}
      onPause={clock.pause}
      onReset={clock.reset}
      soundOn={soundOn}
      onToggleSound={onToggleSound}
    >
      {rounds.length > 0 ? (
        <p className="mt-3 text-sm text-ga-muted">
          Rounds : {rounds.join(" / ")}
        </p>
      ) : null}
      <ExerciseList items={items} />
      {capped ? (
        <p className="mt-3 text-sm text-ga-amber">
          Cap atteint — indique les reps faites
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            clock.pause();
            onChange({
              ...draft,
              fortimeSeconds: Math.round(clock.elapsedMs / 1000),
              fortimeRepsDone: null,
            });
          }}
          className="rounded-xl bg-ga-lime px-4 py-2 text-sm font-semibold text-black"
        >
          Terminé
        </button>
        {draft.fortimeSeconds != null ? (
          <p className="self-center text-sm text-ga-muted">
            Temps : {formatClock(draft.fortimeSeconds * 1000)}
          </p>
        ) : null}
      </div>
      <label className="mt-3 block text-sm text-ga-muted">
        Reps faites (si cap)
        <input
          type="number"
          min={0}
          disabled={disabled}
          value={draft.fortimeRepsDone ?? ""}
          onChange={(event) => {
            const raw = event.target.value.trim();
            onChange({
              ...draft,
              fortimeRepsDone: raw === "" ? null : Number(raw),
            });
          }}
          className="mt-1 w-full rounded-xl border border-ga-border bg-ga-elevated px-3 py-2 text-base outline-none focus:border-ga-lime"
        />
      </label>
      <ScoreMeta draft={draft} onChange={onChange} disabled={disabled} />
    </TimerChrome>
  );
}

function IntervalsTimer({
  block,
  items,
  draft,
  onChange,
  disabled,
  soundOn,
  onToggleSound,
}: {
  block: SessionBlock;
  items: AthleteExercise[];
  draft: BlockScoreDraft;
  onChange: (draft: BlockScoreDraft) => void;
  disabled?: boolean;
  soundOn: boolean;
  onToggleSound: () => void;
}) {
  const restSec = block.interval_rest_seconds ?? 90;
  const [phase, setPhase] = useState<"work" | "rest">("work");
  const [repIndex, setRepIndex] = useState(0);
  const prevPhaseRef = useRef(phase);
  const intervalsRestoredRef = useRef(false);
  const workTarget = items[0]?.target_reps ?? 0;
  const workUnit = items[0]?.target_unit ?? "meters";
  const clock = useBlockClock({
    mode: phase === "rest" ? "down" : "up",
    durationMs: phase === "rest" ? restSec * 1000 : undefined,
    soundEnabled: soundOn,
    persistKey: blockClockStorageKey(block.id, `${phase}-${repIndex}`),
    onPhaseEnd: () => {
      if (phase === "rest") setPhase("work");
    },
  });

  useLayoutEffect(() => {
    const saved = readIntervalsMeta(block.id);
    if (saved) {
      const maxRep = Math.max(draft.intervalSplits.length - 1, 0);
      setPhase(saved.phase);
      setRepIndex(Math.min(Math.max(saved.repIndex, 0), maxRep));
    }
    intervalsRestoredRef.current = true;
    // Une seule restauration par bloc.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block.id]);

  useEffect(() => {
    if (!intervalsRestoredRef.current) return;
    writeIntervalsMeta(block.id, { v: 1, phase, repIndex });
  }, [block.id, phase, repIndex]);

  useEffect(() => {
    if (prevPhaseRef.current === "rest" && phase === "work") {
      clock.reset();
    }
    prevPhaseRef.current = phase;
    // reset intentionnel au passage récup → effort
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function markRepDone() {
    if (disabled) return;
    const timeSeconds = Math.round(clock.elapsedMs / 1000);
    const splits = draft.intervalSplits.map((split, index) =>
      index === repIndex
        ? { ...split, time_seconds: timeSeconds, completed: true }
        : split,
    );
    onChange({ ...draft, intervalSplits: splits });
    clock.reset();
    if (repIndex + 1 < splits.length) {
      setRepIndex(repIndex + 1);
      setPhase("rest");
    } else {
      setPhase("work");
      clearIntervalsMeta(block.id);
    }
  }

  return (
    <TimerChrome
      title={`Intervalles · rep ${repIndex + 1}/${draft.intervalSplits.length || block.interval_reps || 0}`}
      clock={formatClock(
        phase === "rest" ? clock.remainingMs : clock.elapsedMs,
      )}
      running={clock.running}
      onStart={clock.start}
      onPause={clock.pause}
      onReset={clock.reset}
      soundOn={soundOn}
      onToggleSound={onToggleSound}
    >
      <p className="mt-3 text-sm text-ga-muted">
        Phase : {phase === "work" ? "Effort" : `Récup ${block.interval_rest_type ?? "passive"}`}
        {workTarget
          ? ` · objectif ${workTarget} ${workUnit === "meters" ? "m" : workUnit === "calories" ? "cal" : workUnit}`
          : ""}
      </p>
      <ExerciseList items={items} />
      {phase === "work" ? (
        <button
          type="button"
          disabled={disabled}
          onClick={markRepDone}
          className="mt-4 rounded-xl bg-ga-lime px-4 py-2 text-sm font-semibold text-black"
        >
          Rep terminée
        </button>
      ) : null}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-ga-muted">
            <tr>
              <th className="py-1 pr-2 font-medium">Rep</th>
              <th className="py-1 pr-2 font-medium">Temps</th>
              <th className="py-1 pr-2 font-medium">Allure</th>
              <th className="py-1 font-medium">Fait</th>
            </tr>
          </thead>
          <tbody>
            {draft.intervalSplits.map((split, index) => (
              <tr key={split.rep} className="border-t border-ga-border">
                <td className="py-1.5 pr-2">{split.rep}</td>
                <td className="py-1.5 pr-2">
                  <input
                    type="number"
                    disabled={disabled}
                    value={split.time_seconds ?? ""}
                    onChange={(event) => {
                      const raw = event.target.value.trim();
                      const next = [...draft.intervalSplits];
                      next[index] = {
                        ...split,
                        time_seconds: raw === "" ? null : Number(raw),
                      };
                      onChange({ ...draft, intervalSplits: next });
                    }}
                    className="w-20 rounded-lg border border-ga-border bg-ga-elevated px-2 py-1 outline-none focus:border-ga-lime"
                  />
                </td>
                <td className="py-1.5 pr-2">
                  <input
                    disabled={disabled}
                    value={split.pace ?? ""}
                    onChange={(event) => {
                      const next = [...draft.intervalSplits];
                      next[index] = {
                        ...split,
                        pace: event.target.value || null,
                      };
                      onChange({ ...draft, intervalSplits: next });
                    }}
                    className="w-24 rounded-lg border border-ga-border bg-ga-elevated px-2 py-1 outline-none focus:border-ga-lime"
                  />
                </td>
                <td className="py-1.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const next = [...draft.intervalSplits];
                      next[index] = {
                        ...split,
                        completed: !split.completed,
                      };
                      onChange({ ...draft, intervalSplits: next });
                    }}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-semibold ${
                      split.completed
                        ? "bg-ga-lime text-black"
                        : "bg-ga-elevated text-ga-muted"
                    }`}
                  >
                    {split.completed ? "✓" : ""}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ScoreMeta draft={draft} onChange={onChange} disabled={disabled} />
    </TimerChrome>
  );
}

function ScoreMeta({
  draft,
  onChange,
  disabled,
}: {
  draft: BlockScoreDraft;
  onChange: (draft: BlockScoreDraft) => void;
  disabled?: boolean;
}) {
  return (
    <div className="mt-5 space-y-3 border-t border-ga-border pt-4">
      <label className="block text-sm text-ga-muted">
        RPE bloc
        <input
          type="number"
          min={1}
          max={10}
          disabled={disabled}
          value={draft.rpe ?? ""}
          onChange={(event) => {
            const raw = event.target.value.trim();
            onChange({
              ...draft,
              rpe: raw === "" ? null : Number(raw),
            });
          }}
          className="mt-1 w-full rounded-xl border border-ga-border bg-ga-elevated px-3 py-2 text-base outline-none focus:border-ga-lime"
        />
      </label>
      <label className="block text-sm text-ga-muted">
        Commentaire
        <textarea
          disabled={disabled}
          value={draft.comment}
          onChange={(event) =>
            onChange({ ...draft, comment: event.target.value })
          }
          rows={2}
          className="mt-1 w-full rounded-xl border border-ga-border bg-ga-elevated px-3 py-2 text-base outline-none focus:border-ga-lime"
        />
      </label>
    </div>
  );
}
