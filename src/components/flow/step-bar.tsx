import Link from "next/link";
import { Check, X } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";

export const STEPS = ["kontakt", "uvjeti", "radovi", "ponuda"] as const;
export type Step = (typeof STEPS)[number];

/** Project progress bar shown on every step; tap any step to jump there. */
export async function StepBar({ projectId, current, customer }: { projectId: string; current: Step; customer?: string }) {
  const t = await getTranslations("steps");
  const idx = STEPS.indexOf(current);
  return (
    <div className="sticky top-14 z-10 border-b bg-background/95 backdrop-blur md:top-0">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 md:px-8">
        <div className="hidden min-w-0 flex-col leading-tight md:flex md:w-44">
          <span className="truncate text-sm font-medium">{customer || "—"}</span>
          <span className="text-xs text-muted-foreground">{t("stepOf", { n: idx + 1 })}</span>
        </div>
        <ol className="flex flex-1 items-center gap-1.5">
          {STEPS.map((s, i) => (
            <li key={s} className="flex flex-1 items-center gap-1.5">
              <Link
                href={`/projekti/${projectId}/${s}`}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-xs font-medium",
                  i === idx ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
                aria-current={i === idx ? "step" : undefined}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border text-[11px]",
                    i < idx && "border-primary bg-primary text-white",
                    i === idx && "border-primary text-primary",
                  )}
                >
                  {i < idx ? <Check className="size-3" /> : i + 1}
                </span>
                <span className={cn("truncate", i !== idx && "hidden sm:inline")}>{t(s)}</span>
              </Link>
              {i < STEPS.length - 1 && <span className={cn("h-px w-3 shrink-0 sm:w-6", i < idx ? "bg-primary" : "bg-border")} />}
            </li>
          ))}
        </ol>
        <Link href="/projekti" className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent" aria-label={t("saveExit")} title={t("saveExit")}>
          <X className="size-4" />
        </Link>
      </div>
    </div>
  );
}
