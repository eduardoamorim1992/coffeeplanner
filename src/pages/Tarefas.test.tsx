import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Toaster } from "sonner";
import { Link, MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ fetchTasks: vi.fn(), deleteTasks: vi.fn(), setTasksCompleted: vi.fn(), confirmAction: vi.fn(), openNewTask: vi.fn() }));

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/lib/tasks", async (original) => ({
  ...(await original<typeof import("@/lib/tasks")>()),
  getMyProfile: async () => ({ id: "ana", nome: "Ana", role: "analista" }),
  fetchTasks: h.fetchTasks,
  deleteTasks: h.deleteTasks,
  setTasksCompleted: h.setTasksCompleted,
}));
vi.mock("@/lib/uiStore", async (original) => ({
  ...(await original<typeof import("@/lib/uiStore")>()),
  confirmAction: h.confirmAction,
  openNewTask: h.openNewTask,
}));

import Tarefas from "./Tarefas";
import { setDirectory } from "@/lib/teamDirectory";
import { SETTLE_MS } from "@/hooks/useSettle";
import { addDaysIso, todayIso } from "@/lib/tasks";

const person = (id: string, role: string) => ({ id, nome: id[0].toUpperCase() + id.slice(1), role, pending: false });
const ana = person("ana", "analista");
const carla = person("carla", "gerente");
const task = (id: string, titulo: string, criado_por: string | null) => ({
  id, titulo, criado_por, user_id: "ana", data: todayIso(), hora: null, prioridade: "media" as const, completed: false,
});

const open = (path = "/tarefas") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Tarefas />
      <Link to="/tarefas?periodo=hoje&q=do+gestor">Abrir o aviso</Link>
      <Link to="/tarefas">Tarefas no menu</Link>
      <Toaster />
    </MemoryRouter>
  );

/** A busca digitada vai para o endereço depois de uma pequena espera. */
const searchReachesUrl = () => act(() => new Promise<void>((r) => setTimeout(r, 400)));

beforeEach(() => {
  h.confirmAction.mockReset().mockResolvedValue(true);
  h.deleteTasks.mockReset().mockImplementation(async (ids: string[]) => ids.length);
  h.openNewTask.mockReset();
  h.setTasksCompleted.mockReset().mockResolvedValue(undefined);
  h.fetchTasks.mockReset().mockResolvedValue([task("1", "Minha", "ana"), task("2", "Antiga", null), task("3", "Do gestor", "carla")]);
  setDirectory({ me: ana, people: [ana, carla], isAdmin: false, isManager: false, monitoredIds: [], lockedIds: ["ana"] });
});

describe("excluir várias de uma vez", () => {
  const select = (title: string) => fireEvent.click(within(screen.getByRole("table")).getByLabelText(`Selecionar "${title}"`));

  it("as que o gestor criou ficam, e a pessoa sabe antes de confirmar", async () => {
    open();
    await screen.findByRole("table");
    ["Minha", "Antiga", "Do gestor"].forEach(select);
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(h.deleteTasks).toHaveBeenCalledWith(["1", "2"]));
    expect(h.confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Excluir 2 atividades?",
        description: "1 das selecionadas fica: foi criada pelo gestor, e só ele exclui. Não dá para desfazer.",
      })
    );
    expect(await screen.findByText("2 atividades excluídas")).toBeInTheDocument();
  });

  it("só com as do gestor, explica em vez de tentar", async () => {
    open();
    await screen.findByRole("table");
    select("Do gestor");
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText("Só o gestor exclui as atividades que ele criou.")).toBeInTheDocument();
    expect(h.confirmAction).not.toHaveBeenCalled();
    expect(h.deleteTasks).not.toHaveBeenCalled();
  });
});

