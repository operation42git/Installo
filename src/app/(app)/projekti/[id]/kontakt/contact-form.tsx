"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ArrowRight, ChevronLeft, Loader2, Mail, MapPin, Phone, Sparkles, User } from "lucide-react";
import { Page, PageHeader } from "@/components/app/page-header";
import { ActionBar } from "@/components/flow/action-bar";
import { AiCapture, AiTag } from "@/components/flow/ai-capture";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { aiContact, saveContact } from "@/server/actions";
import { cn } from "@/lib/utils";

type Fields = { customerName: string; customerPhone: string; customerEmail: string; siteAddress: string };
const MAP = { name: "customerName", phone: "customerPhone", email: "customerEmail", address: "siteAddress" } as const;

export function ContactForm({ projectId, initial }: { projectId: string; initial: Fields }) {
  const t = useTranslations("contact");
  const ta = useTranslations("ai");
  const ts = useTranslations("steps");
  const tc = useTranslations("common");
  const tn = useTranslations("nav");
  const [f, setF] = useState<Fields>(initial);
  const [ai, setAi] = useState<Partial<Record<keyof Fields, boolean>>>({});
  const [local, setLocal] = useState(false);
  const [pending, start] = useTransition();

  const set = (k: keyof Fields, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setAi((x) => ({ ...x, [k]: false })); // a manual edit counts as confirmation
  };

  const extract = async (text: string) => {
    const res = await aiContact(text);
    const next: Partial<Fields> = {};
    const marks: Partial<Record<keyof Fields, boolean>> = {};
    for (const [k, field] of Object.entries(MAP)) {
      const v = (res.data as Record<string, string | undefined>)[k];
      if (v) {
        next[field] = v;
        marks[field] = true;
      }
    }
    setF((x) => ({ ...x, ...next }));
    setAi(marks);
    setLocal(res.source === "local");
  };

  const pendingAi = Object.values(ai).some(Boolean);
  const save = () => start(() => saveContact(projectId, f, `/projekti/${projectId}/uvjeti`));

  const field = (k: keyof Fields, label: string, Icon: typeof User, props: React.ComponentProps<typeof Input> = {}, hint?: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={k} className="flex items-center">
        {label}
        {hint && <span className="ml-1.5 text-xs font-normal text-muted-foreground">{hint}</span>}
        {ai[k] && <AiTag />}
      </Label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <Input id={k} value={f[k]} onChange={(e) => set(k, e.target.value)} className={cn("h-11 pl-9", ai[k] && "border-ai-border bg-ai-soft")} {...props} />
      </div>
    </div>
  );

  return (
    <Page>
      <PageHeader title={t("title")} subtitle={t("subtitle")} className="hidden md:flex" />

      {pendingAi ? (
        <div className="flex items-center gap-3 rounded-lg border border-ai-border bg-ai-soft p-3 text-sm">
          <Sparkles className="size-4 shrink-0 text-ai" />
          <span className="flex-1">
            <b className="font-medium">{ta("filledBanner")}</b> {local ? ta("localParser") : ta("checkFix")}
          </span>
          <Button size="sm" className="bg-ai hover:bg-ai/90" onClick={() => setAi({})}>{tc("confirm")}</Button>
        </div>
      ) : (
        <>
          <AiCapture title={t("aiTitle")} text={t("aiText")} placeholder={ta("textPlaceholder")} onExtract={extract} />
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {ta("orManual")}
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <Card className="flex flex-col gap-4 p-4 md:p-6">
        {field("customerName", t("name"), User, { placeholder: t("namePh"), autoComplete: "name" })}
        <div className="grid gap-4 md:grid-cols-2">
          {field("customerPhone", t("phone"), Phone, { placeholder: t("phonePh"), inputMode: "tel", autoComplete: "tel" })}
          {field("customerEmail", t("email"), Mail, { placeholder: t("emailPh"), inputMode: "email", autoComplete: "email" }, tc("optional"))}
        </div>
        {field("siteAddress", t("address"), MapPin, { placeholder: t("addressPh"), autoComplete: "street-address" })}
      </Card>

      <ActionBar>
        <Button asChild variant="outline" className="hidden md:inline-flex">
          <Link href="/projekti"><ChevronLeft />{tn("projects")}</Link>
        </Button>
        <span className="hidden flex-1 md:block" />
        <Button size="lg" className="flex-1 md:flex-none" onClick={save} disabled={pending}>
          {ts("next", { step: ts("uvjeti") })}
          {pending ? <Loader2 className="animate-spin" /> : <ArrowRight />}
        </Button>
      </ActionBar>
    </Page>
  );
}
