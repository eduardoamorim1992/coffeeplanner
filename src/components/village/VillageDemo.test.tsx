import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

const h = vi.hoisted(() => ({ image: vi.fn(), change: vi.fn() }));

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));
vi.mock("@/lib/village/images", () => ({ villageImage: h.image, villageChange: h.change }));

import { SKY } from "@/lib/village/art/scene";
import { loadVillage, seenStage } from "@/lib/village/store";
import { VillageDemo } from "./VillageDemo";

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await wait(0);
};
const caption = () => screen.getByText(/^\d+ atividades concluídas$/, { selector: "p span" }).textContent;
const picture = () => screen.getByRole("img").querySelector("img")?.getAttribute("src");
const show = async () => {
  render(<VillageDemo cta={<a href="/cadastro">Começar teste grátis</a>} />);
  await wait(0);
};

/** Um navegador que avisa o que está à vista: `see` diz quanto da vila aparece. */
function fakeObserver() {
  const seen: { cb: IntersectionObserverCallback; margin?: string }[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(cb: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        seen.push({ cb, margin: options?.rootMargin });
      }
      observe() {}
      disconnect() {}
    }
  );
  const tell = (ratio: number, only: (margin?: string) => boolean) =>
    act(async () => {
      for (const { cb, margin } of [...seen]) {
        if (only(margin)) cb([{ isIntersecting: ratio > 0, intersectionRatio: ratio }] as IntersectionObserverEntry[], {} as IntersectionObserver);
      }
      await vi.advanceTimersByTimeAsync(0);
    });
  return { near: () => tell(1, (m) => m === "600px"), see: (ratio: number) => tell(ratio, (m) => m !== "600px") };
}

beforeEach(() => {
  vi.useFakeTimers();
  h.image.mockReset().mockImplementation(async (stage: number, dark: boolean) => `vila-${stage}${dark ? "-noite" : ""}`);
  h.change.mockReset().mockResolvedValue([]);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a vila na página de vendas", () => {
  it("cresce sozinha, da cafeteria à cidade, e para no fim", async () => {
    await show();
    expect(caption()).toBe("0 atividades concluídas");
    expect(screen.getByText("Tudo começa com uma cafeteria.")).toBeInTheDocument();
    await wait(1400);
    expect(caption()).toBe("10 atividades concluídas");
    for (const next of [35, 50, 150, 230, 420, 500]) {
      await wait(2800);
      expect(caption()).toBe(`${next} atividades concluídas`);
    }
    expect(h.change).toHaveBeenLastCalledWith(16, 18, false);
    await wait(20000);
    expect(caption()).toBe("500 atividades concluídas");
    expect(picture()).toBe("vila-18");

    await press("Ver do começo");
    expect(caption()).toBe("0 atividades concluídas");
    expect(picture()).toBe("vila-0");
    await wait(1400);
    expect(caption()).toBe("10 atividades concluídas");
  });

  it("quem visita escolhe onde parar e continua quando quiser", async () => {
    await show();
    await press("150 atividades concluídas");
    expect(screen.getByRole("button", { name: "150 atividades concluídas" })).toHaveAttribute("aria-current", "step");
    await wait(10000);
    expect(caption()).toBe("150 atividades concluídas");
    await press("Continuar");
    await wait(2800);
    expect(caption()).toBe("230 atividades concluídas");
    await press("Pausar");
    await wait(10000);
    expect(caption()).toBe("230 atividades concluídas");
  });

  it("só baixa o desenho quando a página chega perto e só cresce à vista", async () => {
    const eye = fakeObserver();
    await show();
    expect(h.image).not.toHaveBeenCalled();
    await eye.near();
    expect(h.image).toHaveBeenCalled();
    await wait(10000);
    expect(caption()).toBe("0 atividades concluídas");
    await eye.see(0.3);
    await wait(10000);
    expect(caption()).toBe("0 atividades concluídas");
    await eye.see(0.6);
    await wait(1400);
    expect(caption()).toBe("10 atividades concluídas");
    await eye.see(0);
    await wait(10000);
    expect(caption()).toBe("10 atividades concluídas");
  });

  it("sem conseguir baixar o desenho, o passeio não começa", async () => {
    h.image.mockRejectedValue(new Error("sem conexão"));
    await show();
    await wait(10000);
    expect(caption()).toBe("0 atividades concluídas");
  });

  it("quem pede menos movimento no aparelho já vê a cidade, parada", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("reduce"), addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    await show();
    await wait(10000);
    expect(caption()).toBe("500 atividades concluídas");
    expect(picture()).toBe("vila-18");
    expect(h.change).not.toHaveBeenCalled();
  });

  it("de dia e de noite, com o céu da seção igual ao do desenho", async () => {
    await show();
    const section = screen.getByRole("region", { name: "Cada atividade concluída faz uma vila crescer" });
    expect(section.className).toContain(`bg-[${SKY.day}]`);
    await press("Ver de noite");
    expect(picture()).toBe("vila-0-noite");
    expect(section.className).toContain(`bg-[${SKY.night}]`);
    await press("Ver de dia");
    expect(picture()).toBe("vila-0");
    expect(section.className).toContain(`bg-[${SKY.day}]`);
  });

  it("não mexe na vila de quem está logado", async () => {
    db.reset();
    db.session = { access_token: "t", user: { id: "ana", email: "ana@loja.com" } };
    db.tables = {
      users: [{ id: "ana", nome: "Ana", email: "ana@loja.com" }],
      vila: [{ user_id: "ana", pontos: 17, dia: "2026-12-30", no_dia: 2, ligada: true }],
    };
    await loadVillage();
    expect(seenStage()).toBe(3);
    await show();
    await press("500 atividades concluídas");
    await wait(3000);
    expect(picture()).toBe("vila-18");
    expect(seenStage()).toBe(3);
  });
});
