"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import {
  ArrowRight, BedDouble, Building2, Check, ChevronLeft, ChevronRight, CircleCheck, Info, Minus, MoveVertical, Pencil, Plus, Ruler,
  Sofa, Sparkles, Trash2, TriangleAlert,
} from "lucide-react";
import { Page, PageHeader } from "@/components/app/page-header";
import { ActionBar } from "@/components/flow/action-bar";
import { AiCapture, AiTag } from "@/components/flow/ai-capture";
import { UnitPicture } from "@/components/unit-picture";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { HeatingUse } from "@/domain/conditions";
import type { Currency } from "@/domain/money";
import { runIssues, type RunIssue, type UnitLimits } from "@/domain/outdoor";
import { estimateKw, r32Check, stepKw } from "@/domain/sizing";
import { suggest, type SuggestTag } from "@/domain/suggest";
import { fmtKw, makeFmt } from "@/lib/format";
import { addRoom, aiRooms, bumpAllRooms, confirmRooms, deleteRoom, updateRoom } from "@/server/actions";
import { cn } from "@/lib/utils";

export type SeriesView = {
  id: string; brand: string; name: string; energyClass: string | null; noiseDb: number | null; wifi: boolean;
  warrantyYears: number | null; goodForHeating: boolean; imageUrl: string | null; colors: string[]; tagline: string;
  units: ({ kw: number; heatKw: number | null; model: string; price: number; r32MinM2: number | null } & UnitLimits)[];
};
type RoomView = {
  id: string; name: string; kw: number; m2: number | null; sunny: boolean; aiPending: boolean; offered: string[];
  pipeM: number | null; heightM: number | null;
};
type Patch = Partial<Omit<RoomView, "id">>;
type Op = { type: "patch"; id: string; patch: Patch } | { type: "delete"; id: string } | { type: "confirmAll" };

const PRESETS = [
  { key: "bedroom", icon: BedDouble }, { key: "kids", icon: BedDouble }, { key: "living", icon: Sofa },
  { key: "kitchen", icon: Sofa }, { key: "office", icon: Building2 }, { key: "attic", icon: Sofa },
] as const;

/** Parse a metres field: blank = null, comma decimals allowed. */
const metres = (v: string) => (v.trim() ? parseFloat(v.replace(",", ".")) : null);

