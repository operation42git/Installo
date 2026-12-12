import { PIPE_SIZES, type MaterialLine } from "@/domain/materials";
import { formatMoney, type Currency } from "@/domain/money";

type T = (key: string, values?: Record<string, string | number>) => string;

/** Display name of a material line; `t` is the "materials" translations. */
export function materialName(t: T, l: Pick<MaterialLine, "key" | "custom" | "name">) {
  if (l.custom) return l.name ?? "";
  return t(`name.${l.key}`, { size: l.key in PIPE_SIZES ? PIPE_SIZES[l.key as keyof typeof PIPE_SIZES] : "" });
}

/** "12 m", "2 kom": quantity with its unit, in the country's number format. */
export function materialQty(t: T, l: Pick<MaterialLine, "qty" | "unit">, intlLocale: string) {
  return `${new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 2 }).format(l.qty)} ${t(`unit.${l.unit}`)}`;
}

/** Material amounts are small, so they keep their cents. */
export const fmtCents = (currency: Currency, intlLocale: string) => (cents: number) =>
  formatMoney({ amount: cents, currency }, intlLocale, { cents: true });
