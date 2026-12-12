"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { CalendarDays, CalendarPlus, Check, ChevronLeft, ChevronRight, Loader2, Mail, MessageCircle, Phone, Sparkles, Trash2 } from "lucide-react";
import { ActionBar } from "@/components/flow/action-bar";
import { AiCapture, AiTag } from "@/components/flow/ai-capture";
import { Segmented } from "@/components/flow/segmented";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { canBook, isFullDay, SLOTS, weekStart, type Booking, type Duration, type Slot } from "@/domain/schedule";
import { parseBooking } from "@/ai/schedule-parse";
import { cancelInstall, scheduleInstall } from "@/server/actions";
import { cn } from "@/lib/utils";

type Tech = { id: string; name: string; isSelf: boolean };
type Via = "whatsapp" | "sms" | "email";

export function ScheduleForm({ projectId, days, units, current, estimate, bookings, techs, customer, company }: {
  projectId: string; days: string[]; units: number; current: Booking | null; estimate: Duration; bookings: Booking[];
  techs: Tech[]; customer: { name: string; phone: string; email: string }; company: { name: string; phone: string }; locale: string;
}) {
  const t = useTranslations("schedule");
  const tc = useTranslations("common");
  const tst = useTranslations("settings");
  const format = useFormatter();
  const router = useRouter();
  const self = techs.find((x) => x.isSelf) ?? techs[0];
  const [tech, setTech] = useState<string | null>(current ? current.technicianId : self?.id ?? null);
  const [duration, setDuration] = useState<Duration>(current?.duration ?? estimate);
  const ignore = current?.id;
  const firstFree = useMemo(
    () => days.find((d) => SLOTS.some((s) => canBook(bookings, d, s, estimate, self?.id ?? null, ignore))) ?? days[0],
    [days, bookings, estimate, self, ignore],
  );
  const [date, setDate] = useState(current?.date ?? firstFree);
  const [slot, setSlot] = useState<Slot>(current?.slot ?? (SLOTS.find((s) => canBook(bookings, firstFree, s, estimate, self?.id ?? null, ignore)) ?? "08:00"));
  const [ai, setAi] = useState<{ date?: boolean; slot?: boolean; tech?: boolean }>({});
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const dt = (d: string) => new Date(`${d}T12:00:00`);
  const dayLong = (d: string) => format.dateTime(dt(d), { weekday: "long", day: "numeric", month: "numeric" });
  const free = (s: Slot, d = date) => canBook(bookings, d, s, duration, tech, ignore);
  const ok = free(slot);
  const techName = techs.find((x) => x.id === tech)?.name ?? t("anyone");
  const durLabel = t(`durations.${duration}`).toLowerCase();
  const [message, setMessage] = useState("");

  const openConfirm = () => {
    setMessage(t("messageText", { name: customer.name.split(" ")[0] || customer.name, date: dayLong(date), time: slot, duration: durLabel, tech: techName, company: company.name, phone: company.phone }));
    setError(null);
    setOpen(true);
  };

  const book = (via: Via | null) => start(async () => {
    const res = await scheduleInstall(projectId, { date, slot, duration, technicianId: tech, via });
    if (!res.ok) { setError(t("busyError")); return; }
    const phone = customer.phone.replace(/[^\d+]/g, "").replace(/^0/, "+385");
    if (via === "whatsapp") window.open(`https://wa.me/${phone.replace("+", "")}?text=${encodeURIComponent(message)}`, "_blank");
    if (via === "sms") window.open(`sms:${phone}?&body=${encodeURIComponent(message)}`);
    if (via === "email") window.open(`mailto:${customer.email}?subject=${encodeURIComponent(company.name)}&body=${encodeURIComponent(message)}`);
    setOpen(false);
    router.push(`/raspored?w=${weekStart(date)}`);
  });

  const extract = async (text: string) => {
    const r = parseBooking(text, days, techs);
    if (r.date) setDate(r.date);
    if (r.slot) setSlot(r.slot);
    if (r.technicianId) setTech(r.technicianId);
    setAi({ date: !!r.date, slot: !!r.slot, tech: !!r.technicianId });
  };
  const aiOn = ai.date || ai.slot || ai.tech;

  return (
    <div className="flex flex-col gap-4">
      {aiOn ? (
        <div className="flex items-center gap-3 rounded-lg border border-ai-border bg-ai-soft p-3 text-sm">
          <Sparkles className="size-4 shrink-0 text-ai" />
          <span className="flex-1"><b className="font-medium">{t("aiPicked")}</b> {t("aiCheck")}</span>
          <Button size="sm" className="bg-ai hover:bg-ai/90" onClick={() => setAi({})}>{tc("confirm")}</Button>
        </div>
      ) : (
        <AiCapture compact title={t("aiHint")} text="" placeholder={t("aiPh")} onExtract={extract} />
      )}

      <Card className="flex flex-col gap-3 p-4">
        <div className="flex items-center">
          <span className="flex flex-1 items-center text-sm font-medium">{t("day")}{ai.date && <AiTag />}</span>
          <Button asChild variant="ghost" size="sm"><Link href={`/raspored?w=${weekStart(date)}`}><CalendarDays />{t("calendarLink")}</Link></Button>
        </div>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => {
            const full = isFullDay(bookings, d, tech, ignore);
            const on = d === date;
            return (
              <button key={d} type="button" aria-pressed={on} onClick={() => { setDate(d); setAi((x) => ({ ...x, date: false })); if (!free(slot, d)) { const s = SLOTS.find((x) => free(x, d)); if (s) setSlot(s); } }}
                className={cn("flex min-w-[60px] flex-col items-center rounded-lg border px-2 py-1.5 text-sm",
                  on ? "border-primary bg-primary text-white" : full ? "bg-zinc-50 text-zinc-400" : "bg-white",
                  on && ai.date && "ring-2 ring-ai/50")}>
                <span className={cn("text-[11px] capitalize", on ? "text-white/80" : "text-muted-foreground")}>{format.dateTime(dt(d), { weekday: "short" })}</span>
                <span className="font-semibold">{dt(d).getDate()}.{dt(d).getMonth() + 1}.</span>
                <span className={cn("h-3.5 text-[10px]", on ? "text-white/80" : "text-zinc-400")}>{full ? t("full") : ""}</span>
              </button>
            );
          })}
        </div>
        <span className="mt-1 flex items-center text-sm font-medium">{t("slot")}{ai.slot && <AiTag />}</span>
        <div className="grid grid-cols-3 gap-2">
          {SLOTS.map((s) => {
            const can = free(s), on = s === slot;
            return (
              <button key={s} type="button" disabled={!can} aria-pressed={on} onClick={() => { setSlot(s); setAi((x) => ({ ...x, slot: false })); }}
                className={cn("flex flex-col items-center rounded-lg border py-2 text-sm",
                  on && can ? "border-primary bg-blue-50 text-primary" : "bg-white",
                  !can && "cursor-not-allowed bg-zinc-50 text-zinc-400 line-through decoration-zinc-300",
                  on && ai.slot && "ring-2 ring-ai/50")}>
                <span className="font-semibold">{s}</span>
                <span className="text-xs">{can ? t(`slotLabels.${s}`) : t("busy")}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="flex flex-col gap-4 p-4">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("duration")} <span className="text-xs font-normal text-muted-foreground">{t("estimateFor", { n: units })}: {t(`durations.${estimate}`).toLowerCase()}</span></span>
          <Segmented value={duration} onChange={setDuration} options={(["half", "full", "two"] as const).map((v) => ({ value: v, label: t(`durations.${v}`) }))} />
        </div>
        <div className="flex flex-col gap-2">
          <span className="flex items-center text-sm font-medium">{t("who")} <span className="ml-1.5 text-xs font-normal text-muted-foreground">{t("whoHint")}</span>{ai.tech && <AiTag />}</span>
          <div className="flex flex-wrap gap-2">
            {[...techs.map((x) => ({ id: x.id as string | null, name: x.isSelf ? `${x.name} (${tst("me")})` : x.name })), { id: null, name: t("anyone") }].map((x) => (
              <button key={x.id ?? "any"} type="button" aria-pressed={tech === x.id} onClick={() => { setTech(x.id); setAi((a) => ({ ...a, tech: false })); }}
                className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium", tech === x.id ? "border-primary bg-blue-50 text-primary" : "bg-white text-zinc-700")}>
                {tech === x.id && <Check className="size-3.5" />}{x.name}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="flex items-center gap-3 p-4">
        <span className="flex size-9 items-center justify-center rounded-md bg-blue-50 text-primary"><CalendarPlus className="size-4" /></span>
        <div className="flex flex-1 flex-col leading-tight">
          <span className="text-sm font-medium capitalize">{dayLong(date)} · {slot}</span>
          <span className="text-xs text-muted-foreground">{t(`durations.${duration}`)} · {techName}</span>
        </div>
        {current && (
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => confirm(t("cancelConfirm")) && start(async () => { await cancelInstall(projectId); router.push("/raspored"); })}>
            <Trash2 />{t("cancel")}
          </Button>
        )}
      </Card>
      {!ok && <span className="text-sm text-red-600">{t("busyError")}</span>}

      <ActionBar>
        <Button asChild variant="outline" size="lg" className="w-12 px-0 md:w-auto md:px-4">
          <Link href="/projekti" aria-label={tc("cancel")}><ChevronLeft /><span className="hidden md:inline">{tc("cancel")}</span></Link>
        </Button>
        <span className="hidden flex-1 md:block" />
        <Button size="lg" className="flex-1 md:flex-none" disabled={!ok || pending} onClick={openConfirm}>
          <CalendarPlus />{t("save")}
        </Button>
      </ActionBar>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{t("notify")}</DialogTitle></DialogHeader>
          <span className="text-sm font-medium">{t("message")} <span className="text-xs font-normal text-muted-foreground">{t("messageHint")}</span></span>
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} />
          {error && <span className="text-sm text-red-600">{error}</span>}
          <div className="flex flex-col gap-2">
            {([["whatsapp", MessageCircle, customer.phone], ["sms", Phone, customer.phone], ["email", Mail, customer.email]] as const)
              .filter(([, , sub]) => !!sub)
              .map(([via, Icon, sub]) => (
                <button key={via} type="button" disabled={pending} onClick={() => book(via)} className="flex min-h-14 items-center gap-3 rounded-lg border bg-white px-3 text-left hover:bg-zinc-50">
                  <span className="flex size-9 items-center justify-center rounded-md bg-zinc-100"><Icon className="size-4" /></span>
                  <span className="flex flex-1 flex-col leading-tight"><span className="text-sm font-medium">{t("sendVia", { via: t(`via.${via}`) })}</span><span className="text-xs text-muted-foreground">{sub}</span></span>
                  {pending ? <Loader2 className="size-4 animate-spin" /> : <ChevronRight className="size-4 text-zinc-400" />}
                </button>
              ))}
            <Button variant="ghost" disabled={pending} onClick={() => book(null)}>{t("noMessage")}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
