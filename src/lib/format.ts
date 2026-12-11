import { formatMoney, type Currency } from "@/domain/money";

/** Money formatter bound to a company's currency and country locale. */
export type Fmt = (cents: number) => string;
export const makeFmt = (currency: Currency, intlLocale: string): Fmt => (cents) =>
  formatMoney({ amount: cents, currency }, intlLocale);

export const fmtKw = (kw: number, locale: string) =>
  `${new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(kw)} kW`;
