import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  me: { id: "eu", nome: "Edu", role: "analista" },
  person: { nome: "Ana" } as { nome: string } | null,
  team: [] as { user_id: string }[],
  shared: [] as string[],
  fetchTasks: vi.fn(),
}));

const nothing = () => null;
vi.mock("@/components/AppSidebar", () => ({ default: () => null }));
vi.mock("@/components/AppHeader", () => ({ AppHeader: () => null }));
vi.mock("@/components/QuickInsightCapture", () => ({ QuickInsightCapture: () => null }));
vi.mock("@/components/OutlookSyncButton", () => ({ OutlookSyncButton: () => null }));
vi.mock("@/components/StreakCard", () => ({ StreakCard: () => null }));
vi.mock("@/components/DashboardChart", () => ({ DashboardChart: () => null }));
vi.mock("@/components/goals/GoalsPanel", () => ({ GoalsPanel: () => null }));
vi.mock("@/lib/activityShares", () => ({ fetchApprovedShareTargetIds: async () => h.shared }));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { onAuthStateChange: vi.fn() },
    from: (table: string) => {
      const q = {
        select: () => q,
        eq: () => q,
        limit: async () => ({ data: h.team, error: null }),
        maybeSingle: async () => ({ data: table === "users" ? h.person : null, error: null }),
      };
      return q;
    },
  },
}));
vi.mock("@/lib/tasks", async (original) => ({
  ...(await original<typeof import("@/lib/tasks")>()),
  getMyProfile: async () => h.me,
  fetchTasks: h.fetchTasks,
}));

import DivisionPage from "./DivisionPage";
import { todayIso } from "@/lib/tasks";

const open = (userId: string) =>
  render(
    <MemoryRouter initialEntries={[`/user/${userId}`]}>
      <Routes>
        <Route path="/user/:userId" element={<DivisionPage />} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  h.me.role = "analista";
  h.person = { nome: "Ana" };
  h.team = [];
  h.shared = [];
  h.fetchTasks.mockReset().mockImplementation(async ({ userIds }: { userIds: string[] }) => [
    { id: "1", user_id: userIds[0], titulo: "Fechar o relatório", data: todayIso(), hora: null, prioridade: "alta", completed: false },
  ]);
});

describe("de quem é a agenda aberta", () => {
  it("na própria, dá para criar e copiar o mês", async () => {
    open("eu");
    expect((await screen.findByText("Fechar o relatório")).closest("button")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Minha agenda" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Copiar .+ para .+/ })).toBeInTheDocument();
  });

  it("na de alguém da equipe, o gestor edita mas não cria", async () => {
    h.me.role = "gerente";
    h.team = [{ user_id: "ana" }];
    open("ana");
    expect((await screen.findByText("Fechar o relatório")).closest("button")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Ana" })).toBeInTheDocument();
    expect(screen.getByTitle("Editar atividade")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Copiar/ })).toBeNull();
    expect(h.fetchTasks).toHaveBeenCalledWith(expect.objectContaining({ userIds: ["ana"] }));
  });

  it("na compartilhada, só dá para ver", async () => {
    h.shared = ["ana"];
    open("ana");
    expect((await screen.findByText("Fechar o relatório")).closest("button")).toBeNull();
    expect(screen.queryByTitle("Editar atividade")).toBeNull();
    expect(screen.getByText(/Só para ver/)).toBeInTheDocument();
  });

  it("sem conexão, mostra o erro em vez de um mês vazio, e deixa tentar de novo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.fetchTasks.mockRejectedValueOnce(new Error("Failed to fetch"));
    open("eu");
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar a agenda.");
    expect(screen.queryByText(/Dia livre/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Adicionar" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Fechar o relatório")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sem permissão, avisa em vez de mostrar a agenda de outra pessoa", async () => {
    open("ana");
    expect(await screen.findByText("Você não tem acesso a esta agenda")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pedir para ver" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Visualização" })).toBeNull();
    expect(h.fetchTasks).not.toHaveBeenCalled();
  });
});

describe("falha ao carregar", () => {
  it("avisa e deixa tentar de novo", async () => {
    vi.spyOn(console, "error").mockImplementation(nothing);
    h.fetchTasks.mockRejectedValueOnce(new Error("sem conexão"));
    open("eu");
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar a agenda.");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Fechar o relatório")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });
});
