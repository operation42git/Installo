"use client";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { CalendarCheck, Loader2 } from "lucide-react";
import { Segmented } from "@/components/flow/segmented";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { scheduleInstall } from "@/server/actions";
import { cn } from "@/lib/utils";

type Slot = "08:00" | "12:00" | "15:00";
type Dur = "half" | "full" | "two";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Minimal scheduling for this slice: pick a working day, a start slot and a
 * duration. The week calendar with crews and busy days from the prototype
 * comes in a later slice.
 */
export function ScheduleForm({ projectId, initial, customer }: {
  projectId: string;
  initial: { date: string | null; slot: string | null; duration: string };
  customer: { name: string; phone: string };
}) {
  const t = useTranslations("schedule");
  const format = useFormatter();
  const days = useMemo(() => {
    const out: string[] = [];
    const d = new Date();
    while (out.length < 12) { d.setDate(d.getDate() + 1); if (d.getDay() !== 0) out.push(iso(d)); }
    return out;
  }, []);
  const [date, setDate] = useState(initial.date ?? days[0]);
  const [slot, setSlot] = useState<Slot>((initial.slot as Slot) ?? "08:00");
  const [duration, setDuration] = useState<Dur>(initial.duration as Dur);
  const [pending, start] = useTransition();

  return (
    <Card className="flex flex-col gap-5 p-4 md:p-6">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("day")}</span>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => {
            const dt = new Date(`${d}T12:00:00`);
            const on = d === date;
            return (
              <button key={d} type="button" onClick={() => setDate(d)} aria-pressed={on}
                className={cn("flex min-w-16 flex-col items-center rounded-lg border px-2 py-2 text-sm", on ? "border-primary bg-primary text-white" : "bg-white")}>
                <span className={cn("text-xs", on ? "text-white/80" : "text-muted-foreground")}>{format.dateTime(dt, { weekday: "short" })}</span>
                <span className="font-semibold">{format.dateTime(dt, { day: "numeric", month: "numeric" })}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("slot")}</span>
        <Segmented value={slot} onChange={setSlot} options={(["08:00", "12:00", "15:00"] as const).map((s) => ({ value: s, label: t(`slots.${s}`) }))} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-sm font-medium">{t("duration")}</span>
        <Segmented value={duration} onChange={setDuration} options={(["half", "full", "two"] as const).map((s) => ({ value: s, label: t(`durations.${s}`) }))} />
        <span className="text-xs text-muted-foreground">{t("estimate")}</span>
      </div>
      <div className="rounded-lg bg-zinc-50 p-3 text-sm">
        {t("scheduledFor", { date: format.dateTime(new Date(`${date}T12:00:00`), { weekday: "long", day: "numeric", month: "numeric" }), time: slot })}
        {customer.name && <span className="text-muted-foreground"> · {customer.name} {customer.phone}</span>}
      </div>
      <Button size="lg" disabled={pending} onClick={() => start(() => scheduleInstall(projectId, { date, slot, duration }))}>
        {pending ? <Loader2 className="animate-spin" /> : <CalendarCheck />}{t("save")}
      </Button>
    </Card>
  );
}
