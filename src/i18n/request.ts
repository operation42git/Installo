import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

/**
 * UI language: cookie "locale" (switch in the header), default Croatian.
 * Add a language by adding messages/<code>.json and listing it here.
 */
export const LOCALES = ["hr", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export default getRequestConfig(async () => {
  const c = (await cookies()).get("locale")?.value;
  const locale: Locale = (LOCALES as readonly string[]).includes(c ?? "") ? (c as Locale) : "hr";
  return { locale, messages: (await import(`../../messages/${locale}.json`)).default };
});
