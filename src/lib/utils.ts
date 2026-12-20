import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function generateDeterministicCode(prefix: string, category: string, sequence: number): string {
  const catSlug = category
    .replace(/[^a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, "X");
  return `${prefix}-${catSlug}-${String(sequence).padStart(4, "0")}`;
}

export function generateJobCardNo(sequence: number, date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `JC-${yyyy}${mm}-${String(sequence).padStart(4, "0")}`;
}

export function generateDocNo(prefix: string, sequence: number, date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  return `${prefix}-${yyyy}${mm}-${String(sequence).padStart(4, "0")}`;
}
