import { cn } from "@/lib/utils";

/**
 * Drawn stand-in for a manufacturer photo (the catalog will provide real
 * images via series.imageUrl). The look varies a little per series.
 */
const LOOK: Record<string, { body: string; edge: string; led?: string; style: "flat" | "round" | "slim" | "dots" | "stripe" }> = {
  "daikin-perfera": { body: "#FFFFFF", edge: "#C4C4CC", led: "#2563EB", style: "flat" },
  "daikin-comfora": { body: "#FFFFFF", edge: "#C4C4CC", style: "round" },
  "mitsubishi-ln": { body: "#3F3F46", edge: "#27272A", led: "#F4F4F5", style: "flat" },
  "mitsubishi-ay": { body: "#FFFFFF", edge: "#C4C4CC", led: "#16A34A", style: "slim" },
  "samsung-windfree": { body: "#FFFFFF", edge: "#C4C4CC", style: "dots" },
  "gree-pular": { body: "#FFFFFF", edge: "#C4C4CC", style: "stripe" },
};

export function UnitPicture({ seriesId, imageUrl, className }: { seriesId: string; imageUrl?: string | null; className?: string }) {
  const l = LOOK[seriesId] ?? { body: "#FFFFFF", edge: "#C4C4CC", style: "flat" as const };
  return (
    <div className={cn("flex items-center justify-center rounded-lg bg-gradient-to-b from-[#E9EDF3] to-[#D8DEE7] p-3", className)}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="" className="max-h-full object-contain" />
      ) : (
        <svg viewBox="0 0 200 64" className="h-full max-h-16 w-full" aria-hidden>
          <rect x="4" y={l.style === "slim" ? 10 : 6} width="192" height={l.style === "slim" ? 40 : 46} rx={l.style === "round" ? 20 : 8} fill={l.body} stroke={l.edge} strokeWidth="1.5" />
          <rect x="14" y={l.style === "slim" ? 40 : 44} width="172" height="5" rx="2.5" fill={l.edge} opacity=".7" />
          {l.style === "dots" && Array.from({ length: 60 }, (_, i) => <circle key={i} cx={20 + (i % 30) * 5.5} cy={20 + Math.floor(i / 30) * 7} r="1" fill="#A1A1AA" />)}
          {l.style === "stripe" && <rect x="4" y="22" width="192" height="3" fill="#E4E4E7" />}
          {l.led && <circle cx="178" cy="18" r="2.5" fill={l.led} />}
        </svg>
      )}
    </div>
  );
}
