"use client";

import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import { useI18n } from "@/lib/i18n/context";

export function LanguageSettingsRow() {
  const { t } = useI18n();

  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <p className="text-sm font-medium">{t.common.language}</p>
      <LanguageToggle />
    </div>
  );
}
