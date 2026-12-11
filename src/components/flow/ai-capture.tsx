"use client";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Loader2, Mic, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useDictation } from "@/voice/use-dictation";
import { cn } from "@/lib/utils";

/**
 * The AI half of an input step: dictate or paste free text, then let AI fill
 * the structured fields. The manual form is always right below, and anything
 * AI fills is marked for confirmation.
 */
export function AiCapture({ title, text, placeholder, onExtract, compact }: {
  title: string;
  text: string;
  placeholder: string;
  onExtract: (text: string) => Promise<void>;
  compact?: boolean;
}) {
  const t = useTranslations("ai");
  const locale = useLocale();
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  const dict = useDictation({
    language: locale === "hr" ? "hr-HR" : "en-US",
    onText: (s) => setValue((v) => (v ? `${v.trimEnd()} ${s}` : s)),
  });
  const run = () => {
    dict.stop();
    start(async () => {
      await onExtract(value);
      setValue("");
    });
  };
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-ai-border bg-ai-soft p-4">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-white text-ai">
          <Sparkles className="size-4" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-medium">{title}</span>
          {!compact && <span className="text-sm text-muted-foreground">{text}</span>}
        </div>
      </div>
      <Textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={dict.listening ? t("listening") : placeholder}
        rows={compact ? 2 : 3}
        className={cn("bg-white", dict.listening && "ring-2 ring-ai/40")}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={dict.toggle} disabled={!dict.supported} className="bg-white">
          {dict.listening ? <Square className="text-red-600" /> : <Mic />}
          {dict.listening ? t("stop") : t("dictate")}
        </Button>
        <Button type="button" onClick={run} disabled={!value.trim() || pending} className="bg-ai hover:bg-ai/90">
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {t("fill")}
        </Button>
      </div>
      {!dict.supported && <span className="text-xs text-muted-foreground">{t("voiceUnsupported")}</span>}
      {dict.error && dict.error !== "unsupported" && <span className="text-xs text-red-600">{dict.error}</span>}
    </div>
  );
}

export function AiTag() {
  return (
    <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-ai-soft px-1.5 py-px text-[10px] font-semibold text-ai">
      <Sparkles className="size-2.5" />
      AI
    </span>
  );
}
