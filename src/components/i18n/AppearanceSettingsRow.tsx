"use client";

import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { useI18n } from "@/lib/i18n/context";

export function AppearanceSettingsRow() {
  const { t } = useI18n();

  return (
    <div className="flex items-center justify-between gap-3 border-t border-ga-border px-4 py-3.5">
      <p className="text-sm font-medium">{t.common.appearance}</p>
      <ThemeToggle />
    </div>
  );
}
