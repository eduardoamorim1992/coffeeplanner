import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Primeira letra maiúscula, preservando o resto (pt-BR: "dezembro de 2026" →
 * "Dezembro de 2026"). Use no lugar da classe CSS `capitalize`, que
 * capitaliza todas as palavras ("Dezembro De 2026").
 */
export function capitalizeFirst(text: string): string {
  if (!text) return text;
  return text.charAt(0).toLocaleUpperCase("pt-BR") + text.slice(1);
}

/**
 * Cores semânticas dos indicadores. Valor zero (ou sem dados) fica neutro,
 * para uma conta nova não parecer "em alerta"; vermelho só para desempenho ruim.
 */
const GOOD = "text-emerald-700 dark:text-emerald-400";
const ATTENTION = "text-amber-700 dark:text-amber-400";
const BAD = "text-red-700 dark:text-red-400";

export function kpiCompletedColor(value: number): string {
  return value > 0 ? GOOD : "text-muted-foreground";
}

export function kpiPendingColor(value: number): string {
  return value > 0 ? ATTENTION : "text-muted-foreground";
}

export type RateLevel = "none" | "good" | "attention" | "bad";

/** Faixas da taxa de conclusão, iguais em todas as telas: 70% e 40%. */
export function rateLevel(rate: number, total: number): RateLevel {
  if (total <= 0) return "none";
  if (rate >= 70) return "good";
  return rate >= 40 ? "attention" : "bad";
}

const RATE_TEXT: Record<RateLevel, string> = { none: "text-muted-foreground", good: GOOD, attention: ATTENTION, bad: BAD };
const RATE_BAR: Record<RateLevel, string> = {
  none: "bg-muted-foreground/40",
  good: "bg-emerald-500",
  attention: "bg-amber-500",
  bad: "bg-red-500",
};

export function kpiRateColor(rate: number, total: number): string {
  return RATE_TEXT[rateLevel(rate, total)];
}

/** Cor da barra que acompanha o percentual. */
export function rateBarColor(rate: number, total: number): string {
  return RATE_BAR[rateLevel(rate, total)];
}