describe("ordem da lista", () => {
  const hoje = todayIso();
  const amanha = addDaysIso(hoje, 1);
  const at = (id: string, data: string, hora: string, completed = false) => ({ ...task(id, id, null), data, hora, completed });
  const table = () => within(screen.getByRole("table"));
  const titles = () => table().getAllByLabelText(/^Selecionar "/).map((e) => /"(.+)"/.exec(e.getAttribute("aria-label") ?? "")?.[1]);
  const sortBy = (name: string) => fireEvent.click(table().getByRole("button", { name }));
  const settled = () => act(() => new Promise<void>((r) => setTimeout(r, SETTLE_MS + 50)));

  beforeEach(() => {
    h.fetchTasks.mockResolvedValue([
      at("C feita", hoje, "07:00", true),
      at("A", hoje, "09:00"),
      at("D", hoje, "08:00"),
      at("B", amanha, "10:00"),
      at("E feita", amanha, "09:00", true),
    ]);
  });

  it("abre com as concluídas no fim", async () => {
    open();
    await screen.findByRole("table");
    expect(titles()).toEqual(["D", "A", "B", "C feita", "E feita"]);
  });

  it("por data, as concluídas ficam no fim de cada dia, nos dois sentidos", async () => {
    open();
    await screen.findByRole("table");
    sortBy("Data");
    expect(titles()).toEqual(["D", "A", "C feita", "B", "E feita"]);
    sortBy("Data");
    expect(titles()).toEqual(["B", "E feita", "A", "D", "C feita"]);
  });

  it("a ordem que a pessoa escolheu continua valendo", async () => {
    open();
    await screen.findByRole("table");
    sortBy("Atividade");
    expect(titles()).toEqual(["A", "B", "C feita", "D", "E feita"]);
    sortBy("Situação");
    sortBy("Situação");
    expect(titles()).toEqual(["E feita", "C feita", "B", "A", "D"]);
  });

  it("só com as pendentes, a concluída continua à vista até a pessoa parar", async () => {
    open("/tarefas?status=pendentes");
    await screen.findByRole("table");
    expect(titles()).toEqual(["D", "A", "B"]);
    fireEvent.click(table().getByRole("checkbox", { name: 'Concluir "D"' }));
    expect(titles()).toEqual(["D", "A", "B"]);
    expect(table().getByRole("checkbox", { name: 'Reabrir "D"' })).toBeInTheDocument();
    await settled();
    expect(titles()).toEqual(["A", "B"]);
  });
});

it("a lista diz quem criou, só na que veio de outra pessoa", async () => {
  open();
  const table = await screen.findByRole("table");
  expect(within(table).getAllByText(/^Criada por/).map((e) => e.textContent)).toEqual(["Criada por Carla"]);
});

it("um link com a lista já aberta troca a busca que estava digitada", async () => {
  const titles = () => within(screen.getByRole("table")).getAllByLabelText(/^Selecionar "/).map((e) => e.getAttribute("aria-label"));
  open();
  await screen.findByRole("table");
  const search = screen.getByRole("searchbox", { name: "Buscar atividade" });
  fireEvent.change(search, { target: { value: "Minha" } });
  await waitFor(() => expect(titles()).toEqual(['Selecionar "Minha"']));
  await searchReachesUrl();
  fireEvent.click(screen.getByText("Abrir o aviso"));
  await waitFor(() => expect(search).toHaveValue("do gestor"));
  await waitFor(() => expect(titles()).toEqual(['Selecionar "Do gestor"']));
  fireEvent.click(screen.getByText("Tarefas no menu"));
  await waitFor(() => expect(search).toHaveValue(""));
  await waitFor(() => expect(titles()).toHaveLength(3));
});

it("a busca digitada fica como a pessoa escreveu", async () => {
  open();
  await screen.findByRole("table");
  const search = screen.getByRole("searchbox", { name: "Buscar atividade" });
  fireEvent.change(search, { target: { value: "do " } });
  await searchReachesUrl();
  // O espaço do fim continua: a pessoa pode estar no meio da frase.
  expect(search).toHaveValue("do ");
});

it("lista vazia de alguém da equipe: a atividade nova já vai para essa pessoa", async () => {
  h.fetchTasks.mockResolvedValue([]);
  setDirectory({ me: carla, people: [ana, carla], isAdmin: false, isManager: true, monitoredIds: ["ana"], lockedIds: [] });
  open("/tarefas?resp=ana");
  fireEvent.click(await screen.findByRole("button", { name: "Nova atividade" }));
  expect(h.openNewTask).toHaveBeenCalledWith(undefined, expect.objectContaining({ id: "ana", nome: "Ana" }));
});