export function RoomsEditor({ projectId, rooms, series, heatingUse, installPrice, includedPipeM, pipePerMetre, currency, intlLocale, hidePrices = false }: {
  projectId: string; rooms: RoomView[]; series: SeriesView[]; heatingUse: HeatingUse; installPrice: number;
  includedPipeM: number; pipePerMetre: number; currency: Currency; intlLocale: string;
  /** Installers: prices are ranks only, so no amounts are shown. */
  hidePrices?: boolean;
}) {
  const t = useTranslations("rooms");
  const ts = useTranslations("steps");
  const tu = useTranslations("unit");
  const tc = useTranslations("common");
  const tq = useTranslations("quote");
  const ta = useTranslations("ai");
  const money = makeFmt(currency, intlLocale);
  const fmt = (v: number) => (hidePrices ? "" : money(v));
  const kwT = (kw: number) => fmtKw(kw, intlLocale);
  const [, start] = useTransition();
  const [list, apply] = useOptimistic(rooms, (state: RoomView[], op: Op) => {
    if (op.type === "delete") return state.filter((r) => r.id !== op.id);
    if (op.type === "confirmAll") return state.map((r) => ({ ...r, aiPending: false }));
    return state.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
  });
  const [addOpen, setAddOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [detail, setDetail] = useState<{ roomId: string; seriesId: string; color: number } | null>(null);
  const [allFor, setAllFor] = useState<string | null>(null);
  const [aiNote, setAiNote] = useState<string | null>(null);

  const patch = (id: string, p: Patch) => start(async () => {
    apply({ type: "patch", id, patch: p });
    await updateRoom(projectId, id, p);
  });
  const priceOf = (sid: string, kw: number) => series.find((s) => s.id === sid)?.units.find((u) => u.kw === kw)?.price;
  const totalOf = (sid: string, kw: number) => { const p = priceOf(sid, kw); return p === undefined ? undefined : p + installPrice; };

  const issuesOf = (r: RoomView, sid: string): RunIssue[] =>
    runIssues(r, series.find((s) => s.id === sid)?.units.find((u) => u.kw === r.kw));
  const issueText = (i: RunIssue) => t(`issue.${i.kind}`, { value: i.value, limit: i.limit });

  // Units that cannot do this room's pipe run are left out of the suggestions.
  const suggestionsFor = (r: RoomView) =>
    suggest(series.map((s) => ({ ...s, price: priceOf(s.id, r.kw) ?? 0 })).filter((s) => s.price > 0 && !issuesOf(r, s.id).length), heatingUse);

  const togglePick = (r: RoomView, sid: string) =>
    patch(r.id, { offered: r.offered.includes(sid) ? r.offered.filter((x) => x !== sid) : [...r.offered, sid] });

  const pendingAi = list.filter((r) => r.aiPending);
  const models = list.reduce((a, r) => a + r.offered.length, 0);

  const tagLabel = (tag?: SuggestTag) => (tag ? t(`tags.${tag}`) : null);

  const unitCard = (r: RoomView, sid: string, tag?: SuggestTag) => {
    const s = series.find((x) => x.id === sid);
    if (!s) return null;
    const on = r.offered.includes(sid);
    const unit = s.units.find((u) => u.kw === r.kw);
    const total = totalOf(sid, r.kw);
    const issues = issuesOf(r, sid);
    return (
      <div key={sid} className={cn("flex flex-col gap-2 rounded-lg border bg-white p-2.5 transition-colors", on && "border-primary ring-1 ring-primary", on && issues.length > 0 && "border-destructive ring-destructive")}>
        <button type="button" className="relative" onClick={() => setDetail({ roomId: r.id, seriesId: sid, color: 0 })} aria-label={`${s.brand} ${s.name}`}>
          <UnitPicture seriesId={sid} imageUrl={s.imageUrl} className="h-20" />
          {tag && <span className="absolute left-1.5 top-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-700 shadow-sm">{tagLabel(tag)}</span>}
        </button>
        <div className="flex flex-col leading-tight">
          <span className="text-xs text-muted-foreground">{s.brand}</span>
          <span className="text-sm font-medium">{s.name}</span>
          <span className="text-xs text-muted-foreground">{[unit?.model ?? "—", s.energyClass, s.noiseDb ? `${s.noiseDb} dB` : null].filter(Boolean).join(" · ")}</span>
        </div>
        {issues.length > 0 && (
          <span className="flex items-start gap-1 text-xs font-medium text-destructive"><TriangleAlert className="mt-px size-3 shrink-0" />{issues.map(issueText).join(" · ")}</span>
        )}
        <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:items-center">
          <span className="tabular flex-1 text-sm font-semibold">{total !== undefined ? fmt(total) : "—"}</span>
          <Button size="sm" className="w-full sm:w-auto" variant={on ? "default" : "outline"} onClick={() => togglePick(r, sid)} aria-pressed={on} disabled={total === undefined}>
            {on ? <Check /> : <Plus />}{on ? t("inQuote") : t("offer")}
          </Button>
        </div>
      </div>
    );
  };

  const det = detail && { room: list.find((r) => r.id === detail.roomId), s: series.find((s) => s.id === detail.seriesId) };
  const allRoom = allFor ? list.find((r) => r.id === allFor) : undefined;

  return (
    <Page wide>
      <PageHeader title={t("title")} subtitle={t("subtitle")} className="hidden md:flex" />

      {pendingAi.length > 0 ? (
        <div className="flex items-center gap-3 rounded-lg border border-ai-border bg-ai-soft p-3 text-sm">
          <Sparkles className="size-4 shrink-0 text-ai" />
          <span className="flex-1">
            <b className="font-medium">{t("aiBanner", { n: pendingAi.length })}</b> <span className="hidden md:inline">{t("aiCheck")}</span>
            {aiNote && <span className="block text-xs text-muted-foreground">{aiNote}</span>}
          </span>
          <Button size="sm" className="bg-ai hover:bg-ai/90" onClick={() => start(async () => { apply({ type: "confirmAll" }); await confirmRooms(projectId); })}>
            {tc("confirm")}
          </Button>
        </div>
      ) : (
        <AiCapture compact title={t("dictateHint")} text="" placeholder={t("dictatePh")} onExtract={async (text) => {
          const res = await aiRooms(projectId, text);
          setAiNote(res.source === "local" ? ta("localParser") : null);
        }} />
      )}

      {heatingUse === "main" && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm">
          <Info className="size-4 shrink-0 text-primary" />
          <span className="flex-1"><b className="font-medium">{t("mainHeating")}</b> {t("mainHeatingText")}</span>
          <Button size="sm" variant="outline" className="bg-white" onClick={() => start(() => bumpAllRooms(projectId))}>{t("bumpAll")}</Button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-zinc-700">{t("title")} · {list.length}</span>
        <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}><Plus />{t("addRoomTop")}</Button>
      </div>

      {list.length === 0 && <Card className="p-6 text-center text-sm text-muted-foreground">{t("noRooms")}</Card>}

      {list.map((r) => {
        const sugg = suggestionsFor(r);
        const extraM = r.pipeM ? Math.max(0, Math.ceil(r.pipeM - includedPipeM)) : 0;
        const blocked = r.offered.filter((sid) => issuesOf(r, sid).length).length;
        const shown = [...sugg.map((x) => x.id), ...r.offered.filter((id) => !sugg.some((x) => x.id === id))];
        const r32 = r32Check(r.kw, r.m2);
        return (
          <Card key={r.id} className="grid overflow-hidden md:grid-cols-[280px_1fr]">
            <div className="flex flex-col gap-3 border-b bg-zinc-50/60 p-4 md:border-b-0 md:border-r">
              <div className="flex items-center gap-2">
                <Input
                  defaultValue={r.name}
                  aria-label={t("roomName")}
                  className="h-10 border-transparent bg-transparent px-1 text-base font-semibold shadow-none focus-visible:border-input focus-visible:bg-white"
                  onBlur={(e) => e.target.value.trim() && e.target.value !== r.name && patch(r.id, { name: e.target.value.trim() })}
                />
                <Button variant="ghost" size="icon" aria-label={tc("delete")} onClick={() => start(async () => { apply({ type: "delete", id: r.id }); await deleteRoom(projectId, r.id); })}>
                  <Trash2 className="text-zinc-500" />
                </Button>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="flex items-center text-sm font-medium">{t("power")}{r.aiPending && <AiTag />}</span>
                <div className="flex items-center gap-2">
                  <div className={cn("inline-flex items-center rounded-md border bg-white", r.aiPending && "border-ai-border bg-ai-soft")}>
                    <button type="button" className="flex size-11 items-center justify-center" aria-label="−" onClick={() => patch(r.id, { kw: stepKw(r.kw, -1), aiPending: false })}><Minus className="size-4" /></button>
                    <span className="tabular min-w-20 text-center text-sm font-semibold">{kwT(r.kw)}</span>
                    <button type="button" className="flex size-11 items-center justify-center" aria-label="+" onClick={() => patch(r.id, { kw: stepKw(r.kw, 1), aiPending: false })}><Plus className="size-4" /></button>
                  </div>
                  <Button variant="ghost" size="sm" disabled={!r.m2} onClick={() => r.m2 && patch(r.id, { kw: estimateKw(r.m2) })}><Ruler />{t("fromM2")}</Button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-28">
                  <Input
                    defaultValue={r.m2 ?? ""}
                    inputMode="decimal"
                    placeholder="m²"
                    aria-label={t("area")}
                    className="h-9 pr-9"
                    onBlur={(e) => {
                      const v = e.target.value.trim() ? parseFloat(e.target.value.replace(",", ".")) : null;
                      if (v !== r.m2 && (v === null || !Number.isNaN(v))) patch(r.id, { m2: v });
                    }}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">m²</span>
                </div>
                {r32 && (
                  <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", r32.ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800")}>
                    {r32.ok ? <CircleCheck className="size-3" /> : <TriangleAlert className="size-3" />}
                    {r32.ok ? t("r32ok") : t("r32min", { m2: r32.minM2 })}
                  </span>
                )}
              </div>
              <button
                type="button"
                aria-pressed={r.sunny}
                onClick={() => patch(r.id, { sunny: !r.sunny, kw: stepKw(r.kw, r.sunny ? -1 : 1) })}
                className={cn("inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium", r.sunny ? "border-primary bg-blue-50 text-primary" : "bg-white text-zinc-700")}
              >
                {r.sunny && <Check className="size-3.5" />}{t("sunny")} <span className="font-normal opacity-70">{t("plusClass")}</span>
              </button>
              <div className="flex flex-col gap-2 border-t pt-3">
                <span className="text-sm font-medium">{t("runTitle")}</span>
                <div className="flex flex-wrap items-center gap-2">
                  <Ruler className="size-4 text-zinc-500" />
                  <div className="relative w-28">
                    <Input
                      key={`p${r.pipeM}`}
                      defaultValue={r.pipeM ?? ""}
                      inputMode="decimal"
                      placeholder={t("pipeStd", { m: includedPipeM })}
                      aria-label={t("pipeLabel")}
                      className="h-9 pr-7"
                      onBlur={(e) => { const v = metres(e.target.value); if (v !== r.pipeM && (v === null || !Number.isNaN(v))) patch(r.id, { pipeM: v }); }}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">m</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{extraM > 0 ? (hidePrices ? t("pipeExtraPlain", { m: extraM }) : t("pipeExtra", { m: extraM, amount: fmt(extraM * pipePerMetre) })) : t("pipeLabel")}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MoveVertical className="size-4 text-zinc-500" />
                  <div className="relative w-28">
                    <Input
                      key={`h${r.heightM}`}
                      defaultValue={r.heightM ? Math.abs(r.heightM) : ""}
                      inputMode="decimal"
                      placeholder="0"
                      aria-label={t("heightLabel")}
                      className="h-9 pr-7"
                      onBlur={(e) => {
                        const v = metres(e.target.value);
                        if (v !== null && Number.isNaN(v)) return;
                        const signed = v ? (r.heightM !== null && r.heightM < 0 ? -v : v) : null;
                        if (signed !== r.heightM) patch(r.id, { heightM: signed });
                      }}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">m</span>
                  </div>
                  {r.heightM ? (
                    <div className="inline-flex rounded-md bg-zinc-100 p-0.5 text-xs font-medium" role="radiogroup" aria-label={t("heightLabel")}>
                      {([1, -1] as const).map((sign) => {
                        const on = Math.sign(r.heightM!) === sign;
                        return (
                          <button key={sign} type="button" role="radio" aria-checked={on}
                            onClick={() => !on && patch(r.id, { heightM: -r.heightM! })}
                            className={cn("rounded px-2 py-1.5 text-zinc-600", on && "bg-white text-zinc-900 shadow-sm")}>
                            {t(sign > 0 ? "outdoorAbove" : "outdoorBelow")}
                          </button>
                        );
                      })}
                    </div>
                  ) : <span className="text-xs text-muted-foreground">{t("heightLabel")}</span>}
                </div>
                {blocked > 0 && (
                  <span className="flex items-start gap-1.5 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-800">
                    <TriangleAlert className="mt-px size-3.5 shrink-0" />{t("runBlocked", { n: blocked })}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-col gap-3 p-4">
              <div className="flex items-center">
                <span className="flex-1 text-sm font-medium">{t("suggested")}</span>
                <Button variant="ghost" size="sm" onClick={() => setAllFor(r.id)}>{t("allModels", { n: series.length })}<ChevronRight /></Button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                {shown.map((sid) => unitCard(r, sid, sugg.find((x) => x.id === sid)?.tag))}
              </div>
              <span className="text-xs text-muted-foreground">
                {r.offered.length ? t("offeredCount", { n: r.offered.length }) : t("pickOne")}{!hidePrices && ` · ${t("priceNote")}`}
              </span>
            </div>
          </Card>
        );
      })}

      <button type="button" onClick={() => setAddOpen(true)} className="flex items-center justify-center gap-2 rounded-lg border border-dashed bg-white p-4 text-sm font-medium text-zinc-600 hover:bg-zinc-50">
        <Plus className="size-4" />{t("addRoom")}
      </button>

      <ActionBar>
        <Button asChild variant="outline" size="lg" className="w-12 px-0 md:w-auto md:px-4">
          <Link href={`/projekti/${projectId}/uvjeti`} aria-label={ts("back")}><ChevronLeft /><span className="hidden md:inline">{ts("uvjeti")}</span></Link>
        </Button>
        <span className="flex-1 text-xs leading-tight text-muted-foreground md:text-right md:text-sm">{t("summary", { rooms: list.length, models })}</span>
        <Button asChild size="lg">
          <Link href={`/projekti/${projectId}/ponuda`}>{ts("next", { step: ts("ponuda") })}<ArrowRight /></Link>
        </Button>
      </ActionBar>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("addRoom")}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map(({ key, icon: Icon }) => (
              <Button key={key} variant="outline" size="lg" className="justify-start px-3" onClick={() => { setAddOpen(false); start(() => addRoom(projectId, t(`presets.${key}`))); }}>
                <Icon className="text-zinc-500" />{t(`presets.${key}`)}
              </Button>
            ))}
          </div>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!customName.trim()) return; setAddOpen(false); start(() => addRoom(projectId, customName.trim())); setCustomName(""); }}>
            <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder={t("otherRoom")} />
            <Button type="submit" variant="secondary"><Pencil />{t("addRoom")}</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!allRoom} onOpenChange={(o) => !o && setAllFor(null)}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          {allRoom && (
            <>
              <DialogHeader><DialogTitle>{t("allModels", { n: series.length })} · {kwT(allRoom.kw)}</DialogTitle></DialogHeader>
              <div className="divide-y">
                {[...series].sort((a, b) => (priceOf(a.id, allRoom.kw) ?? 0) - (priceOf(b.id, allRoom.kw) ?? 0)).map((s) => {
                  const on = allRoom.offered.includes(s.id);
                  const total = totalOf(s.id, allRoom.kw);
                  return (
                    <div key={s.id} className="flex items-center gap-3 py-2.5">
                      <button type="button" onClick={() => setDetail({ roomId: allRoom.id, seriesId: s.id, color: 0 })} className="w-20 shrink-0"><UnitPicture seriesId={s.id} imageUrl={s.imageUrl} className="h-10 p-1.5" /></button>
                      <div className="flex min-w-0 flex-1 flex-col leading-tight">
                        <span className="truncate text-sm font-medium">{s.brand} {s.name}</span>
                        <span className="text-xs text-muted-foreground">{[s.energyClass, s.noiseDb && `${s.noiseDb} dB`, s.wifi && "Wi-Fi"].filter(Boolean).join(" · ")}</span>
                      </div>
                      <span className="tabular text-sm font-medium">{total !== undefined ? fmt(total) : "—"}</span>
                      <Button size="icon" variant={on ? "default" : "outline"} onClick={() => togglePick(allRoom, s.id)} aria-pressed={on} disabled={total === undefined}>{on ? <Check /> : <Plus />}</Button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!det?.s} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          {det?.s && det.room && (() => {
            const s = det.s, r = det.room, u = s.units.find((x) => x.kw === r.kw), on = r.offered.includes(s.id), total = totalOf(s.id, r.kw);
            return (
              <>
                <DialogHeader>
                  <span className="text-xs text-muted-foreground">{s.brand}</span>
                  <DialogTitle>{s.name} · {kwT(r.kw)}</DialogTitle>
                </DialogHeader>
                <UnitPicture seriesId={s.id} imageUrl={s.imageUrl} className="h-32" />
                {s.colors.length > 1 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.colors.map((c, i) => (
                      <button key={c} type="button" onClick={() => setDetail({ ...detail!, color: i })} className={cn("rounded-full border px-2.5 py-1 text-xs", detail!.color === i && "border-primary bg-blue-50 text-primary")}>{c}</button>
                    ))}
                  </div>
                )}
                {s.tagline && <p className="text-sm text-zinc-600">{s.tagline}.</p>}
                <dl className="flex flex-col text-sm">
                  {[
                    [tu("model"), u?.model ?? "—"],
                    [tu("coolHeat"), u ? `${kwT(u.kw)} / ${u.heatKw ? kwT(u.heatKw) : "—"}` : "—"],
                    [tu("class"), s.energyClass ?? "—"],
                    [tu("noise"), s.noiseDb ? `${s.noiseDb} dB(A)` : "—"],
                    [tu("wifi"), s.wifi ? tu("yes") : tu("option")],
                    [tu("warranty"), s.warrantyYears ? tu("years", { n: s.warrantyYears }) : "—"],
                    ...(hidePrices ? [] : [[tq("equipment"), u ? fmt(u.price) : "—"], [tq("install"), fmt(installPrice)]]),
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 py-1.5 text-zinc-600"><dt>{k}</dt><dd className="tabular text-zinc-900">{v}</dd></div>
                  ))}
                  {!hidePrices && <div className="mt-1 flex justify-between border-t pt-2.5 font-semibold"><dt>{tu("forCustomer")}</dt><dd className="tabular text-base">{total !== undefined ? fmt(total) : "—"}</dd></div>}
                </dl>
                <Button size="lg" variant={on ? "default" : "outline"} onClick={() => togglePick(r, s.id)} disabled={total === undefined}>
                  {on ? <Check /> : <Plus />}{on ? t("inQuote") : t("offer")}
                </Button>
                <span className="text-xs text-muted-foreground">{tu("pictureNote")}</span>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
