"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { DashboardData, DashboardTodo } from "@/lib/dashboard";
import { formatHeaderDate } from "@/lib/dates";
import {
  SESSION_REMINDER_SUBJECT,
  sessionReminderMessage,
  whatsappUrl,
} from "@/lib/phone";
import { StatusPill } from "@/components/coach/StatusPill";
import {
  IconBell,
  IconCalendar,
  IconCheck,
  IconClock,
  IconFile,
  IconUser,
  IconUsers,
  IconWhatsApp,
} from "@/components/icons";
import { useI18n } from "@/lib/i18n/context";
import { intlLocale } from "@/lib/i18n/server-safe";

type TodoGroup = {
  athleteId: string;
  firstName: string;
  todos: DashboardTodo[];
};

function groupTodosByAthlete(
  todos: DashboardTodo[],
  athletes: DashboardData["athletes"],
  fallbackName: string,
): TodoGroup[] {
  const nameById = new Map(
    athletes.map((athlete) => [athlete.id, athlete.firstName]),
  );
  const groups: TodoGroup[] = [];
  const indexById = new Map<string, number>();

  for (const todo of todos) {
    const existing = indexById.get(todo.athleteId);
    if (existing != null) {
      groups[existing].todos.push(todo);
      continue;
    }
    indexById.set(todo.athleteId, groups.length);
    groups.push({
      athleteId: todo.athleteId,
      firstName: nameById.get(todo.athleteId) ?? fallbackName,
      todos: [todo],
    });
  }

  return groups;
}

