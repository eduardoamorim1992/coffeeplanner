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
export function kpiCompletedColor(value: number): string {
  return value > 0 ? "text-green-500" : "text-muted-foreground";
}

export function kpiPendingColor(value: number): string {
  return value > 0 ? "text-amber-500" : "text-muted-foreground";
}

export function kpiRateColor(rate: number, total: number): string {
  if (total <= 0) return "text-muted-foreground";
  if (rate >= 90) return "text-green-500";
  if (rate >= 60) return "text-amber-500";
  return "text-red-500";
}
