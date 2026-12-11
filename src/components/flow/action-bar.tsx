import { cn } from "@/lib/utils";

/** Inline row on laptop; fixed thumb-reach bar on phone. */
export function ActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <>
      <div className="h-16 md:hidden" />
      <div
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-background/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur",
          "md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