export function DashboardView({
  data,
  coachFirstName,
}: {
  data: DashboardData;
  coachFirstName: string;
}) {
  const { t, locale } = useI18n();
  const { athletes, todos, kpis } = data;
  const todoGroups = groupTodosByAthlete(todos, athletes, t.common.athlete);

  return (
    <div className="flex flex-1 flex-col gap-6 p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">
          {formatHeaderDate(undefined, intlLocale(locale))}
        </h1>
        <Link
          href="/editeur"
          className="rounded-lg bg-ga-lime px-4 py-2 text-sm font-semibold text-black hover:bg-lime-300"
        >
          {t.dashboard.newProgram}
        </Link>
      </header>

      <section className="grid grid-cols-4 gap-3">
        <Kpi
          icon={<IconUsers className="h-4 w-4" />}
          value={kpis.active}
          label={t.dashboard.activeAthletes}
        />
        <Kpi
          icon={<IconCheck className="h-4 w-4 text-ga-lime" />}
          value={kpis.upToDate}
          label={t.dashboard.upToDate}
        />
        <Kpi
          icon={<IconClock className="h-4 w-4 text-ga-amber" />}
          value={kpis.late}
          label={t.dashboard.lateLogging}
        />
        <Kpi
          icon={<IconCalendar className="h-4 w-4 text-ga-blue" />}
          value={kpis.toPrepare}
          label={t.dashboard.programToPrepare}
        />
      </section>

      <section className="rounded-xl border border-ga-border bg-ga-card">
        <div className="flex items-center justify-between px-5 py-4">
          <h2 className="text-base font-semibold">{t.dashboard.myAthletes}</h2>
          <Link href="/sportifs" className="text-sm text-ga-muted hover:text-ga-fg">
            {t.common.manage}
          </Link>
        </div>
        {athletes.length === 0 ? (
          <div className="px-5 pb-6 text-sm text-ga-muted">
            {t.dashboard.noAthletes}{" "}
            <Link href="/sportifs" className="text-ga-lime hover:underline">
              {t.dashboard.addAthlete}
            </Link>
          </div>
        ) : (
          <div className="ga-table-wrap overflow-x-auto">
            <table className="ga-table w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="px-5 py-3 font-medium">{t.common.athlete}</th>
                  <th className="px-5 py-3 font-medium">{t.common.goal}</th>
                  <th className="px-5 py-3 font-medium">{t.dashboard.lastSession}</th>
                  <th className="px-5 py-3 font-medium">{t.common.status}</th>
                  <th className="px-5 py-3 font-medium">{t.dashboard.week}</th>
                  <th className="px-5 py-3 font-medium">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {athletes.map((athlete) => {
                  const reminderBody = sessionReminderMessage(
                    athlete.firstName,
                    coachFirstName,
                  );
                  const waHref = whatsappUrl(athlete.phone, reminderBody);
                  return (
                    <tr key={athlete.id}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ga-elevated text-xs font-semibold">
                            {athlete.initials}
                          </span>
                          <span className="font-medium">{athlete.firstName}</span>
                        </div>
                      </td>
                      <td className="max-w-56 truncate px-5 py-3 text-ga-muted">
                        {athlete.goal || "-"}
                      </td>
                      <td className="px-5 py-3 text-ga-muted">
                        {athlete.lastSessionLabel ?? "-"}
                      </td>
                      <td className="px-5 py-3">
                        <StatusPill status={athlete.status} />
                      </td>
                      <td className="px-5 py-3 text-ga-muted">
                        {athlete.weekTotal > 0
                          ? `${athlete.weekDone}/${athlete.weekTotal}`
                          : "-"}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`mailto:${athlete.email}?subject=${encodeURIComponent(SESSION_REMINDER_SUBJECT)}&body=${encodeURIComponent(reminderBody)}`}
                            title={t.dashboard.remindEmail}
                            className="rounded-md p-1.5 text-ga-muted hover:bg-ga-elevated hover:text-ga-fg"
                          >
                            <IconBell className="h-4 w-4" />
                          </a>
                          {waHref ? (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={t.dashboard.remindWhatsApp}
                              className="rounded-md p-1.5 text-ga-muted hover:bg-ga-elevated hover:text-ga-fg"
                            >
                              <IconWhatsApp className="h-4 w-4" />
                            </a>
                          ) : null}
                          <Link
                            href={`/editeur?athlete=${athlete.id}`}
                            title={t.dashboard.viewProgram}
                            className="rounded-md p-1.5 text-ga-muted hover:bg-ga-elevated hover:text-ga-fg"
                          >
                            <IconFile className="h-4 w-4" />
                          </Link>
                          <Link
                            href={`/sportifs/${athlete.id}`}
                            title={t.dashboard.athleteSheet}
                            className="rounded-md p-1.5 text-ga-muted hover:bg-ga-elevated hover:text-ga-fg"
                          >
                            <IconUser className="h-4 w-4" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-base font-semibold">{t.dashboard.todoToday}</h2>
        {todoGroups.length === 0 ? (
          <p className="text-sm text-ga-muted">{t.dashboard.nothingBlocking}</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {todoGroups.map((group) => (
              <article
                key={group.athleteId}
                className="rounded-xl border border-ga-border bg-ga-card p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{group.firstName}</h3>
                  <Link
                    href={`/sportifs/${group.athleteId}`}
                    className="text-xs text-ga-muted hover:text-ga-lime"
                  >
                    {t.dashboard.sheet}
                  </Link>
                </div>
                <ul className="flex flex-col gap-3">
                  {group.todos.map((todo) => (
                    <li
                      key={todo.id}
                      className="border-t border-ga-border pt-3 first:border-t-0 first:pt-0"
                    >
                      <StatusPill status={todo.kind} />
                      <p className="mt-2 text-sm font-medium">{todo.title}</p>
                      <p className="mt-1 text-sm text-ga-muted">{todo.detail}</p>
                      <Link
                        href={todo.href}
                        className="mt-2 inline-block text-sm text-ga-muted hover:text-ga-lime"
                      >
                        {t.dashboard.open}
                      </Link>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Kpi({
  icon,
  value,
  label,
}: {
  icon: ReactNode;
  value: number;
  label: string;
}) {
  return (
    <div className="rounded-xl border border-ga-border bg-ga-card px-4 py-4">
      <div className="mb-3 text-ga-muted">{icon}</div>
      <p className="text-2xl font-semibold">{value}</p>
      <p className="mt-1 text-sm text-ga-muted">{label}</p>
    </div>
  );
}
