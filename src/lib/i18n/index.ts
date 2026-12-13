export { LocaleProvider, useI18n } from "@/lib/i18n/context";
export {
  getDictionary,
  dictionaries,
  weekdayName,
  weekdayShortName,
  type Dictionary,
} from "@/lib/i18n/dictionaries";
export {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  LOCALES,
  localeInitScript,
  parseLocale,
  type Locale,
} from "@/lib/i18n/locale";
export { getServerLocale, getServerDictionary } from "@/lib/i18n/server";
export { intlLocale } from "@/lib/i18n/server-safe";
