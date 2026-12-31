import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Toaster } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  fetchNextSame: vi.fn(),
  updateTask: vi.fn(),
  updateTasks: vi.fn(),
  deleteTasks: vi.fn(),
  createTasks: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/lib/tasks", async (original) => ({ ...(await original<typeof import("@/lib/tasks")>()), ...db }));

import { GlobalDialogs } from "./GlobalDialogs";
import { setDirectory } from "@/lib/teamDirectory";
import { closeTaskDialog, openEditTask, openNewTask, setHelpOpen, settleConfirm } from "@/lib/uiStore";
import { act } from "react";

const task = { id: "1", titulo: "Conferir o caixa", data: "2026-12-23", hora: "08:00", prioridade: "media" as const, completed: false };

const person = (id: string, role = "analista") => ({ id, nome: id[0].toUpperCase() + id.slice(1), role, pending: false });
const as = (role: string, team: string[], lockedIds: string[] = []) =>
  setDirectory({
    me: person("carla", role),
    people: [person("carla", role), ...team.map((id) => person(id))],
    isAdmin: role === "admin",
    isManager: role === "gerente",
    monitoredIds: team,
    lockedIds,
  });

beforeEach(() => {
  act(() => {
    as("analista", []);
    settleConfirm(false);
    closeTaskDialog();
    setHelpOpen(false);
  });
  Object.values(db).forEach((fn) => fn.mockReset().mockResolvedValue(undefined));
  db.fetchNextSame.mockResolvedValue(["2", "3"]);
});

describe("janela de atividade", () => {
  it("muda também as próximas iguais quando a pessoa pede", async () => {
    render(<GlobalDialogs />);
    act(() => openEditTask(task));
    fireEvent.click(await screen.findByLabelText(/Aplicar também às próximas 2 iguais/));
    fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: "Fechar o caixa" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(db.updateTasks).toHaveBeenCalledWith(["2", "3"], { titulo: "Fechar o caixa", hora: "08:00", prioridade: "media" })
    );
    expect(db.updateTask).toHaveBeenCalledWith("1", expect.objectContaining({ titulo: "Fechar o caixa", data: "2026-12-23" }));
  });

  it("sem marcar, muda só a atividade aberta", async () => {
    render(<GlobalDialogs />);
    act(() => openEditTask(task));
    await screen.findByLabelText(/Aplicar também/);
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(db.updateTasks).toHaveBeenCalledWith([], expect.anything()));
  });

  it("diz quantas vai excluir antes de excluir", async () => {
    render(<GlobalDialogs />);
    act(() => openEditTask(task));
    fireEvent.click(await screen.findByLabelText(/Aplicar também/));
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    const ask = await screen.findByRole("alertdialog", { name: "Excluir 3 atividades?" });
    expect(db.deleteTasks).not.toHaveBeenCalled();
    fireEvent.click([...ask.querySelectorAll("button")].find((b) => b.textContent === "Excluir")!);
    await waitFor(() => expect(db.deleteTasks).toHaveBeenCalledWith(["1", "2", "3"]));
  });

  it("não joga fora o que foi digitado com um Esc", async () => {
    render(<GlobalDialogs />);
    act(() => openNewTask("2026-12-23"));
    fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: "Ligar para o banco" } });
    fireEvent.keyDown(document, { key: "Escape" });
    const ask = await screen.findByRole("alertdialog", { name: "Descartar o que você escreveu?" });
    fireEvent.click([...ask.querySelectorAll("button")].find((b) => b.textContent === "Cancelar")!);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByLabelText("Atividade")).toHaveValue("Ligar para o banco");
  });
});

