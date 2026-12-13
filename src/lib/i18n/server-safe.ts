import type { Locale } from "@/lib/i18n/types";

/** Safe to import from client components (no next/headers). */
export function intlLocale(locale: Locale): string {
  return locale === "en" ? "en-GB" : "fr-FR";
}
