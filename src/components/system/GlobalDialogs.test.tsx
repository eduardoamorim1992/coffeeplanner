import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { closeTaskDialog, openEditTask, openNewTask, setHelpOpen, settleConfirm } from "@/lib/uiStore";
import { act } from "react";

const task = { id: "1", titulo: "Conferir o caixa", data: "2026-12-23", hora: "08:00", prioridade: "media" as const, completed: false };

beforeEach(() => {
  act(() => {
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

describe("guia de uso", () => {
  it("abre de qualquer tela e fecha com Esc", () => {
    render(<GlobalDialogs />);
    act(() => setHelpOpen(true));
    expect(screen.getByRole("dialog", { name: "Como usar o Coffe Planner" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
