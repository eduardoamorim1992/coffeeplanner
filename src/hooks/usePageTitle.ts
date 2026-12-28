import { useEffect } from "react";

const BRAND = "Coffe Planner";

/** Nome da tela na aba do navegador, com o número de avisos novos na frente. */
export function pageTitle(title: string, unseen = 0): string {
  const base = title && title !== BRAND ? `${title} — ${BRAND}` : BRAND;
  return unseen > 0 ? `(${unseen > 99 ? "99+" : unseen}) ${base}` : base;
}

/** Caminho da tela → nome da aba: ["Principal", "Minha agenda", "Metas"] → "Minha agenda · Metas". */
export function titleFromCrumbs(labels: string[]): string {
  return labels.filter((l) => l && l !== "Principal").slice(-2).join(" · ");
}

export function usePageTitle(title: string, unseen = 0): void {
  useEffect(() => {
    document.title = pageTitle(title, unseen);
  }, [title, unseen]);
}
