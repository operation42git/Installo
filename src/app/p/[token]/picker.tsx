"use client";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Check, Loader2, MessageCircle, Phone } from "lucide-react";
import { UnitPicture } from "@/components/unit-picture";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ExtraLine } from "@/domain/conditions";
import type { MaterialLine } from "@/domain/materials";
import { fmtCents, materialName, materialQty } from "@/lib/materials";
import type { Currency } from "@/domain/money";
import { fmtKw, makeFmt } from "@/lib/format";
import { customerChoose } from "@/server/actions";
import { cn } from "@/lib/utils";

export type PickerRoom = {
  id: string; name: string; kw: number; chosen: string | null;
  options: { seriesId: string; brand: string; name: string; tagline: string; imageUrl: string | null; total: number }[];
};

export function Picker({ token, rooms, extras, extrasTotal, materials, currency, intlLocale, contact }: {
  token: string; rooms: PickerRoom[]; extras: ExtraLine[]; extrasTotal: number; currency: Currency; intlLocale: string;
  /** Itemised installation material (already inside extrasTotal); empty when it is included in installation. */
  materials: { lines: MaterialLine[]; total: number };
  contact: { name: string; phone: string };
}) {
  const t = useTranslations("customer");
  const tq = useTranslations("quote");
  const te = useTranslations("extras");
  const tm = useTranslations("materials");
  const fmtC = fmtCents(currency, intlLocale);
  const fmt = makeFmt(currency, intlLocale);
  const [picks, setPicks] = useState<Record<string, string>>(() =>
    Object.fromEntries(rooms.filter((r) => r.chosen).map((r) => [r.id, r.chosen!])),
  );
  const [pending, start] = useTransition();
  const done = rooms.filter((r) => picks[r.id]).length;
  const sum = rooms.reduce((a, r) => a + (r.options.find((o) => o.seriesId === picks[r.id])?.total ?? 0), 0) + (done ? extrasTotal : 0);
  const tel = contact.phone.replace(/[^\d+]/g, "").replace(/^0/, "+385");

  return (
    <>
      {rooms.map((r) => (
        <section key={r.id} className="flex flex-col gap-2.5">
          <div className="flex items-baseline"><h2 className="flex-1 font-semibold">{r.name}</h2><span className="text-sm text-muted-foreground">{fmtKw(r.kw, intlLocale)}</span></div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {r.options.map((o) => {
              const on = picks[r.id] === o.seriesId;
              return (
                <button
                  key={o.seriesId}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicks((p) => ({ ...p, [r.id]: o.seriesId }))}
                  className={cn("flex flex-col gap-2.5 rounded-xl border bg-white p-3 text-left shadow-sm transition", on ? "border-primary ring-2 ring-primary" : "hover:border-zinc-300")}
                >
                  <UnitPicture seriesId={o.seriesId} imageUrl={o.imageUrl} className="h-24" />
                  <span className="flex flex-col leading-tight">
                    <span className="text-xs text-muted-foreground">{o.brand}</span>
                    <span className="font-medium">{o.name}</span>
                    <span className="text-xs text-muted-foreground">{o.tagline}</span>
                  </span>
                  <span className="flex items-center">
                    <span className="tabular flex-1 font-semibold">{fmt(o.total)}</span>
                    <span className={cn("flex size-6 items-center justify-center rounded-full border-2", on ? "border-primary bg-primary text-white" : "border-zinc-300")}>{on && <Check className="size-3.5" strokeWidth={3} />}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {extras.length > 0 && (
        <Card className="flex flex-col gap-1 p-4">
          <span className="font-semibold">{tq("extras")}</span>
          {extras.map((x) => <div key={x.key} className="flex justify-between text-sm text-zinc-600"><span>{te(x.key as "crane", { qty: x.qty })}</span><span className="tabular">{fmt(x.amount)}</span></div>)}
        </Card>
      )}

      {materials.lines.length > 0 && (
        <Card className="flex flex-col gap-1 p-4">
          <span className="font-semibold">{tm("title")}</span>
          {materials.lines.map((l) => (
            <div key={l.key} className="flex justify-between gap-3 text-sm text-zinc-600">
              <span>{materialName(tm, l)} · {materialQty(tm, l, intlLocale)}</span><span className="tabular shrink-0">{fmtC(l.amount)}</span>
            </div>
          ))}
          <div className="flex justify-between gap-3 text-sm font-medium"><span>{tm("total")}</span><span className="tabular">{fmtC(materials.total)}</span></div>
        </Card>
      )}

      {contact.phone && (
        <Card className="flex flex-col gap-2 p-4">
          <span className="font-medium">{t("question")}</span>
          <span className="text-sm text-muted-foreground">{contact.name} · {contact.phone}</span>
          <div className="grid grid-cols-2 gap-2">
            <Button asChild variant="outline"><a href={`tel:${tel}`}><Phone />{t("call")}</a></Button>
            <Button asChild variant="outline"><a href={`https://wa.me/${tel.replace("+", "")}`} target="_blank" rel="noreferrer"><MessageCircle />WhatsApp</a></Button>
          </div>
        </Card>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="flex flex-1 flex-col leading-tight">
            <span className="text-xs text-muted-foreground">{t("chosen", { done, total: rooms.length })}</span>
            <span className="tabular text-lg font-semibold">{sum ? fmt(sum) : "—"}</span>
          </div>
          <Button size="lg" disabled={done < rooms.length || pending} onClick={() => start(() => customerChoose(token, picks))}>
            {pending && <Loader2 className="animate-spin" />}{t("confirm")}
          </Button>
        </div>
      </div>
    </>
  );
}
