"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type {
  AthleteDay,
  AthleteExercise,
  AthleteProgram,
} from "@/lib/athlete-types";
import {
  groupWorkoutExercises,
  workoutGroupItems,
  type WorkoutGroup,
} from "@/lib/workout-groups";
import {
  formatIntensity,
  formatPrescriptionQuantity,
  type BlockType,
  type IntensityKind,
} from "@/lib/labels";
import { formatDayMonth } from "@/lib/dates";
import { FixedBottomBar } from "@/components/layout/FixedBottomBar";
import { ExercisePreviewSheet } from "@/components/athlete/ExercisePreviewSheet";
import { SkipSessionButton } from "@/components/athlete/SkipSessionButton";
import { IconPlay } from "@/components/icons";
import { useI18n } from "@/lib/i18n/context";
import {
  weekdayName,
  weekdayShortName,
  type Dictionary,
} from "@/lib/i18n/dictionaries";
import { intlLocale } from "@/lib/i18n/server-safe";

function isTrackable(day: AthleteDay): boolean {
  return (
    day.session.session_type === "workout" ||
    day.session.session_type === "optional"
  );
}

function blocLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

function tabLabel(
  day: AthleteDay,
  index: number,
  t: Dictionary,
  dateLocale: string,
): string {
  const letter = blocLetter(index);
  const weekday = weekdayShortName(t, day.session.weekday).toLowerCase();
  if (day.session.scheduled_date) {
    return `${letter} - ${weekday}. ${formatDayMonth(day.session.scheduled_date, dateLocale)}`;
  }
  return `${letter} - ${weekday}.`;
}

function dateHeading(
  day: AthleteDay,
  t: Dictionary,
  dateLocale: string,
): string {
  if (day.session.scheduled_date) {
    return `${weekdayName(t, day.session.weekday)} ${formatDayMonth(day.session.scheduled_date, dateLocale)}`;
  }
  return weekdayName(t, day.session.weekday);
}

function ctaLabel(day: AthleteDay, t: Dictionary): string {
  if (day.kind === "completed") return t.athleteUi.reviewSession;
  if (day.session.log?.started_at) return t.athleteUi.continueSession;
  return t.athleteUi.startSession;
}

