import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));

/** +5511999998888 → +55 (11) 99999-8888 (formato BR); outros países: +CC resto. */
export function formatPhone(p: string): string {
  const d = p.replace(/\D/g, "");
  if (d.startsWith("55") && (d.length === 13 || d.length === 12)) {
    const ddd = d.slice(2, 4);
    const num = d.slice(4);
    const cut = num.length - 4;
    return `+55 (${ddd}) ${num.slice(0, cut)}-${num.slice(cut)}`;
  }
  return `+${d}`;
}

export const dateTime = (d: string | Date) =>
  new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
