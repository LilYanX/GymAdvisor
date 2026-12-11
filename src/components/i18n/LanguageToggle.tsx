"use client";

import { useI18n } from "@/lib/i18n/context";
import type { Locale } from "@/lib/i18n/types";

export function LanguageToggle({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  function select(next: Locale) {
    if (next === locale) return;
    setLocale(next);
  }

  return (
    <div
      role="group"
      aria-label={t.common.language}
      className={`inline-flex items-center rounded-lg border border-ga-border bg-ga-elevated p-0.5 text-xs font-semibold ${className}`}
    >
      <button
        type="button"
        onClick={() => select("fr")}
        aria-pressed={locale === "fr"}
        className={`rounded-md px-2.5 py-1 transition ${
          locale === "fr"
            ? "bg-ga-lime text-black"
            : "text-ga-muted hover:text-ga-fg"
        }`}
      >
        FR
      </button>
      <button
        type="button"
        onClick={() => select("en")}
        aria-pressed={locale === "en"}
        className={`rounded-md px-2.5 py-1 transition ${
          locale === "en"
            ? "bg-ga-lime text-black"
            : "text-ga-muted hover:text-ga-fg"
        }`}
      >
        EN
      </button>
    </div>
  );
}
