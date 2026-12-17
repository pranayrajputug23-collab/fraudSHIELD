import type { RiskLevel } from "@/lib/types";

export function formatDate(value?: string, compact = false) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, compact ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" } : { dateStyle: "medium", timeStyle: "short" }).format(date);
}
export function money(amount: string | number, currency = "INR") {
  return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(Number(amount));
}
export function shortId(value: string) { return `${value.slice(0, 8)}…${value.slice(-4)}`; }
export function riskTone(level?: string): RiskLevel | "NEUTRAL" {
  return ["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(level || "") ? level as RiskLevel : "NEUTRAL";
}
