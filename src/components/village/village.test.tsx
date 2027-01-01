import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Toaster, toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

const h = vi.hoisted(() => ({ image: vi.fn(), change: vi.fn(), life: vi.fn() }));

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));
vi.mock("@/lib/village/images", () => ({ villageImage: h.image, villageChange: h.change, villageLife: h.life }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

import Vila from "@/pages/Vila";
import { VillageCard } from "./VillageCard";
import { VillageNews } from "./VillageNews";
import { VillageSwitch } from "./VillageSwitch";
import { setTheme } from "@/hooks/useTheme";
import { diaEmSaoPaulo } from "../../../api/_lib/pricing";
import { emitTasksChanged } from "@/lib/taskEvents";
import { forgetVillage, loadVillage, markSeen, moveVillage, seenStage } from "@/lib/village/store";

// A vila cresce e viaja no tempo de verdade, e um computador ocupado demora mais.
vi.setConfig({ testTimeout: 30_000 });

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
const shown = () => [...picture().querySelectorAll(":scope > img")].map((i) => i.getAttribute("src"));
const life = () => picture().querySelector<HTMLElement>(".village-life");
const calm = () =>
  vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: q.includes("reduced-motion"), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);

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
  h.life.mockReset().mockResolvedValue([]);
  URL.revokeObjectURL = vi.fn();
  setTheme("light");
  moveVillage(true);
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
    await waitFor(() => expect(shown()).toEqual(["vila-4"]), { timeout: 8000 });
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
    const spy = calm();
    await loadVillage();
    markSeen(3);
    row().pontos = 20;
    show(<VillageCard />);
    expect(await screen.findByText("A padaria abriu!")).toBeInTheDocument();
    await waitFor(() => expect(shown()).toEqual(["vila-4"]));
    expect(h.change).not.toHaveBeenCalled();
    expect(h.life).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /movimento/ })).toBeNull();
    spy.mockRestore();
  });

  it("depois de 10 no dia, avisa que ela volta a crescer amanhã", async () => {
    Object.assign(row(), { dia: diaEmSaoPaulo(new Date()), no_dia: 10 });
    show(<VillageCard />);
    expect(await screen.findByText(/As 10 atividades de hoje já contaram/)).toBeInTheDocument();
  });

  it("com a cidade completa, continua crescendo nos bairros", async () => {
    row().pontos = 1234;
    show(<VillageCard />);
    expect(await screen.findByText("Faltam 16 atividades para secar o café no terreiro.")).toBeInTheDocument();
    expect(screen.getByText("14 de 30")).toBeInTheDocument();
    await waitFor(() => expect(shown()).toEqual(["vila-42"]));
    expect(picture()).toHaveAccessibleName("Desenho da sua vila, na Serra do Café, com 4 de 10 novidades. A última: Lavoura de café.");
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
    h.change.mockResolvedValue([{ url: "cidade", whole: { away: { scale: 0.7, origin: "50% 6.5%" } } }]);
    show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-5"]));
    row().pontos = 50;
    act(() => emitTasksChanged());
    await waitFor(() => expect(shown()).toEqual(["vila-5", "cidade"]));
    const [before, after] = picture().querySelectorAll<HTMLElement>(":scope > img");
    expect(before).toHaveClass("village-away");
    expect(after).toHaveClass("village-arrive");
    for (const img of [before, after]) {
      expect(img.style.getPropertyValue("--away")).toBe("0.7");
      expect(img.style.transformOrigin).toBe("50% 6.5%");
    }
    await waitFor(() => expect(shown()).toEqual(["vila-6"]), { timeout: 8000 });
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
    await waitFor(() => expect(shown()).toEqual(["vila-5"]), { timeout: 8000 });
  });
});

