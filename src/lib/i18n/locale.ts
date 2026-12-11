import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  LOCALES,
  type Locale,
} from "@/lib/i18n/types";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as string[]).includes(value);
}

export function parseLocale(value: string | null | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** Script inline pour appliquer `lang` avant hydratation (évite un flash). */
export const localeInitScript = `(function(){try{var k='${LOCALE_STORAGE_KEY}';var c='${LOCALE_COOKIE}';var v=localStorage.getItem(k);if(v!=='fr'&&v!=='en'){var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=([^;]*)/);v=m?decodeURIComponent(m[1]):'fr';}if(v!=='fr'&&v!=='en')v='fr';document.documentElement.lang=v;document.cookie=c+'='+v+';path=/;max-age=31536000;samesite=lax';}catch(e){}})();`;

export { LOCALE_COOKIE, LOCALE_STORAGE_KEY, DEFAULT_LOCALE, LOCALES };
export type { Locale };
