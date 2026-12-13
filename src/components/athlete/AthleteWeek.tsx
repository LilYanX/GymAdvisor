"use client";

import Link from "next/link";
import type { AthleteProgram } from "@/lib/athlete-types";
import { useI18n } from "@/lib/i18n/context";
import { weekdayShortName } from "@/lib/i18n/dictionaries";

export function AthleteWeek({ data }: { data: AthleteProgram }) {
  const { t } = useI18n();

  return (
    <div className="px-5 pb-6 pt-8">
      <h1 className="text-3xl font-semibold">
        {t.athleteUi.week}{" "}
        {data.week?.week_number ?? data.athlete.current_week}
      </h1>

      {data.days.length === 0 ? null : (
        <div className="mt-6 flex flex-col gap-3">
          {data.days.map((day) => {
            const session = day.session;
            const href =
              session.session_type === "workout" ||
              session.session_type === "optional"
                ? `/app/programme/seance/${session.id}`
                : undefined;
            const badge =
              day.kind === "completed"
                ? { label: t.status.done, className: "bg-ga-lime/15 text-ga-lime" }
                : day.kind === "rest"
                  ? {
                      label: t.status.rest,
                      className:
                        "border border-dashed border-ga-muted text-ga-muted",
                    }
                  : day.kind === "today"
                    ? {
                        label: t.status.today,
                        className: "bg-ga-lime/15 text-ga-lime",
                      }
                    : session.session_type === "optional"
                      ? {
                          label: t.common.optional,
                          className: "bg-ga-blue/15 text-ga-blue",
                        }
                      : {
                          label: t.status.upcoming,
                          className: "bg-ga-elevated text-ga-muted",
                        };

            const details =
              session.session_type === "rest"
                ? session.rest_details
                : session.estimated_minutes && day.kind !== "completed"
                  ? `~${session.estimated_minutes} min`
                  : null;

            const content = (
              <article className="rounded-2xl border border-ga-border bg-ga-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-ga-muted">
                    {weekdayShortName(t, session.weekday)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                </div>
                <h2 className="mt-2 font-semibold">{session.title}</h2>
                {details ? (
                  <p className="mt-1 text-sm text-ga-muted">{details}</p>
                ) : null}
              </article>
            );

            return href ? (
              <Link key={session.id} href={href}>
                {content}
              </Link>
            ) : (
              <div key={session.id}>{content}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
