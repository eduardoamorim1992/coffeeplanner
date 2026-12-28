import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pageTitle, titleFromCrumbs, usePageTitle } from "./usePageTitle";

describe("nome da aba do navegador", () => {
  it("traz a tela, a marca e os avisos novos na frente", () => {
    expect(pageTitle("Tarefas")).toBe("Tarefas — Coffe Planner");
    expect(pageTitle("Tarefas", 3)).toBe("(3) Tarefas — Coffe Planner");
    expect(pageTitle("Tarefas", 120)).toBe("(99+) Tarefas — Coffe Planner");
    expect(pageTitle("")).toBe("Coffe Planner");
  });

  it("usa os dois últimos níveis do caminho", () => {
    expect(titleFromCrumbs(["Principal", "Início"])).toBe("Início");
    expect(titleFromCrumbs(["Principal", "Minha agenda", "Metas"])).toBe("Minha agenda · Metas");
    expect(titleFromCrumbs(["Equipe", "Ana", "Calendário"])).toBe("Ana · Calendário");
  });

  it("acompanha a tela e o número de avisos", () => {
    const { rerender } = renderHook(({ t, n }) => usePageTitle(t, n), { initialProps: { t: "Equipe", n: 0 } });
    expect(document.title).toBe("Equipe — Coffe Planner");
    rerender({ t: "Equipe", n: 2 });
    expect(document.title).toBe("(2) Equipe — Coffe Planner");
  });
});
