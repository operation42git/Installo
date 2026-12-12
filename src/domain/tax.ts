import type { Currency } from "./money";

/**
 * Per-country configuration. Add a country here to sell in it: VAT rate,
 * default currency and locale. Rates are basis points (2500 = 25 %).
 */
export type CountryCode = "HR" | "SI" | "BA" | "RS" | "ME" | "AT";

export type CountryConfig = {
  code: CountryCode;
  currency: Currency;
  locale: string;
  vatBp: number;
  vatLabel: string;
  timeZone: string;
};

export const COUNTRIES: Record<CountryCode, CountryConfig> = {
  HR: { code: "HR", currency: "EUR", locale: "hr-HR", vatBp: 2500, vatLabel: "PDV", timeZone: "Europe/Zagreb" },
  SI: { code: "SI", currency: "EUR", locale: "sl-SI", vatBp: 2200, vatLabel: "DDV", timeZone: "Europe/Ljubljana" },
  BA: { code: "BA", currency: "BAM", locale: "bs-BA", vatBp: 1700, vatLabel: "PDV", timeZone: "Europe/Sarajevo" },
  RS: { code: "RS", currency: "RSD", locale: "sr-Latn-RS", vatBp: 2000, vatLabel: "PDV", timeZone: "Europe/Belgrade" },
  ME: { code: "ME", currency: "EUR", locale: "sr-Latn-ME", vatBp: 2100, vatLabel: "PDV", timeZone: "Europe/Podgorica" },
  AT: { code: "AT", currency: "EUR", locale: "de-AT", vatBp: 2000, vatLabel: "USt", timeZone: "Europe/Vienna" },
};

/** Net amount (cents) to gross, rounded to whole cents. */
export const gross = (net: number, vatBp: number) => Math.round((net * (10000 + vatBp)) / 10000);
/** Gross amount (cents) to net. */
export const net = (grossAmount: number, vatBp: number) => Math.round((grossAmount * 10000) / (10000 + vatBp));
