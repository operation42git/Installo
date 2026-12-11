export function CustomerHeader({ company, sub }: { company: string; sub?: string }) {
  const initials = company.split(/\s+/).filter((w) => /^[A-ZČĆŽŠĐ]/.test(w)).slice(0, 2).map((w) => w[0]).join("");
  return (
    <header className="sticky top-0 z-10 border-b bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
        <div className="flex size-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white">{initials || "K"}</div>
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-semibold">{company}</span>
          {sub && <span className="truncate text-xs text-muted-foreground">{sub}</span>}
        </div>
      </div>
    </header>
  );
}
