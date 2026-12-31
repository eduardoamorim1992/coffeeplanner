import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster, toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

const h = vi.hoisted(() => ({ image: vi.fn(), change: vi.fn() }));

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));
vi.mock("@/lib/village/images", () => ({ villageImage: h.image, villageChange: h.change }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

import Vila from "@/pages/Vila";
import { VillageCard } from "./VillageCard";
import { VillageNews } from "./VillageNews";
import { VillageSwitch } from "./VillageSwitch";
import { setTheme } from "@/hooks/useTheme";
import { diaEmSaoPaulo } from "../../../api/_lib/pricing";
import { emitTasksChanged } from "@/lib/taskEvents";
import { forgetVillage, loadVillage, markSeen } from "@/lib/village/store";

const row = () => db.tables.vila[0];
const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
const show = (page: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={["/tarefas"]}>
      <Where />
      <Toaster />
      <Routes>
        <Route path="/vila" element={<Vila />} />
        <Route path="*" element={page} />
      </Routes>
      <VillageNews />
    </MemoryRouter>
  );
const picture = () => screen.getByRole("img", { name: /Desenho da sua vila/ });
const shown = () => [...picture().querySelectorAll("img")].map((i) => i.getAttribute("src"));

beforeEach(() => {
  toast.dismiss();
  act(() => forgetVillage());
  db.reset();
  db.session = { access_token: "t", user: { id: "ana", email: "ana@loja.com" } };
  db.tables = {
    users: [{ id: "ana", nome: "Ana", email: "ana@loja.com" }],
    vila: [{ user_id: "ana", pontos: 17, dia: "2026-12-30", no_dia: 2, ligada: true }],
  };
  h.image.mockReset().mockImplementation(async (stage: number, dark: boolean) => `vila-${stage}${dark ? "-noite" : ""}`);
  h.change.mockReset().mockResolvedValue([{ url: "fundo" }, { html: "<svg><g class='village-pop' /></svg>" }]);
  URL.revokeObjectURL = vi.fn();
  setTheme("light");
});

describe("cartão da vila", () => {
  it("mostra a vila e o que falta para a próxima novidade", async () => {
    show(<VillageCard />);
    expect(await screen.findByText("Faltam 3 atividades para abrir a padaria.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "7");
    expect(screen.getByText("7 de 10")).toBeInTheDocument();
    await waitFor(() => expect(shown()).toEqual(["vila-3"]));
    expect(picture()).toHaveAccessibleName("Desenho da sua vila, com 3 de 18 novidades. A última: Mesas na calçada.");
  });

  it("de noite no tema escuro", async () => {
    show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-3"]));
    act(() => setTheme("dark"));
    await waitFor(() => expect(shown()).toEqual(["vila-3-noite"]));
  });

  it("a novidade cresce na frente da pessoa, uma vez só, e o texto conta o que abriu", async () => {
    const { unmount } = show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-3"]));
    row().pontos = 20;
    act(() => emitTasksChanged());
    expect(await screen.findByText("A padaria abriu!")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("A padaria abriu! Faltam 15 atividades para abrir a livraria.");
    expect(h.change).toHaveBeenCalledWith(3, 4, false);
    expect(shown()).toEqual(["vila-3", "fundo"]);
    await waitFor(() => expect(shown()).toEqual(["vila-4"]), { timeout: 3000 });
    // Quem está vendo a vila não precisa do aviso.
    expect(screen.queryByText("Sua vila cresceu.")).toBeNull();

    unmount();
    show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-4"]));
    expect(h.change).toHaveBeenCalledTimes(1);
  });

  it("o que abriu com o sistema fechado cresce na visita seguinte", async () => {
    await loadVillage();
    markSeen(3);
    row().pontos = 36;
    show(<VillageCard />);
    expect(await screen.findByText("2 novidades na sua vila!")).toBeInTheDocument();
    expect(h.change).toHaveBeenCalledWith(3, 5, false);
  });

  it("quem pediu menos movimento vê a vila nova direto", async () => {
    const calm = vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: q.includes("reduced-motion"), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
    await loadVillage();
    markSeen(3);
    row().pontos = 20;
    show(<VillageCard />);
    expect(await screen.findByText("A padaria abriu!")).toBeInTheDocument();
    await waitFor(() => expect(shown()).toEqual(["vila-4"]));
    expect(h.change).not.toHaveBeenCalled();
    calm.mockRestore();
  });

  it("depois de 10 no dia, avisa que ela volta a crescer amanhã", async () => {
    Object.assign(row(), { dia: diaEmSaoPaulo(new Date()), no_dia: 10 });
    show(<VillageCard />);
    expect(await screen.findByText(/As 10 atividades de hoje já contaram/)).toBeInTheDocument();
  });

  it("completa, mostra o total no lugar da barra", async () => {
    row().pontos = 1234;
    show(<VillageCard />);
    expect(await screen.findByText("Sua vila está completa.")).toBeInTheDocument();
    expect(screen.getByText("1.234 atividades ergueram esta vila.")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("some quando a pessoa a esconde ou quando o banco ainda não tem a vila", async () => {
    row().ligada = false;
    const { unmount } = show(<VillageCard />);
    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Sua vila")).toBeNull());
    unmount();
    db.missing.add("vila");
    act(() => forgetVillage());
    show(<VillageCard />);
    await waitFor(() => expect(screen.queryByText("Sua vila")).toBeNull());
  });
});

describe("aviso em outras telas", () => {
  it("quando algo abre, mostra e leva até a vila", async () => {
    show(<p>Tarefas</p>);
    await waitFor(() => expect(db.calls).toContain("select vila"));
    await act(() => new Promise((r) => setTimeout(r, 20)));
    row().pontos = 20;
    act(() => emitTasksChanged());
    expect(await screen.findByText("Sua vila cresceu.")).toBeInTheDocument();
    expect(screen.getByText("A padaria abriu!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/vila");
    expect(await screen.findByRole("heading", { level: 1, name: "Sua vila" })).toBeInTheDocument();
  });

  it("quando nada abre, fica quieto", async () => {
    show(<p>Tarefas</p>);
    await waitFor(() => expect(db.calls).toContain("select vila"));
    row().pontos = 19;
    act(() => emitTasksChanged());
    await waitFor(() => expect(db.calls.filter((c) => c === "select vila")).toHaveLength(2));
    expect(screen.queryByText("Sua vila cresceu.")).toBeNull();
  });
});

describe("quando o desenho muda", () => {
  it("a ilha aumentou: a câmera se afasta, e no fim fica só o desenho novo", async () => {
    row().pontos = 49;
    h.change.mockResolvedValue([{ url: "cidade", away: { scale: 0.7, origin: "50% 6.5%" } }]);
    show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-5"]));
    row().pontos = 50;
    act(() => emitTasksChanged());
    await waitFor(() => expect(shown()).toEqual(["vila-5", "cidade"]));
    const [before, after] = picture().querySelectorAll("img");
    expect(before).toHaveClass("village-away");
    expect(after).toHaveClass("village-arrive");
    for (const img of [before, after]) {
      expect(img.style.getPropertyValue("--away")).toBe("0.7");
      expect(img.style.transformOrigin).toBe("50% 6.5%");
    }
    await waitFor(() => expect(shown()).toEqual(["vila-6"]), { timeout: 3000 });
    expect(before).not.toHaveClass("village-away");
  });

  it("se algo mais abre no meio, o que está crescendo fica na tela até o próximo desenho", async () => {
    show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-3"]));
    row().pontos = 20;
    act(() => emitTasksChanged());
    await waitFor(() => expect(shown()).toEqual(["vila-3", "fundo"]));
    let draw: ((url: string) => void) | undefined;
    h.image.mockImplementationOnce(() => new Promise<string>((done) => (draw = done)));
    row().pontos = 35;
    act(() => emitTasksChanged());
    await waitFor(() => expect(draw).toBeDefined());
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(shown()).toEqual(["vila-3", "fundo"]);
    act(() => draw?.("vila-4"));
    await waitFor(() => expect(shown()).toEqual(["vila-4", "fundo"]));
    expect(h.change).toHaveBeenLastCalledWith(4, 5, false);
    await waitFor(() => expect(shown()).toEqual(["vila-5"]), { timeout: 3000 });
  });
});

describe("mostrar ou esconder", () => {
  it("a opção guarda a escolha; sem conexão, volta atrás e avisa", async () => {
    const asked = vi.fn();
    db.rpcs.vila_mostrar = asked;
    show(<VillageSwitch />);
    const option = await screen.findByRole("switch", { name: "Mostrar a vila no Início" });
    expect(option).toBeChecked();
    fireEvent.click(option);
    expect(option).not.toBeChecked();
    expect(await screen.findByText("A vila saiu do Início")).toBeInTheDocument();
    expect(asked).toHaveBeenCalledWith({ p_ligada: false });

    db.offline = true;
    fireEvent.click(option);
    expect(await screen.findByText("Não foi possível mudar a vila. Tente de novo.")).toBeInTheDocument();
    expect(option).not.toBeChecked();
  });
});

describe("página da vila", () => {
  const visit = () =>
    render(
      <MemoryRouter>
        <Vila />
        <VillageNews />
      </MemoryRouter>
    );

  it("lista o que já abriu, a próxima e as que ainda faltam", async () => {
    visit();
    const steps = within((await screen.findByText("O que abre na vila")).closest("section") as HTMLElement);
    expect(steps.getByText("3 de 18 novidades · 17 atividades na conta")).toBeInTheDocument();
    const rows = steps.getAllByRole("listitem");
    expect(rows).toHaveLength(18);
    expect(steps.getAllByRole("img", { name: "Já abriu" })).toHaveLength(3);
    expect(within(rows[3]).getByRole("img", { name: "A próxima" })).toBeInTheDocument();
    expect(rows[3]).toHaveTextContent("Padaria20 atividades");
    expect(rows[0]).toHaveTextContent("Primeiras árvores1 atividade");
  });

  it("sem conexão, oferece tentar de novo", async () => {
    db.offline = true;
    visit();
    const retry = await screen.findByRole("button", { name: "Tentar de novo" });
    db.offline = false;
    fireEvent.click(retry);
    expect(await screen.findByText("Faltam 3 atividades para abrir a padaria.")).toBeInTheDocument();
  });

  it("no celular, dá para ver de perto e voltar", async () => {
    visit();
    fireEvent.click(await screen.findByRole("button", { name: "Ver a vila de perto" }));
    expect(screen.getByRole("button", { name: "Ver a vila inteira" })).toBeInTheDocument();
  });
});
