import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  fetchTasks: vi.fn(),
  directory: {
    me: { id: "eu", nome: "Rafael", role: "gerente" },
    people: [
      { id: "eu", nome: "Rafael", role: "gerente" },
      { id: "ana", nome: "Ana", role: "analista" },
      { id: "bruno", nome: "Bruno", role: "assistente" },
    ],
    isAdmin: false,
    isManager: true,
    monitoredIds: ["ana", "bruno"] as string[],
  },
}));

vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/team/NovoColaboradorModal", () => ({ NovoColaboradorModal: () => null }));
// O cartão de metas busca e avisa por conta própria.
vi.mock("@/components/goals/TeamGoalsCard", () => ({ TeamGoalsCard: () => null }));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/lib/organization", async (original) => ({
  ...(await original<typeof import("@/lib/organization")>()),
  useOrgContext: () => ({ status: "ready", context: null }),
}));
vi.mock("@/lib/teamDirectory", async (original) => ({
  ...(await original<typeof import("@/lib/teamDirectory")>()),
  useDirectory: () => h.directory,
}));
vi.mock("@/lib/tasks", async (original) => ({
  ...(await original<typeof import("@/lib/tasks")>()),
  fetchTasks: h.fetchTasks,
}));

import Equipe from "./Equipe";
import { todayIso } from "@/lib/tasks";

const open = () =>
  render(
    <MemoryRouter>
      <Equipe />
    </MemoryRouter>
  );

beforeEach(() => {
  h.fetchTasks.mockReset().mockImplementation(async () => [
    { id: "1", user_id: "ana", titulo: "Fechar o caixa", data: todayIso(), hora: null, prioridade: "alta", completed: true },
  ]);
});

describe("Equipe", () => {
  it("chama no WhatsApp só quem está sem atividades", async () => {
    open();
    // Cada pessoa aparece na lista do celular e na tabela do computador.
    const links = await screen.findAllByRole("link", { name: /Chamar .*WhatsApp|WhatsApp/ });
    expect(links.length).toBeGreaterThan(0);
    for (const a of links) expect(decodeURIComponent(a.getAttribute("href") ?? "")).toContain("Bruno");
  });

  it("sem conexão, não diz que a equipe está sem atividades", async () => {
    h.fetchTasks.mockRejectedValueOnce(new Error("Failed to fetch"));
    open();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Não foi possível carregar os indicadores da equipe.");
    expect(alert.nextElementSibling).toHaveClass("hidden");
    expect(alert.previousElementSibling).toHaveClass("hidden");
    expect(screen.getByRole("button", { name: "Exportar" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.getByRole("button", { name: "Exportar" })).toBeEnabled();
  });

  it("se a troca de período falha, os números do período anterior saem da tela", async () => {
    open();
    await waitFor(() => expect(screen.getByRole("button", { name: "Exportar" })).toBeEnabled());
    h.fetchTasks.mockRejectedValueOnce(new Error("Failed to fetch"));
    fireEvent.click(screen.getByRole("tab", { name: "7 dias" }));
    const alert = await screen.findByRole("alert");
    expect(alert.nextElementSibling).toHaveClass("hidden");
  });
});
