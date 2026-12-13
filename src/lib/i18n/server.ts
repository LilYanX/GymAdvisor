import { cookies } from "next/headers";
import { getDictionary } from "@/lib/i18n/dictionaries";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  parseLocale,
  type Locale,
} from "@/lib/i18n/locale";

export async function getServerLocale(): Promise<Locale> {
  try {
    const jar = await cookies();
    return parseLocale(jar.get(LOCALE_COOKIE)?.value);
  } catch {
    return DEFAULT_LOCALE;
  }
}

export async function getServerDictionary() {
  const locale = await getServerLocale();
  return { locale, t: getDictionary(locale) };
}

export { intlLocale } from "@/lib/i18n/server-safe";