describe("vila em movimento", () => {
  type Run = { frames: Keyframe[]; options: KeyframeAnimationOptions; currentTime: number; play: () => void; pause: () => void };
  let runs: Run[];
  beforeEach(() => {
    runs = [];
    Element.prototype.animate = function (frames: Keyframe[], options: KeyframeAnimationOptions) {
      const run = { frames, options, currentTime: 0, play: vi.fn(), pause: vi.fn() };
      runs.push(run);
      return run as unknown as Animation;
    } as Element["animate"];
    const box = { left: 10, top: 20, width: 5, height: 5 };
    const move = { frames: [{ offset: 0 }, { offset: 1 }], ms: 4000, from: 0.25, swing: false, soft: false, origin: "50% 50%", clock: false, beat: undefined };
    h.life.mockResolvedValue([
      { url: "chao", box: { left: 0, top: 0, width: 100, height: 100 } },
      { url: "carro", box, move },
      { url: "pessoa", box, move: { ...move, swing: true, beat: "hop" } },
    ]);
  });
  afterEach(() => {
    delete Element.prototype.animate;
    vi.useRealTimers();
  });

  it("depois do desenho, cada coisa anda a partir do lugar dela", async () => {
    show(<VillageCard />);
    await waitFor(() => expect(life()).toHaveAttribute("data-on"));
    expect(shown()).toEqual(["vila-3"]);
    expect([...life().querySelectorAll("img")].map((i) => i.getAttribute("src"))).toEqual(["chao", "carro", "pessoa"]);
    expect(life().children[1]).toHaveStyle({ left: "10%", top: "20%", width: "5%", height: "5%" });
    // O carro, a pessoa e os passinhos dela.
    expect(runs.map((r) => [r.options.duration, r.options.direction, r.currentTime])).toEqual([
      [4000, "normal", 1000],
      [4000, "alternate", 1000],
      [240, "alternate", 0],
    ]);
  });

  it("o botão para e liga, e a escolha fica guardada no aparelho", async () => {
    const { unmount } = show(<VillageCard />);
    await waitFor(() => expect(runs).toHaveLength(3));
    fireEvent.click(screen.getByRole("button", { name: "Parar o movimento" }));
    runs.forEach((r) => expect(r.pause).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Ligar o movimento" }));
    runs.forEach((r) => expect(r.play).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Parar o movimento" }));
    expect(localStorage.getItem("vila:parada")).toBe("1");

    unmount();
    h.life.mockClear();
    show(<VillageCard />);
    await waitFor(() => expect(shown()).toEqual(["vila-3"]));
    expect(screen.getByRole("button", { name: "Ligar o movimento" })).toBeInTheDocument();
    expect(h.life).not.toHaveBeenCalled();
  });

  it("sai de cena enquanto a novidade cresce e volta com o desenho novo", async () => {
    show(<VillageCard />);
    await waitFor(() => expect(life()).toHaveAttribute("data-on"));
    row().pontos = 20;
    act(() => emitTasksChanged());
    await waitFor(() => expect(shown()).toEqual(["vila-3", "fundo"]));
    expect(life()).not.toHaveAttribute("data-on");
    await waitFor(() => expect(h.life).toHaveBeenLastCalledWith(4, false), { timeout: 8000 });
    await waitFor(() => expect(life()).toHaveAttribute("data-on"));
  });

  it("descansa quando ninguém mexe na página e volta com o primeiro toque", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    show(<VillageCard />);
    await waitFor(() => expect(runs).toHaveLength(3));
    await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));
    expect(runs[0].pause).not.toHaveBeenCalled();
    fireEvent.pointerMove(window);
    await act(() => vi.advanceTimersByTimeAsync(2 * 60_000));
    expect(runs[0].pause).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(70_000));
    expect(runs[0].pause).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(window);
    expect(runs[0].play).toHaveBeenCalledTimes(1);
  });

  it("sem conseguir montar o movimento, fica o desenho parado", async () => {
    h.life.mockRejectedValue(new Error("sem conexão"));
    show(<VillageCard />);
    await waitFor(() => expect(h.life).toHaveBeenCalled());
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect(shown()).toEqual(["vila-3"]);
    expect(life()).toBeNull();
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
    const steps = within((await screen.findByText("O que abre na vila do café")).closest("section") as HTMLElement);
    expect(steps.getByText("3 de 18 novidades · 17 atividades na conta")).toBeInTheDocument();
    const rows = steps.getAllByRole("listitem");
    expect(rows).toHaveLength(18);
    expect(steps.getAllByRole("img", { name: "Já abriu" })).toHaveLength(3);
    expect(within(rows[3]).getByRole("img", { name: "A próxima" })).toBeInTheDocument();
    expect(rows[3]).toHaveTextContent("Padaria20 atividades");
    expect(rows[0]).toHaveTextContent("Primeiras árvores1 atividade");
  });

  it("no começo, mostra a vila do café e o primeiro bairro, ainda fechado", async () => {
    visit();
    const places = within(await screen.findByRole("list", { name: "Lugares da vila" }));
    expect(places.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Vila do café3 de 18", "Praia do Sol530 atividades"]);
    expect(places.getAllByRole("button")).toHaveLength(1);
    expect(places.getByRole("img", { name: "Ainda não abriu" })).toBeInTheDocument();
  });

  it("dá para visitar os lugares que já abriram e voltar, sem perder o que falta", async () => {
    row().pontos = 1094;
    h.change.mockImplementation(async (from: number, to: number) => [{ url: `vila-${to}`, whole: { slide: from < to ? 1 : -1 } }]);
    visit();
    const title = (name: string) => screen.findByRole("heading", { name });
    await title("O que abre no Parque das Luzes");
    expect(screen.getByText("9 de 10 novidades · 1.094 atividades na conta")).toBeInTheDocument();
    await waitFor(() => expect(shown()).toEqual(["vila-37"]));

    const into = vi.fn();
    Element.prototype.scrollIntoView = into;
    fireEvent.click(screen.getByRole("button", { name: /^Praia do Sol/ }));
    await title("O que abre na Praia do Sol");
    expect(into).toHaveBeenCalledWith({ inline: "center", block: "nearest", behavior: "smooth" });
    expect(screen.getByRole("button", { name: /^Praia do Sol/ })).toHaveAttribute("aria-current", "true");
    expect(picture()).toHaveAccessibleName("Desenho da sua vila, na Praia do Sol, com 10 de 10 novidades. A última: Farol.");
    expect(screen.getByText("Faltam 6 atividades para inaugurar a montanha-russa.")).toBeInTheDocument();
    // Os dois desenhos andam juntos, para o lado de onde a praia fica.
    await waitFor(() => expect(shown()).toEqual(["vila-37", "vila-28"]));
    const [leaves, enters] = picture().querySelectorAll<HTMLElement>(":scope > img");
    expect(leaves).toHaveClass("village-leave");
    expect(enters).toHaveClass("village-enter");
    expect(enters.style.getPropertyValue("--way")).toBe("-1");
    await waitFor(() => expect(shown()).toEqual(["vila-28"]), { timeout: 8000 });
    expect(seenStage()).toBe(37);

    fireEvent.click(screen.getByRole("button", { name: /^Parque das Luzes/ }));
    await title("O que abre no Parque das Luzes");
    await waitFor(() => expect(h.change).toHaveBeenLastCalledWith(28, 37, false));
    await waitFor(() => expect(shown()).toEqual(["vila-37"]), { timeout: 8000 });
    // Desenho guardado não é jogado fora: ele aparece de novo.
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    delete Element.prototype.scrollIntoView;
  });

  it("quem ganhou vários lugares de uma vez passa por eles, um por um", async () => {
    row().pontos = 420;
    await loadVillage();
    row().pontos = 1094;
    h.change.mockImplementation(async (_: number, to: number) => [{ url: `vila-${to}`, whole: {} }]);
    visit();
    expect(await screen.findByText("21 novidades na sua vila!")).toBeInTheDocument();
    expect(seenStage()).toBe(37);
    await waitFor(() => expect(h.change).toHaveBeenLastCalledWith(28, 37, false), { timeout: 15_000 });
    expect(h.change.mock.calls.map(([from, to]) => [from, to])).toEqual([[16, 18], [18, 28], [28, 37]]);
    await waitFor(() => expect(shown()).toEqual(["vila-37"]), { timeout: 8000 });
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
