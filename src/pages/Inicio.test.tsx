import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fetchTasks: vi.fn(),
  lastActiveDay: vi.fn(),
  setTasksCompleted: vi.fn(),
  village: undefined as { on: boolean } | null | undefined,
}));

vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/StreakCard", () => ({ StreakCard: () => null }));
vi.mock("@/components/LinksCard", () => ({ LinksCard: () => null }));
vi.mock("@/components/notifications/EnableNotificationsCard", () => ({ EnableNotificationsCard: () => null }));
vi.mock("@/components/village/VillageCard", () => ({ VillageCard: () => <h2>Sua vila</h2> }));
vi.mock("@/lib/village/store", async (original) => ({
  ...(await original<typeof import("@/lib/village/store")>()),
  useVillage: () => h.village,
}));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/lib/routine", async (original) => ({
  ...(await original<typeof import("@/lib/routine")>()),
  lastActiveDay: h.lastActiveDay,
}));
vi.mock("@/lib/tasks", async (original) => ({
  ...(await original<typeof import("@/lib/tasks")>()),
  getMyProfile: async () => ({ id: "eu", nome: "Marina Costa", role: "admin" }),
  fetchTasks: h.fetchTasks,
  setTasksCompleted: h.setTasksCompleted,
}));

import Inicio from "./Inicio";
import { emitTasksChanged } from "@/lib/taskEvents";
import { SETTLE_MS } from "@/hooks/useSettle";
import { addDaysIso, todayIso } from "@/lib/tasks";

const task = { id: "1", user_id: "eu", titulo: "Abrir o caixa", data: todayIso(), hora: "08:00", prioridade: "alta", completed: false };
const open = () =>
  render(
    <MemoryRouter>
      <Inicio />
    </MemoryRouter>
  );

beforeEach(() => {
  h.village = undefined;
  h.setTasksCompleted.mockReset().mockResolvedValue(undefined);
  h.lastActiveDay.mockReset().mockResolvedValue([]);
  h.fetchTasks.mockReset().mockImplementation(async ({ onlyPending }: { onlyPending?: boolean }) => (onlyPending ? [] : [task]));
});

describe("Início", () => {
  it("mostra as atividades de hoje", async () => {
    open();
    expect(await screen.findByText("Abrir o caixa")).toBeInTheDocument();
    expect(screen.getByText("1 pendente")).toBeInTheDocument();
  });

  describe("a vila e os números", () => {
    const order = async () => {
      open();
      const today = (await screen.findByText("Abrir o caixa")).closest("section") as HTMLElement;
      const village = screen.queryByRole("heading", { name: "Sua vila" });
      const at = (el: HTMLElement) => (el.compareDocumentPosition(today) & Node.DOCUMENT_POSITION_FOLLOWING ? "antes" : "depois");
      return { vila: village && at(village), numeros: at(screen.getByText("1 pendente")) };
    };

    it("no celular, a vila vem antes das listas e os números, depois", async () => {
      expect(await order()).toEqual({ vila: "antes", numeros: "depois" });
    });
    it.each([[null], [{ on: false }]])("sem a vila (%o), os números continuam no topo", async (village) => {
      h.village = village;
      expect((await order()).numeros).toBe("antes");
    });
    it("no computador, os números abrem a tela e a vila fica na coluna da direita", async () => {
      const wide = vi.spyOn(window, "matchMedia").mockImplementation((q) => ({ matches: q.includes("1024px"), addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as MediaQueryList);
      expect(await order()).toEqual({ vila: "depois", numeros: "antes" });
      wide.mockRestore();
    });
  });

  describe("ao concluir", () => {
    const at = (id: string, hora: string, data = todayIso()) => ({ ...task, id, titulo: `Atividade ${id}`, hora, data });
    const titles = () => screen.getAllByRole("checkbox").map((e) => e.getAttribute("aria-label"));
    const settled = () => act(() => new Promise<void>((r) => setTimeout(r, SETTLE_MS + 50)));

    it("a de hoje espera a pessoa parar e desce para o fim; reaberta, volta para o lugar dela", async () => {
      h.fetchTasks.mockImplementation(async ({ onlyPending }: { onlyPending?: boolean }) =>
        onlyPending ? [] : [at("b", "10:00"), at("a", "08:00"), { ...at("c", "07:00"), completed: true }]
      );
      open();
      expect(await screen.findByRole("checkbox", { name: 'Concluir "Atividade a"' })).toBeInTheDocument();
      expect(titles()).toEqual(['Concluir "Atividade a"', 'Concluir "Atividade b"', 'Reabrir "Atividade c"']);

      fireEvent.click(screen.getByRole("checkbox", { name: 'Concluir "Atividade a"' }));
      // Marcada na hora, no mesmo lugar: um segundo toque não pega a de baixo.
      expect(titles()).toEqual(['Reabrir "Atividade a"', 'Concluir "Atividade b"', 'Reabrir "Atividade c"']);
      await settled();
      expect(titles()).toEqual(['Concluir "Atividade b"', 'Reabrir "Atividade c"', 'Reabrir "Atividade a"']);

      fireEvent.click(screen.getByRole("checkbox", { name: 'Reabrir "Atividade a"' }));
      await settled();
      expect(titles()).toEqual(['Concluir "Atividade a"', 'Concluir "Atividade b"', 'Reabrir "Atividade c"']);
    });

    it("a atrasada fica à vista, já marcada, até a pessoa parar", async () => {
      const ontem = addDaysIso(todayIso(), -1);
      let late = [at("a", "08:00", ontem), at("b", "10:00", ontem)];
      h.setTasksCompleted.mockImplementation(async (ids: string[]) => {
        late = late.filter((r) => !ids.includes(r.id));
        emitTasksChanged();
      });
      h.fetchTasks.mockImplementation(async ({ onlyPending }: { onlyPending?: boolean }) => (onlyPending ? late : []));
      open();
      const card = within((await screen.findByText("Atrasadas (2)")).closest("section") as HTMLElement);
      fireEvent.click(card.getByRole("checkbox", { name: 'Concluir "Atividade a"' }));
      // A tela já buscou de novo, só as pendentes, e a linha continua no lugar.
      await waitFor(() => expect(h.fetchTasks).toHaveBeenCalledTimes(4));
      expect(titles()).toEqual(['Reabrir "Atividade a"', 'Concluir "Atividade b"']);
      await settled();
      expect(titles()).toEqual(['Concluir "Atividade b"']);
    });
  });

  it("sem conexão, mostra o erro em vez de um dia vazio", async () => {
    h.fetchTasks.mockRejectedValueOnce(new Error("Failed to fetch"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar suas atividades.");
    expect(screen.queryByText("Nada marcado para hoje")).toBeNull();
    expect(screen.queryByText("Monte sua rotina")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Abrir o caixa")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("uma falha depois não apaga o que a pessoa está escrevendo na rotina", async () => {
    h.fetchTasks.mockResolvedValue([]);
    open();
    const field = await screen.findByLabelText(/O que você faz no dia a dia/);
    fireEvent.change(field, { target: { value: "08:00 Abrir a loja" } });

    h.fetchTasks.mockRejectedValue(new Error("Failed to fetch"));
    emitTasksChanged();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByLabelText(/O que você faz no dia a dia/)).toHaveValue("08:00 Abrir a loja");
  });
});
