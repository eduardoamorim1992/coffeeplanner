/** Entrada dos gráficos: curta, e nenhuma para quem pede menos movimento no aparelho. */
export function chartMotion() {
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return { isAnimationActive: !still, animationDuration: 350 };
}
