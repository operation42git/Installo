"use client";
import { cn } from "@/lib/utils";

export function Segmented<T extends string>({ value, options, onChange, standard, label }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  /** The value that means "standard"; anything else is highlighted as an exception. */
  standard?: T;
  label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-zinc-100 p-1">
      {options.map((o) => {
        const on = o.value === value;
        const exception = on && standard !== undefined && o.value !== standard;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-10 rounded-md px-2 text-sm font-medium text-zinc-600 transition-colors",
              on && "bg-white text-zinc-900 shadow-sm",
              exception && "bg-amber-50 text-amber-800 ring-1 ring-amber-200",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
