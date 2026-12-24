import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ fetchTasks: vi.fn(), lastActiveDay: vi.fn() }));

vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/StreakCard", () => ({ StreakCard: () => null }));
vi.mock("@/components/LinksCard", () => ({ LinksCard: () => null }));
vi.mock("@/components/notifications/EnableNotificationsCard", () => ({ EnableNotificationsCard: () => null }));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/lib/routine", async (original) => ({
  ...(await original<typeof import("@/lib/routine")>()),
  lastActiveDay: h.lastActiveDay,
}));
vi.mock("@/lib/tasks", async (original) => ({
  ...(await original<typeof import("@/lib/tasks")>()),
  getMyProfile: async () => ({ id: "eu", nome: "Marina Costa", role: "admin" }),
  fetchTasks: h.fetchTasks,
}));

import Inicio from "./Inicio";
import { emitTasksChanged } from "@/lib/taskEvents";
import { todayIso } from "@/lib/tasks";

const task = { id: "1", user_id: "eu", titulo: "Abrir o caixa", data: todayIso(), hora: "08:00", prioridade: "alta", completed: false };
const open = () =>
  render(
    <MemoryRouter>
      <Inicio />
    </MemoryRouter>
  );

beforeEach(() => {
  h.lastActiveDay.mockReset().mockResolvedValue([]);
  h.fetchTasks.mockReset().mockImplementation(async ({ onlyPending }: { onlyPending?: boolean }) => (onlyPending ? [] : [task]));
});

describe("Início", () => {
  it("mostra as atividades de hoje", async () => {
    open();
    expect(await screen.findByText("Abrir o caixa")).toBeInTheDocument();
    expect(screen.getByText("1 pendente")).toBeInTheDocument();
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
