"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight, ChevronLeft, CircleCheck, Droplet, Drill, Gauge, GitBranchPlus, Info, Building, Loader2, Minus, Plus,
  MapPin, Ruler, Snowflake, Trash2, TriangleAlert,
} from "lucide-react";
import { Page, PageHeader } from "@/components/app/page-header";
import { ActionBar } from "@/components/flow/action-bar";
import { Segmented } from "@/components/flow/segmented";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { extraLines, isStandard, DEFAULT_CONDITIONS, type Conditions, type ExtraPrices } from "@/domain/conditions";
import type { Currency } from "@/domain/money";
import { accessWarning, OUTDOOR_PLACES } from "@/domain/outdoor";
import { makeFmt } from "@/lib/format";
import { saveConditions } from "@/server/actions";
import { cn } from "@/lib/utils";

function Stepper({ value, onChange, unit, min = 1 }: { value: number; onChange: (n: number) => void; unit: string; min?: number }) {
  return (
    <div className="inline-flex items-center rounded-md border bg-white">
      <button type="button" className="flex size-10 items-center justify-center" onClick={() => onChange(Math.max(min, value - 1))} aria-label="−"><Minus className="size-4" /></button>
      <span className="tabular min-w-14 text-center text-sm font-medium">{value} {unit}</span>
      <button type="button" className="flex size-10 items-center justify-center" onClick={() => onChange(value + 1)} aria-label="+"><Plus className="size-4" /></button>
    </div>
  );
}

function Q({ icon: Icon, q, ex, children }: { icon: typeof Building; q: string; ex: boolean; children: React.ReactNode }) {
return (
  <div className={cn("flex flex-col gap-2.5 p-4", ex && "bg-amber-50/40")}>
    <div className="flex items-center gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-zinc-100"><Icon className={cn("size-4", ex ? "text-warning" : "text-zinc-500")} /></span>
      <span className="text-sm font-medium leading-snug">{q}</span>
    </div>
    {children}
  </div>
);
}

const NO_PRICES: ExtraPrices = { crane: 0, rope: 0, pipePerMetre: 0, pump: 0, oldUnitRemoval: 0, thickWall: 0, newCircuit: 0 };

