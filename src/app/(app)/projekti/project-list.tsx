"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarPlus, ChevronRight, ClipboardCheck, FileText, FolderOpen, Plus, Search, SearchX, X } from "lucide-react";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PROJECT_STATUSES, type ProjectStatus } from "@/domain/status";
import { createProject } from "@/server/actions";
import { cn } from "@/lib/utils";

export type ProjectRow = {
  id: string; name: string; meta: string; status: ProjectStatus; next: string; amount: string; updated: string; href: string;
};

/** Lower case without diacritics, so "cic" finds "Kovačić". */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

/** Wraps the first match of the query in the name with a highlight. */
function Highlight({ text, q }: { text: string; q: string }) {
  const f = fold(q.trim());
  if (!f) return <>{text}</>;
  // Folding keeps one character per source character for Latin letters, so indexes line up.
  const at = fold(text).indexOf(f);
  if (at < 0 || fold(text).length !== text.length) return <>{text}</>;
  return <>{text.slice(0, at)}<mark className="rounded-[2px] bg-yellow-100 text-inherit">{text.slice(at, at + f.length)}</mark>{text.slice(at + f.length)}</>;
}

export function ProjectList({ rows, initialStatus, initialQuery, approvalOn = false, approver = false, showAmount = true }: {
  rows: ProjectRow[]; initialStatus: ProjectStatus | null; initialQuery: string;
  /** The team has installers, so the "waiting for approval" filter is shown. */
  approvalOn?: boolean; approver?: boolean; showAmount?: boolean;
}) {
  const t = useTranslations("projects");
  const tst = useTranslations("status");
  const tn = useTranslations("nav");
  const [status, setStatus] = useState<ProjectStatus | null>(initialStatus);
  const [input, setInput] = useState(initialQuery);
  const [q, setQ] = useState(initialQuery);
  const searchRef = useRef<HTMLInputElement>(null);

  // Debounce typing, then keep the filter in the URL so back, reload and shared links keep it.
  useEffect(() => { const id = setTimeout(() => setQ(input), 200); return () => clearTimeout(id); }, [input]);
  useEffect(() => {
    const p = new URLSearchParams();
    if (status) p.set("status", status);
    if (q.trim()) p.set("q", q.trim());
    const s = p.toString();
    window.history.replaceState(null, "", `/projekti${s ? `?${s}` : ""}`);
  }, [status, q]);

  const byName = useMemo(() => { const f = fold(q.trim()); return f ? rows.filter((r) => fold(r.name).includes(f)) : rows; }, [rows, q]);
  const shown = status ? byName.filter((r) => r.status === status) : byName;
  const count = (s: ProjectStatus | null) => (s ? byName.filter((r) => r.status === s).length : byName.length);
  const options: (ProjectStatus | null)[] = [null, ...PROJECT_STATUSES.filter((s) => s !== "review" || approvalOn || rows.some((r) => r.status === "review"))];
  const label = (s: ProjectStatus | null) => (s ? tst(s) : t("all"));
  const clearAll = () => { setStatus(null); setInput(""); setQ(""); };

  if (rows.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-3 p-10 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500"><FolderOpen className="size-6" /></span>
        <div><p className="font-medium">{t("empty")}</p><p className="text-sm text-muted-foreground">{t("emptyHint")}</p></div>
        <form action={createProject}><Button type="submit"><Plus />{tn("newQuote")}</Button></form>
      </Card>
    );
  }

  const search = (
    <div className="relative w-full md:w-80">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
      <input
        ref={searchRef}
        type="search"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") { setInput(""); setQ(""); } }}
        placeholder={t("search")}
        aria-label={t("search")}
        className="h-11 w-full rounded-md border bg-white pl-9 pr-9 text-base shadow-xs outline-none placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-ring md:h-10 md:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {input && (
        <button type="button" aria-label={t("clear")} onClick={() => { setInput(""); setQ(""); searchRef.current?.focus(); }}
          className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100">
          <X className="size-4" />
        </button>
      )}
    </div>
  );

  const action = (r: ProjectRow) => {
    switch (r.status) {
      case "draft": return <Button asChild variant="ghost" size="sm"><Link href={r.href}>{t("resume")}<ChevronRight /></Link></Button>;
      case "review": return approver
        ? <Button asChild size="sm"><Link href={`/projekti/${r.id}/ponuda`}><ClipboardCheck />{t("review")}</Link></Button>
        : <Button asChild variant="ghost" size="sm"><Link href={`/projekti/${r.id}/ponuda`}>{t("quote")}<ChevronRight /></Link></Button>;
      case "sent": return <Button asChild variant="outline" size="sm"><Link href={`/projekti/${r.id}/ponuda`}><FileText />{t("quote")}</Link></Button>;
      case "chosen": return <Button asChild size="sm"><Link href={`/projekti/${r.id}/montaza`}><CalendarPlus />{t("schedule")}</Link></Button>;
      case "scheduled": return <Button asChild variant="outline" size="sm"><Link href={`/projekti/${r.id}/montaza`}><CalendarPlus />{t("reschedule")}</Link></Button>;
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Filters: tabs + search on md+, search then scrolling chips on phone */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div role="tablist" aria-label={t("filter")} className="hidden rounded-lg bg-zinc-100 p-[3px] md:inline-flex">
          {options.map((s) => (
            <button key={s ?? "all"} role="tab" type="button" aria-selected={status === s} onClick={() => setStatus(s)}
              className={cn("inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-sm font-medium text-zinc-600 hover:text-zinc-900",
                status === s && "bg-white text-zinc-900 shadow-sm")}>
              {label(s)}
              <span className={cn("rounded px-1.5 text-xs tabular-nums text-zinc-500", status === s ? "bg-zinc-100" : "bg-zinc-200/70")}>{count(s)}</span>
            </button>
          ))}
        </div>
        {search}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden" role="tablist" aria-label={t("filter")}>
          {options.map((s) => (
            <button key={s ?? "all"} role="tab" type="button" aria-selected={status === s} onClick={() => setStatus(s)}
              className={cn("inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border bg-white px-3.5 text-sm font-medium text-zinc-700",
                status === s && "border-zinc-900 bg-zinc-900 text-white")}>
              {label(s)}
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", status === s ? "bg-white/20" : "bg-zinc-100 text-zinc-500")}>{count(s)}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-500"><SearchX className="size-6" /></span>
          <p className="font-medium">{q.trim() ? t("noMatch", { q: q.trim() }) : t("noMatchStatus", { status: label(status) })}</p>
          <Button variant="outline" onClick={clearAll}>{t("clearFilters")}</Button>
        </Card>
      ) : (
        <>
          {/* Laptop and tablet: table */}
          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="border-b bg-zinc-50/60 text-left text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">{t("customer")}</th>
                  <th className="px-4 py-3 font-medium">{t("next")}</th>
                  {showAmount && <th className="px-4 py-3 text-right font-medium">{t("amount")}</th>}
                  <th className="px-4 py-3 font-medium">{t("updated")}</th>
                  <th className="w-px px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map((r) => (
                  <tr key={r.id} className="relative hover:bg-zinc-50/60">
                    <td className="max-w-0 px-4 py-3 md:w-[38%]">
                      {/* The name link covers the row, so a row click opens the project where it was left. */}
                      <Link href={r.href} className="block truncate font-medium after:absolute after:inset-0"><Highlight text={r.name || t("noName")} q={q} /></Link>
                      <span className="block truncate text-xs text-muted-foreground">{r.meta}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1"><StatusBadge status={r.status} /><span className="text-xs text-muted-foreground">{r.next}</span></div>
                    </td>
                    {showAmount && <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{r.amount}</td>}
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{r.updated}</td>
                    <td className="relative z-10 whitespace-nowrap px-4 py-3 text-right">{action(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t px-4 py-2.5 text-xs text-muted-foreground">{t("shown", { x: shown.length, n: rows.length })}</div>
          </Card>

          {/* Phone: cards */}
          <div className="flex flex-col gap-3 md:hidden">
            {shown.map((r) => (
              <Card key={r.id} className="relative flex flex-col gap-1.5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <Link href={r.href} className="truncate font-medium after:absolute after:inset-0"><Highlight text={r.name || t("noName")} q={q} /></Link>
                  <StatusBadge status={r.status} />
                </div>
                <span className="truncate text-xs text-muted-foreground">{r.meta}</span>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-xs text-muted-foreground">{r.next}</span>
                  {showAmount && <span className="font-medium tabular-nums">{r.amount}</span>}
                </div>
                {r.status === "review" && approver && (
                  <Button asChild className="relative z-10 mt-1.5 w-full"><Link href={`/projekti/${r.id}/ponuda`}><ClipboardCheck />{t("review")}</Link></Button>
                )}
                {r.status === "chosen" && (
                  <Button asChild className="relative z-10 mt-1.5 w-full"><Link href={`/projekti/${r.id}/montaza`}><CalendarPlus />{t("schedule")}</Link></Button>
                )}
              </Card>
            ))}
            <p className="text-center text-xs text-muted-foreground">{t("shown", { x: shown.length, n: rows.length })}</p>
          </div>
        </>
      )}
    </div>
  );
}