describe("para quem", () => {
  const chip = (name: string) => screen.getByRole("button", { name });
  const pressed = () => screen.queryAllByRole("button", { pressed: true }).map((b) => b.textContent);
  const type = (text: string) => fireEvent.change(screen.getByLabelText("Atividade"), { target: { value: text } });

  it("só aparece para quem tem equipe: o colaborador e o admin que não acompanha ninguém criam para si", () => {
    render(<GlobalDialogs />);
    act(() => openNewTask());
    expect(screen.queryByRole("toolbar", { name: "Para quem" })).toBeNull();
    act(() => as("admin", []));
    expect(screen.queryByRole("toolbar", { name: "Para quem" })).toBeNull();
    act(() => as("admin", ["ana"]));
    expect(screen.getByRole("toolbar", { name: "Para quem" })).toBeInTheDocument();
    act(() => as("gerente", ["ana"]));
    expect(screen.getByRole("toolbar", { name: "Para quem" })).toBeInTheDocument();
    expect(pressed()).toEqual(["Eu"]);
  });

  it("a primeira pessoa toma o lugar do \"Eu\", que dá para marcar de volta; nunca fica vazio", () => {
    as("gerente", ["ana", "beto", "caio"]);
    render(<GlobalDialogs />);
    act(() => openNewTask());
    fireEvent.click(chip("Ana"));
    expect(pressed()).toEqual(["Ana"]);
    fireEvent.click(chip("Eu"));
    fireEvent.click(chip("Beto"));
    expect(pressed()).toEqual(["Eu", "Ana", "Beto"]);
    fireEvent.click(chip("Eu"));
    fireEvent.click(chip("Ana"));
    fireEvent.click(chip("Beto"));
    expect(pressed()).toEqual(["Eu"]);
    fireEvent.click(chip("Eu"));
    expect(pressed()).toEqual(["Eu"]);
    fireEvent.click(chip("Toda a equipe"));
    expect(pressed()).toEqual(["Toda a equipe", "Ana", "Beto", "Caio"]);
  });

  it("cria para quem foi escolhido, diz para onde foi e deixa desfazer", async () => {
    as("gerente", ["ana", "beto"]);
    db.createTasks.mockResolvedValue([{ id: "a1" }, { id: "b1" }]);
    render(<><GlobalDialogs /><Toaster /></>);
    act(() => openNewTask("2026-12-23"));
    type("Contar o estoque");
    fireEvent.click(chip("Toda a equipe"));
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(/na agenda de Ana e Beto\. Quem recebe vê um aviso/);
    fireEvent.click(chip("Criar 2 atividades"));
    await waitFor(() =>
      expect(db.createTasks).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Contar o estoque", date: "2026-12-23", who: { self: false, ids: ["ana", "beto"] } })
      )
    );
    expect(await screen.findByText("2 atividades criadas na agenda de Ana e Beto")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(db.deleteTasks).toHaveBeenCalledWith(["a1", "b1"]));
  });

  it("aberta da agenda de alguém, já vem com a pessoa, mesmo antes de a equipe carregar", () => {
    render(<GlobalDialogs />);
    act(() => openNewTask("2026-12-23", { id: "ana", nome: "Ana" }));
    expect(pressed()).toEqual(["Ana"]);
    act(() => as("gerente", ["ana", "beto"]));
    expect(pressed()).toEqual(["Ana"]);
    act(() => openNewTask());
    expect(pressed()).toEqual(["Eu"]);
  });

  it("equipe grande tem busca, e o Enter dela marca a pessoa em vez de salvar", () => {
    as("gerente", ["ana", "beto", "caio", "dora", "enzo", "fabi", "gil", "helo", "íris"]);
    render(<GlobalDialogs />);
    act(() => openNewTask());
    type("Contar o estoque");
    const search = screen.getByRole("searchbox", { name: "Buscar pessoa da equipe" });
    fireEvent.change(search, { target: { value: "iri" } });
    expect(screen.queryByRole("button", { name: "Ana" })).toBeNull();
    fireEvent.keyDown(search, { key: "Enter" });
    expect(pressed()).toEqual(["Íris"]);
    expect(search).toHaveValue("");
    expect(db.createTasks).not.toHaveBeenCalled();
  });

  it("as setas andam entre as pessoas, com uma parada só do Tab", () => {
    as("gerente", ["ana", "beto"]);
    render(<GlobalDialogs />);
    act(() => openNewTask());
    const bar = screen.getByRole("toolbar", { name: "Para quem" });
    expect(bar.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    chip("Eu").focus();
    fireEvent.keyDown(chip("Eu"), { key: "ArrowRight" });
    expect(chip("Toda a equipe")).toHaveFocus();
    fireEvent.keyDown(chip("Toda a equipe"), { key: "ArrowLeft" });
    fireEvent.keyDown(chip("Eu"), { key: "ArrowLeft" });
    expect(chip("Beto")).toHaveFocus();
  });
});

describe("atividade que o gestor criou", () => {
  const given = { ...task, user_id: "ana", criado_por: "carla" };

  it("quem recebeu conclui e edita, vê quem criou e não tem o botão de excluir", async () => {
    setDirectory({ me: person("ana"), people: [person("ana"), person("carla")], isAdmin: false, isManager: false, monitoredIds: [], lockedIds: ["ana"] });
    render(<GlobalDialogs />);
    act(() => openEditTask(given));
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Criada por Carla. Só o gestor exclui as atividades que ele criou.");
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
    expect(await screen.findByText("Vale para nome, horário e prioridade.")).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Marcar como concluída"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(db.updateTask).toHaveBeenCalledWith("1", expect.objectContaining({ completed: true })));
  });

  it("o gestor que criou exclui", async () => {
    as("gerente", ["ana"]);
    render(<GlobalDialogs />);
    act(() => openEditTask(given));
    expect(await screen.findByText("Vale para nome, horário e prioridade, e para excluir.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Criada por você.");
    expect(screen.getByRole("button", { name: "Excluir" })).toBeInTheDocument();
  });
});

describe("guia de uso", () => {
  it("abre de qualquer tela e fecha com Esc", () => {
    render(<GlobalDialogs />);
    act(() => setHelpOpen(true));
    expect(screen.getByRole("dialog", { name: "Como usar o Coffe Planner" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
