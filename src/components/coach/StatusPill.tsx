"use client";

import type { AthleteStatus } from "@/lib/dashboard-types";
import { useI18n } from "@/lib/i18n/context";

const TONES: Record<AthleteStatus, string> = {
  late: "bg-ga-amber/15 text-ga-amber",
  prepare: "bg-ga-blue/15 text-ga-blue",
  payment: "bg-ga-red/15 text-ga-red",
  two_left: "bg-ga-amber/15 text-ga-amber",
  feeling: "bg-ga-red/15 text-ga-red",
  up_to_date: "bg-ga-lime/15 text-ga-lime",
};

export function StatusPill({ status }: { status: AthleteStatus }) {
  const { t } = useI18n();
  const labels: Record<AthleteStatus, string> = {
    late: t.status.late,
    prepare: t.status.prepare,
    payment: t.status.paymentPending,
    two_left: t.status.twoLeft,
    feeling: t.status.lowFeeling,
    up_to_date: t.status.upToDate,
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${TONES[status]}`}
    >
      {labels[status]}
    </span>
  );
}
