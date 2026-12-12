"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { nanoid } from "nanoid";
import { Loader2, Plus, RotateCcw, Trash2, Undo2, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { MaterialEdits, MaterialKey, MaterialLine, MaterialUnit } from "@/domain/materials";
import type { Currency } from "@/domain/money";
import { fmtCents, materialName } from "@/lib/materials";
import { saveMaterials } from "@/server/actions";
import { cn } from "@/lib/utils";

const toUnits = (cents: number) => String(cents / 100);
const toCents = (v: string) => Math.max(0, Math.round(parseFloat(v.replace(",", ".")) * 100) || 0);
const toNum = (v: string) => Math.max(0, Math.round((parseFloat(v.replace(",", ".")) || 0) * 100) / 100);

/**
 * The installer's view of the installation material: proposed lines from the
 * job, editable quantity and price, remove/restore, own lines. Every change
 * is saved at once and the server recomputes the list.
 */
export function MaterialsEditor({ projectId, lines, edits, allowanceBp, total, itemised, currency, intlLocale, hidePrices = false }: {
  projectId: string; lines: MaterialLine[]; edits: MaterialEdits; allowanceBp: number; total: number;
  itemised: boolean; currency: Currency; intlLocale: string;
  /** Installers: quantities and lines only; the server keeps the prices. */
  hidePrices?: boolean;
}) {
  const t = useTranslations("materials");
  const fmt = fmtCents(currency, intlLocale);
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState({ name: "", unit: "pcs" as MaterialUnit, qty: "1", price: "" });
  const num = (n: number) => new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 2 }).format(n);

  const save = (next: MaterialEdits) => start(() => saveMaterials(projectId, next));
  const patch = (l: MaterialLine, p: { qty?: number; unitPrice?: number; removed?: boolean }) => {
    if (l.custom) {
      if (p.removed) return save({ ...edits, custom: (edits.custom ?? []).filter((c) => c.id !== l.key) });
      return save({ ...edits, custom: (edits.custom ?? []).map((c) => (c.id === l.key ? { ...c, ...p } : c)) });
    }
    const key = l.key as MaterialKey;
    save({ ...edits, lines: { ...edits.lines, [key]: { ...edits.lines?.[key], ...p } } });
  };
  const addCustom = () => {
    if (!draft.name.trim()) return;
    save({ ...edits, custom: [...(edits.custom ?? []), { id: nanoid(8), name: draft.name.trim(), unit: draft.unit, qty: toNum(draft.qty), unitPrice: toCents(draft.price) }] });
    setDraft({ name: "", unit: "pcs", qty: "1", price: "" });
  };
  const hasEdits = Object.keys(edits).length > 0;

  return (
    <Card className="flex flex-col">
      <div className="flex items-start gap-3 border-b p-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-700"><Wrench className="size-4" /></span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold">{t("title")}</span>
          <span className="text-xs text-muted-foreground">{hidePrices ? t("hintNoPrices") : t("hint")}</span>
          {!itemised && !hidePrices && <span className="text-xs text-amber-700">{t("includedNote")}</span>}
        </div>
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      </div>

      <div className="flex flex-col divide-y">
        {lines.length === 0 && <span className="p-4 text-sm text-muted-foreground">—</span>}
        {lines.map((l) => (
          <div key={`${l.key}-${l.qty}-${l.unitPrice}-${l.removed}`} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5", l.removed && "opacity-50")}>
            <div className="flex min-w-0 flex-1 basis-56 flex-col leading-tight">
              <span className={cn("text-sm", l.removed && "line-through")}>{materialName(t, l)}</span>
              {!l.custom && l.edited && l.baseQty > 0 && (
                <span className="text-xs text-muted-foreground">{t("proposed", { qty: num(l.baseQty), unit: t(`unit.${l.unit}`) })}</span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative w-24">
                <Input aria-label={t("qty")} inputMode="decimal" disabled={l.removed} defaultValue={String(l.qty)}
                  onBlur={(e) => { const v = toNum(e.target.value); if (v !== l.qty) patch(l, { qty: v }); }} className="h-9 pr-9 text-right" />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{t(`unit.${l.unit}`)}</span>
              </div>
              {!hidePrices && <>
                <span className="text-xs text-muted-foreground">×</span>
                <div className="relative w-28">
                  <Input aria-label={t("unitPrice")} inputMode="decimal" disabled={l.removed} defaultValue={toUnits(l.unitPrice)}
                    onBlur={(e) => { const v = toCents(e.target.value); if (v !== l.unitPrice) patch(l, { unitPrice: v }); }} className="h-9 pr-10 text-right" />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{currency}</span>
                </div>
              </>}
              {(!hidePrices || l.removed) && <span className="tabular w-24 text-right text-sm font-medium">{l.removed ? t("removed") : fmt(l.amount)}</span>}
              <Button size="icon" variant="ghost" className="size-8" aria-label={l.removed ? t("restore") : t("remove")} title={l.removed ? t("restore") : t("remove")}
                onClick={() => patch(l, { removed: !l.removed })}>
                {l.removed ? <Undo2 className="size-4" /> : <Trash2 className="size-4" />}
              </Button>
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 bg-zinc-50/60 px-4 py-2.5">
          <Input aria-label={t("namePh")} placeholder={t("namePh")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && addCustom()} className="h-9 min-w-0 flex-1 basis-48" />
          <select aria-label={t("qty")} value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as MaterialUnit })}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm">
            <option value="pcs">{t("unit.pcs")}</option>
            <option value="m">{t("unit.m")}</option>
          </select>
          <Input aria-label={t("qty")} inputMode="decimal" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} className="h-9 w-16 text-right" />
          {!hidePrices && <div className="relative w-28">
            <Input aria-label={t("unitPrice")} placeholder={t("unitPrice")} inputMode="decimal" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} className="h-9 pr-10 text-right" />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{currency}</span>
          </div>}
          <Button size="sm" variant="outline" disabled={!draft.name.trim() || pending} onClick={addCustom}><Plus />{t("add")}</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t bg-zinc-50 p-4">
        <label className="flex items-center gap-2 text-sm" title={t("allowanceHint")}>
          <span className="text-zinc-600">{t("allowance")}</span>
          <span className="relative w-20">
            <Input key={allowanceBp} inputMode="decimal" defaultValue={String(allowanceBp / 100)}
              onBlur={(e) => { const v = Math.min(5000, toCents(e.target.value)); if (v !== allowanceBp) save({ ...edits, allowanceBp: v }); }}
              className="h-9 pr-7 text-right" />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">%</span>
          </span>
        </label>
        {hasEdits && <Button size="sm" variant="ghost" disabled={pending} onClick={() => save({})}><RotateCcw />{t("reset")}</Button>}
        {!hidePrices && <>
          <span className="ml-auto text-sm">{t("total")}</span>
          <span className="tabular font-semibold">{fmt(total)}</span>
        </>}
      </div>
    </Card>
  );
}
