export function cn(...inputs: import("clsx").ClassValue[]) {
  return twMerge(clsx(inputs));
}
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
