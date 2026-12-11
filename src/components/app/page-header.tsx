import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, children, className }: { title: string; subtitle?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Page({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return <div className={cn("mx-auto flex w-full flex-col gap-5 px-4 py-5 md:px-8 md:py-8", wide ? "max-w-6xl" : "max-w-3xl")}>{children}</div>;
}
