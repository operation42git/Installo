"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ExtraPrices } from "@/domain/conditions";
import { saveSettings } from "@/server/actions";
import { cn } from "@/lib/utils";

type S = {
  name: string; taxId: string; contactName: string; phone: string; installPrice: number;
  distributorDiscountBp: number; extras: ExtraPrices; brands: string[]; includedPipeM: number;
};

const toUnits = (cents: number) => String(cents / 100);
const toCents = (v: string) => Math.max(0, Math.round(parseFloat(v.replace(",", ".")) * 100) || 0);

export function SettingsForm({ initial, allBrands, currency }: { initial: S; allBrands: string[]; currency: string }) {
  const t = useTranslations("settings");
  const tc = useTranslations("common");
  const [s, setS] = useState(initial);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const upd = (p: Partial<S>) => { setS((x) => ({ ...x, ...p })); setSaved(false); };

  const text = (k: "name" | "taxId" | "contactName" | "phone", label: string) => (
    <div className="flex flex-col gap-1.5"><Label htmlFor={k}>{label}</Label><Input id={k} value={s[k]} onChange={(e) => upd({ [k]: e.target.value })} /></div>
  );
  const price = (label: string, value: number, on: (c: number) => void, suffix = currency) => (
    <div key={label} className="flex items-center gap-3">
      <Label className="flex-1 font-normal text-zinc-700">{label}</Label>
      <div className="relative w-32">
        <Input inputMode="decimal" defaultValue={toUnits(value)} onBlur={(e) => on(toCents(e.target.value))} className="pr-12 text-right" />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{suffix}</span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4 p-4 md:p-6">
        <span className="font-semibold">{t("company")}</span>
        <div className="grid gap-4 md:grid-cols-2">{text("name", t("name"))}{text("taxId", t("taxId"))}{text("contactName", t("contactName"))}{text("phone", t("phone"))}</div>
      </Card>
      <Card className="flex flex-col gap-3 p-4 md:p-6">
        <span className="font-semibold">{t("pricing")}</span>
        {price(t("installPrice"), s.installPrice, (c) => upd({ installPrice: c }))}
        {price(t("discount"), s.distributorDiscountBp, (c) => upd({ distributorDiscountBp: c }), "%")}
        {price(t("includedPipe"), s.includedPipeM * 100, (c) => upd({ includedPipeM: c / 100 }), "m")}
        <span className="mt-2 text-sm font-medium">{t("extras")}</span>
        {(Object.keys(s.extras) as (keyof ExtraPrices)[]).map((k) => price(t(`extra.${k}`), s.extras[k], (c) => upd({ extras: { ...s.extras, [k]: c } })))}
      </Card>
      <Card className="flex flex-col gap-3 p-4 md:p-6">
        <span className="font-semibold">{t("brands")}</span>
        <span className="text-sm text-muted-foreground">{t("brandsHint")}</span>
        <div className="flex flex-wrap gap-2">
          {allBrands.map((b) => {
            const on = s.brands.includes(b);
            return (
              <button key={b} type="button" aria-pressed={on} onClick={() => upd({ brands: on ? s.brands.filter((x) => x !== b) : [...s.brands, b] })}
                className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium", on ? "border-primary bg-blue-50 text-primary" : "bg-white text-zinc-700")}>
                {on && <Check className="size-3.5" />}{b}
              </button>
            );
          })}
        </div>
      </Card>
      <div className="flex items-center gap-3">
        <Button size="lg" disabled={pending || s.brands.length === 0} onClick={() => start(async () => { await saveSettings(s); setSaved(true); })}>
          {pending ? <Loader2 className="animate-spin" /> : <Check />}{tc("save")}
        </Button>
        {saved && <span className="text-sm text-success">{tc("saved")}</span>}
      </div>
    </div>
  );
}