export function AthleteProgramView({ data }: { data: AthleteProgram }) {
  const { t, locale } = useI18n();
  const dateLocale = intlLocale(locale);
  const searchParams = useSearchParams();
  const trackable = useMemo(() => data.days.filter(isTrackable), [data.days]);
  const requestedId = searchParams.get("session");
  const [selectedId, setSelectedId] = useState<string | null>(
    () =>
      (requestedId &&
        trackable.find((day) => day.session.id === requestedId)?.session.id) ||
      trackable.find((day) => day.kind === "today")?.session.id ||
      trackable.find((day) => day.kind === "upcoming" || day.kind === "missed")
        ?.session.id ||
      trackable[0]?.session.id ||
      null,
  );
  const [preview, setPreview] = useState<AthleteExercise | null>(null);

  const selected =
    trackable.find((day) => day.session.id === selectedId) ?? trackable[0] ?? null;

  const groups = useMemo(
    () =>
      selected
        ? groupWorkoutExercises(
            selected.session.exercises,
            selected.session.blocks ?? [],
            selected.session.blockLogs ?? [],
          )
        : [],
    [selected],
  );

  if (trackable.length === 0) {
    return (
      <div className="px-5 pb-8 pt-8">
        <h1 className="text-3xl font-semibold tracking-tight">
          {t.athleteUi.program}
        </h1>
        <p className="mt-1.5 text-sm text-ga-muted">
          {t.athleteUi.week}{" "}
          {data.week?.week_number ?? data.athlete.current_week} /{" "}
          {data.athlete.total_weeks}
        </p>
        <p className="mt-8 text-sm text-ga-muted">
          {t.athleteUi.noSessionScheduled}
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="px-5 pb-52 pt-8">
        <h1 className="text-3xl font-semibold tracking-tight">
          {t.athleteUi.program}
        </h1>
        <p className="mt-1.5 text-sm text-ga-muted">
          {t.athleteUi.week}{" "}
          {data.week?.week_number ?? data.athlete.current_week} /{" "}
          {data.athlete.total_weeks} · {trackable.length}{" "}
          {t.common.session.toLowerCase()}
          {trackable.length > 1 && locale === "fr" ? "s" : ""}
          {trackable.length > 1 && locale === "en" ? "s" : ""}
        </p>

        <div className="ga-scrollbar-hidden mt-6 flex gap-3 overflow-x-auto pb-1">
          {trackable.map((day, index) => {
            const active = day.session.id === selected?.session.id;
            return (
              <button
                key={day.session.id}
                type="button"
                onClick={() => setSelectedId(day.session.id)}
                className={`shrink-0 rounded-2xl px-5 py-3 text-base font-semibold transition ${
                  active
                    ? "bg-ga-lime text-black"
                    : "bg-ga-elevated text-ga-muted hover:text-ga-fg"
                }`}
              >
                {tabLabel(day, index, t, dateLocale)}
              </button>
            );
          })}
        </div>

        {selected ? (
          <section className="mt-7">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-semibold leading-tight">
                {selected.session.title}
              </h2>
              <p className="shrink-0 pt-1.5 text-base text-ga-muted">
                {dateHeading(selected, t, dateLocale)}
              </p>
            </div>

            <div className="mt-6 space-y-5">
              {groups.map((group, groupIndex) => (
                <BlocSummary
                  key={
                    group.kind === "single"
                      ? group.item.id
                      : group.items.map((item) => item.id).join("-")
                  }
                  group={group}
                  groupIndex={groupIndex}
                  onSelect={setPreview}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>

      {selected ? (
        <FixedBottomBar offsetClass="bottom-14" variant="athlete">
          <div className="flex w-full flex-col gap-2">
            <Link
              href={`/app/seance/${selected.session.id}`}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-ga-lime py-4 text-lg font-semibold text-black hover:bg-lime-300"
            >
              ▶ {ctaLabel(selected, t)}
            </Link>
            {selected.kind !== "completed" ? (
              <SkipSessionButton sessionId={selected.session.id} />
            ) : null}
          </div>
        </FixedBottomBar>
      ) : null}

      <ExercisePreviewSheet
        open={preview != null}
        onClose={() => setPreview(null)}
        name={preview?.exercise?.name ?? t.common.exercise}
        videoUrl={preview?.exercise?.video_url}
        prescription=""
        details={null}
        cues={preview?.exercise?.cues}
      />
    </>
  );
}

function BlocSummary({
  group,
  groupIndex,
  onSelect,
}: {
  group: WorkoutGroup;
  groupIndex: number;
  onSelect: (item: AthleteExercise) => void;
}) {
  const { t } = useI18n();
  const letter = blocLetter(groupIndex);
  const items = workoutGroupItems(group);
  const blockType =
    group.kind === "block" ? group.block.block_type : "classic";
  const blockLabel =
    blockType !== "classic"
      ? t.labels.blockTypes[blockType as BlockType]
      : group.kind === "superset" ||
          (group.kind === "block" && group.items.length > 1)
        ? t.athleteUi.superset
        : null;

  return (
    <div>
      <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-ga-muted">
        {t.athleteUi.block} {groupIndex + 1}
        {blockLabel ? ` — ${blockLabel}` : ""}
      </p>
      <ul className="space-y-2">
        {items.map((item, itemIndex) => {
          const prescription = formatPrescriptionQuantity(
            item.sets_count,
            item.target_reps,
            item.target_unit ?? "reps",
            item.target_secondary_reps ?? null,
          );
          const intensity = formatIntensity(
            item.intensity_kind as IntensityKind | null,
            item.intensity_value,
          );
          const cadence =
            item.target_cadence != null ? `${item.target_cadence} spm` : null;
          const detail = [prescription, intensity, cadence]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={item.id} className="flex items-center gap-2.5">
              <span className="min-w-0 flex-1 text-lg text-ga-fg">
                <span className="text-ga-muted">
                  {letter}
                  {itemIndex + 1}){" "}
                </span>
                <span className="font-medium">
                  {item.exercise?.name ?? t.common.exercise}
                </span>
                <span className="mt-0.5 block text-base text-ga-muted">
                  {detail}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onSelect(item)}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                  item.exercise?.video_url
                    ? "bg-ga-lime/15 text-ga-lime"
                    : "bg-ga-elevated text-ga-muted"
                }`}
                title={t.athleteUi.seeVideo}
              >
                <IconPlay className="h-5 w-5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
