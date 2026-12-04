"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type ClockMode = "up" | "down";

type Options = {
  /** Durée totale en ms pour un countdown ; en mode up = cap optionnel. */
  durationMs?: number;
  mode?: ClockMode;
  tickMs?: number;
  onPhaseEnd?: () => void;
  onMinuteTick?: (minuteIndex: number) => void;
  soundEnabled?: boolean;
  /** Clé localStorage : survit au refresh / pull-to-refresh. */
  persistKey?: string;
};

type PersistedClock = {
  v: 1;
  accumulatedMs: number;
  /** Epoch ms du dernier start/resume ; null si en pause. */
  runningStartedAt: number | null;
  lastMinute: number;
  ended: boolean;
};

function beep(enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    void ctx.resume();
  } catch {
    // ignore
  }
}

function nowMs() {
  return Date.now();
}

function readPersisted(key: string | undefined): PersistedClock | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedClock;
    if (parsed?.v !== 1 || typeof parsed.accumulatedMs !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writePersisted(key: string | undefined, value: PersistedClock) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota / private mode
  }
}

function clearPersisted(key: string | undefined) {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

function elapsedFrom(
  persisted: Pick<PersistedClock, "accumulatedMs" | "runningStartedAt">,
) {
  if (persisted.runningStartedAt != null) {
    return persisted.accumulatedMs + (nowMs() - persisted.runningStartedAt);
  }
  return persisted.accumulatedMs;
}

/**
 * Horloge basée sur timestamps absolus (Date.now) :
 * survit au sleep d’écran et au refresh de page si `persistKey` est fourni.
 */
export function useBlockClock({
  durationMs = 0,
  mode = "down",
  tickMs = 200,
  onPhaseEnd,
  onMinuteTick,
  soundEnabled = true,
  persistKey,
}: Options) {
  const [running, setRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [restored, setRestored] = useState(() => !persistKey);
  const startedAtRef = useRef<number | null>(null);
  const accumulatedRef = useRef(0);
  const lastMinuteRef = useRef(-1);
  const endedRef = useRef(false);
  const persistKeyRef = useRef(persistKey);
  persistKeyRef.current = persistKey;
  const phaseEndFiredRef = useRef(false);

  const handlePhaseEnd = useEffectEvent(() => {
    onPhaseEnd?.();
  });
  const handleMinuteTick = useEffectEvent((minuteIndex: number) => {
    onMinuteTick?.(minuteIndex);
  });

  function persistSnapshot(
    next: Partial<PersistedClock> &
      Pick<PersistedClock, "accumulatedMs" | "runningStartedAt">,
  ) {
    writePersisted(persistKeyRef.current, {
      v: 1,
      lastMinute: lastMinuteRef.current,
      ended: endedRef.current,
      ...next,
    });
  }

  // Restauration post-hydratation (évite mismatch SSR).
  useEffect(() => {
    if (!persistKey) {
      setRestored(true);
      return;
    }
    setRestored(false);
    const saved = readPersisted(persistKey);
    if (!saved) {
      setRestored(true);
      return;
    }

    lastMinuteRef.current = saved.lastMinute;
    endedRef.current = saved.ended;
    accumulatedRef.current = saved.accumulatedMs;

    let next = elapsedFrom(saved);
    const hitCap = durationMs > 0 && next >= durationMs;

    if (hitCap) {
      next = durationMs;
      startedAtRef.current = null;
      accumulatedRef.current = durationMs;
      endedRef.current = true;
      setElapsedMs(durationMs);
      setRunning(false);
      persistSnapshot({
        accumulatedMs: durationMs,
        runningStartedAt: null,
        ended: true,
        lastMinute: lastMinuteRef.current,
      });
      if (!saved.ended && !phaseEndFiredRef.current) {
        phaseEndFiredRef.current = true;
        handlePhaseEnd();
      }
    } else if (saved.runningStartedAt != null) {
      startedAtRef.current = saved.runningStartedAt;
      setElapsedMs(next);
      setRunning(true);
    } else {
      startedAtRef.current = null;
      setElapsedMs(next);
      setRunning(false);
    }

    setRestored(true);
    // Restaure une seule fois par clé.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistKey]);

  useEffect(() => {
    if (!restored || !running) return;

    const tick = () => {
      const startedAt = startedAtRef.current;
      if (startedAt == null) return;
      const next = accumulatedRef.current + (nowMs() - startedAt);
      setElapsedMs(next);

      const minuteIndex = Math.floor(next / 60_000);
      if (minuteIndex > lastMinuteRef.current) {
        lastMinuteRef.current = minuteIndex;
        if (minuteIndex > 0) {
          beep(soundEnabled);
          handleMinuteTick(minuteIndex);
        }
      }

      const hitCap = durationMs > 0 && next >= durationMs;

      if (hitCap) {
        if (!endedRef.current) {
          endedRef.current = true;
          beep(soundEnabled);
          setRunning(false);
          startedAtRef.current = null;
          accumulatedRef.current = durationMs;
          setElapsedMs(durationMs);
          persistSnapshot({
            accumulatedMs: durationMs,
            runningStartedAt: null,
            ended: true,
            lastMinute: lastMinuteRef.current,
          });
          handlePhaseEnd();
        }
      } else {
        persistSnapshot({
          accumulatedMs: accumulatedRef.current,
          runningStartedAt: startedAt,
          lastMinute: lastMinuteRef.current,
          ended: endedRef.current,
        });
      }
    };

    tick();
    const id = window.setInterval(tick, tickMs);

    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [restored, running, durationMs, mode, tickMs, soundEnabled]);

  function start() {
    if (running) return;
    endedRef.current = false;
    const startedAt = nowMs();
    startedAtRef.current = startedAt;
    setRunning(true);
    persistSnapshot({
      accumulatedMs: accumulatedRef.current,
      runningStartedAt: startedAt,
      ended: false,
    });
  }

  function pause() {
    if (!running || startedAtRef.current == null) return;
    accumulatedRef.current += nowMs() - startedAtRef.current;
    startedAtRef.current = null;
    setElapsedMs(accumulatedRef.current);
    setRunning(false);
    persistSnapshot({
      accumulatedMs: accumulatedRef.current,
      runningStartedAt: null,
    });
  }

  function reset() {
    startedAtRef.current = null;
    accumulatedRef.current = 0;
    lastMinuteRef.current = -1;
    endedRef.current = false;
    phaseEndFiredRef.current = false;
    setElapsedMs(0);
    setRunning(false);
    clearPersisted(persistKeyRef.current);
  }

  const remainingMs =
    mode === "down" ? Math.max(0, durationMs - elapsedMs) : elapsedMs;

  return {
    running,
    elapsedMs,
    remainingMs,
    start,
    pause,
    reset,
    setRunning,
  };
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function blockClockStorageKey(blockId: string, suffix?: string) {
  return suffix
    ? `ga-block-clock:${blockId}:${suffix}`
    : `ga-block-clock:${blockId}`;
}