export function ConditionsForm({ projectId, initial, note: initialNote, prices: shownPrices, includedPipeM, currency, intlLocale, photos }: {
  projectId: string;
  /** The photos card, rendered by the page. */
  photos?: React.ReactNode;
  initial: Conditions;
  note: string;
  /** null for installers, who work without prices. */
  prices: ExtraPrices | null;
  includedPipeM: number;
  currency: Currency;
  intlLocale: string;
}) {
  const t = useTranslations("conditions");
  const ts = useTranslations("steps");
  const tc = useTranslations("common");
  const router = useRouter();
  const fmt = makeFmt(currency, intlLocale);
  const [c, setC] = useState<Conditions>(initial);
  const [note, setNote] = useState(initialNote);
  const [pending, start] = useTransition();
  const set = <K extends keyof Conditions>(k: K, v: Conditions[K]) => setC((x) => ({ ...x, [k]: v }));

  // Autosave shortly after each change, so "save and exit" never loses work.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const h = setTimeout(() => void saveConditions(projectId, c, note), 600);
    return () => clearTimeout(h);
  }, [c, note, projectId]);

  const prices = shownPrices ?? NO_PRICES;
  const lines = extraLines(c, prices);
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const std = isStandard(c);
  const yn = (yes: string, no: string) => [{ value: "std", label: yes }, { value: "ex", label: no }] as { value: "std" | "ex"; label: string }[];

  const priceNote = (amount: number) => !shownPrices ? null : <span className="text-sm text-muted-foreground">{t("inQuote", { amount: fmt(amount) })}</span>;

  const next = () => start(async () => {
    await saveConditions(projectId, c, note);
    router.push(`/projekti/${projectId}/radovi`);
  });

  return (
    <Page>
      <PageHeader title={t("title")} subtitle={t("subtitle")} className="hidden md:flex" />

      <div className={cn("flex items-center gap-3 rounded-lg border p-3 text-sm", std ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50")}>
        {std ? <CircleCheck className="size-4 shrink-0 text-success" /> : <TriangleAlert className="size-4 shrink-0 text-warning" />}
        <span className="flex-1">
          {std ? (
            <><b className="font-medium">{t("standard")}</b> <span className="hidden md:inline">{t("standardDetail", { m: includedPipeM })}</span></>
          ) : (
            <><b className="font-medium">{lines.length ? (shownPrices ? t("extrasCount", { n: lines.length, amount: fmt(total) }) : t("extrasCountPlain", { n: lines.length })) : t("multiYes")}</b> <span className="hidden md:inline">{t("extrasDetail")}</span></>
          )}
        </span>
        {!std && <Button size="sm" variant="outline" className="bg-white" onClick={() => setC({ ...DEFAULT_CONDITIONS, heatingUse: c.heatingUse, outdoorPlace: c.outdoorPlace, outdoorHeightM: c.outdoorHeightM })}>{t("resetStandard")}</Button>}
      </div>

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <span className="flex size-8 items-center justify-center rounded-md bg-blue-50"><Snowflake className="size-4 text-primary" /></span>
          <span className="text-sm font-medium">{t("useQ")}</span>
        </div>
        <Segmented value={c.heatingUse} onChange={(v) => set("heatingUse", v)} options={(["cooling", "supplementary", "main"] as const).map((v) => ({ value: v, label: t(`use.${v}`) }))} />
        {c.heatingUse === "main" && <span className="text-sm text-muted-foreground">{t("mainHint")}</span>}
      </Card>

      <Card className="divide-y overflow-hidden">
        <Q icon={MapPin} q={t("placeQ")} ex={false}>
          <Segmented value={c.outdoorPlace} onChange={(v) => set("outdoorPlace", v)} options={OUTDOOR_PLACES.map((v) => ({ value: v, label: t(`place.${v}`) }))} />
          {(c.outdoorPlace === "wall" || c.outdoorPlace === "roof") && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex-1 text-sm text-muted-foreground">{t("heightQ")}</span>
              <Stepper value={c.outdoorHeightM} onChange={(n) => set("outdoorHeightM", n)} unit="m" min={0} />
            </div>
          )}
          <span className="text-sm text-muted-foreground">{t("runHint")}</span>
        </Q>
        <Q icon={Building} q={t("accessQ")} ex={c.access !== "ground"}>
          <Segmented standard="ground" value={c.access} onChange={(v) => set("access", v)} options={(["ground", "crane", "rope"] as const).map((v) => ({ value: v, label: t(`access.${v}`) }))} />
          {c.access === "crane" && priceNote(prices.crane)}
          {c.access === "rope" && priceNote(prices.rope)}
          {accessWarning(c) && (
            <span className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-sm text-amber-900">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />{t("accessWarn", { m: c.outdoorHeightM })}
            </span>
          )}
        </Q>
        {c.pipeOver && (
          <Q icon={Ruler} q={t("pipeQ", { m: includedPipeM })} ex>
            <Segmented standard="std" value="ex" onChange={(v) => set("pipeOver", v === "ex")} options={yn(t("yes"), t("pipeLonger"))} />
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex-1 text-sm text-muted-foreground">{t("pipeMetres")}</span>
              <Stepper value={c.pipeExtraMetres} onChange={(n) => set("pipeExtraMetres", n)} unit="m" />
              {shownPrices && <span className="tabular text-sm text-muted-foreground">+{fmt(c.pipeExtraMetres * prices.pipePerMetre)}</span>}
            </div>
            <span className="text-sm text-muted-foreground">{t("pipeLegacy")}</span>
          </Q>
        )}
        <Q icon={Drill} q={t("wallQ")} ex={c.thickWall}>
          <Segmented standard="std" value={c.thickWall ? "ex" : "std"} onChange={(v) => set("thickWall", v === "ex")} options={yn(t("yes"), t("wallThicker"))} />
          {c.thickWall && priceNote(prices.thickWall)}
        </Q>
        <Q icon={Droplet} q={t("pumpQ")} ex={c.condensatePump}>
          <Segmented standard="std" value={c.condensatePump ? "ex" : "std"} onChange={(v) => set("condensatePump", v === "ex")} options={yn(t("yes"), t("pumpNeeded"))} />
          {c.condensatePump && priceNote(prices.pump)}
        </Q>
        <Q icon={Gauge} q={t("circuitQ")} ex={c.newCircuit}>
          <Segmented standard="std" value={c.newCircuit ? "ex" : "std"} onChange={(v) => set("newCircuit", v === "ex")} options={yn(t("yes"), t("circuitNew"))} />
          {c.newCircuit && priceNote(prices.newCircuit)}
        </Q>
        <Q icon={Trash2} q={t("oldQ")} ex={c.oldUnit}>
          <Segmented standard="std" value={c.oldUnit ? "ex" : "std"} onChange={(v) => set("oldUnit", v === "ex")} options={yn(t("no"), t("yes"))} />
          {c.oldUnit && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex-1 text-sm text-muted-foreground">{t("oldCount")}</span>
              <Stepper value={c.oldUnitCount} onChange={(n) => set("oldUnitCount", n)} unit="kom" />
              {shownPrices && <span className="tabular text-sm text-muted-foreground">+{fmt(c.oldUnitCount * prices.oldUnitRemoval)}</span>}
            </div>
          )}
        </Q>
        <Q icon={GitBranchPlus} q={t("multiQ")} ex={c.multiSplit}>
          <Segmented standard="std" value={c.multiSplit ? "ex" : "std"} onChange={(v) => set("multiSplit", v === "ex")} options={yn(t("no"), t("multiYes"))} />
          {c.multiSplit && <span className="text-sm text-muted-foreground">{t("multiHint")}</span>}
        </Q>
      </Card>

      <div className="flex gap-3 rounded-lg border bg-white p-3 text-sm">
        <Info className="mt-0.5 size-4 shrink-0 text-zinc-500" />
        <span><b className="font-medium">{t("permitTitle")}</b> {t("permitText")}</span>
      </div>

      {photos}

      <Card className="flex flex-col gap-2 p-4">
        <Label htmlFor="note">{t("note")} <span className="text-xs font-normal text-muted-foreground">{tc("optional")}</span></Label>
        <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("notePh")} rows={2} />
      </Card>

      <ActionBar>
        <Button asChild variant="outline" size="lg" className="w-12 px-0 md:w-auto md:px-4">
          <Link href={`/projekti/${projectId}/kontakt`} aria-label={ts("back")}><ChevronLeft /><span className="hidden md:inline">{ts("kontakt")}</span></Link>
        </Button>
        <span className="hidden flex-1 md:block" />
        <Button size="lg" className="flex-1 md:flex-none" onClick={next} disabled={pending}>
          {ts("next", { step: ts("radovi") })}
          {pending ? <Loader2 className="animate-spin" /> : <ArrowRight />}
        </Button>
      </ActionBar>
    </Page>
  );
}
