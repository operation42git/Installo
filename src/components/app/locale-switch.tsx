"use client";
import { useLocale } from "next-intl";
import { useTransition } from "react";
import { setLocale } from "@/server/actions";
import { cn } from "@/lib/utils";

export function LocaleSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const [pending, start] = useTransition();
  return (
    <div className={cn("inline-flex rounded-md border bg-background p-0.5 text-xs", pending && "opacity-60", className)}>
      {(["hr", "en"] as const).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => start(() => setLocale(l))}
          className={cn("rounded px-2 py-1 font-medium uppercase", l === locale ? "bg-zinc-900 text-white" : "text-muted-foreground")}
          aria-pressed={l === locale}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
