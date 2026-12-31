/** Cores das duas séries, vindas do tema. */
export const CHART_DONE = "hsl(var(--success))";
export const CHART_PENDING = "hsl(var(--quiet))";

/** Entrada dos gráficos: curta, e nenhuma para quem pede menos movimento no aparelho. */
export function chartMotion() {
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return { isAnimationActive: !still, animationDuration: 350 };
}
