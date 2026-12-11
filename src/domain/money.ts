/**
 * Money is always an integer number of minor units (cents) plus an ISO 4217
 * currency code. Never store floats for prices.
 */
export type Currency = "EUR" | "BAM" | "RSD" | "CHF" | "HUF" | "PLN" | "CZK";

export type Money = { amount: number; currency: Currency };

export const money = (amount: number, currency: Currency): Money => ({
  amount: Math.round(amount),
  currency,
});

export function formatMoney(m: Money, locale: string, opts: { cents?: boolean } = {}) {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: m.currency,
    minimumFractionDigits: opts.cents ? 2 : 0,
    maximumFractionDigits: opts.cents ? 2 : 0,
  }).format(m.amount / 100);
}
