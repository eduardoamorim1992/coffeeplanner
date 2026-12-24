import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

const sb = vi.hoisted(() => ({ updates: [] as unknown[][], result: [{ id: "r1" }] as unknown[] }));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      getUser: async () => ({ data: { user: { id: "auth-1", email: "ana@exemplo.com" } } }),
    },
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in"]) q[m] = () => q;
      q.update = (patch: unknown) => {
        sb.updates.push([table, patch]);
        return q;
      };
      q.maybeSingle = async () => ({ data: { id: "eu" }, error: null });
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: sb.result, error: null }).then(ok);
      return q;
    },
  },
}));

import { NotificationBell } from "./NotificationBell";
import { addNotification, getNotifications, getPrefs, setNotificationUser } from "@/lib/notificationCenter";
import { openNotifications } from "@/lib/uiStore";
import { todayIso } from "@/lib/tasks";

function Where() {
  const l = useLocation();
  return <output data-testid="rota">{l.pathname + l.search}</output>;
}
const mount = () =>
  render(
    <MemoryRouter initialEntries={["/tarefas"]}>
      <NotificationBell />
      <Where />
    </MemoryRouter>
  );
const bell = () => screen.getByRole("button", { name: /^Notificações/ });
const panel = () => screen.getByRole("dialog", { name: "Notificações" });

const reminder = (id: string, title = "Reunião") =>
  addNotification({
    kind: "reminder",
    title,
    body: "Em 10 min, às 09:00",
    href: "/inicio",
    action: { type: "task", id, date: todayIso(), time: "09:00", title },
  });

beforeEach(() => {
  localStorage.clear();
  setNotificationUser(null);
  setNotificationUser("auth-1");
  sb.updates = [];
  sb.result = [{ id: "r1" }];
});

describe("sino", () => {
  it("mostra quantas chegaram e zera ao abrir, sem dar como lidas", () => {
    reminder("t1");
    reminder("t2", "Outra");
    mount();
    expect(bell()).toHaveAccessibleName("Notificações, 2 novas");
    fireEvent.click(bell());
    expect(bell()).toHaveAccessibleName("Notificações");
    expect(within(panel()).getByRole("button", { name: "Não lidas (2)" })).toBeInTheDocument();
  });

  it("clicar no aviso marca como lido, fecha e abre a tela", () => {
    reminder("t1");
    mount();
    fireEvent.click(bell());
    fireEvent.click(within(panel()).getByRole("button", { name: /Reunião$/ }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("rota")).toHaveTextContent("/inicio");
    expect(getNotifications()[0].read).toBe(true);
  });

  it("Esc fecha e devolve o foco ao sino", () => {
    mount();
    fireEvent.click(bell());
    expect(panel()).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell()).toHaveFocus();
  });

  it("clique fora fecha; outra parte do sistema consegue abrir", () => {
    mount();
    act(() => openNotifications());
    expect(panel()).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("resolver pelo aviso", () => {
  it("conclui a atividade", async () => {
    reminder("t1");
    mount();
    fireEvent.click(bell());
    fireEvent.click(within(panel()).getByRole("button", { name: "Concluir" }));
    await waitFor(() => expect(sb.updates).toEqual([["atividades", { completed: true }]]));
    expect(within(panel()).getByText("Concluída")).toBeInTheDocument();
    expect(within(panel()).queryByRole("button", { name: "Concluir" })).toBeNull();
  });

  it("adia só o aviso: não mexe na atividade", () => {
    reminder("t1");
    mount();
    fireEvent.click(bell());
    fireEvent.click(within(panel()).getByRole("button", { name: "Lembrar em 10 min" }));
    expect(within(panel()).getByText(/^Vou lembrar às \d\d:\d\d$/)).toBeInTheDocument();
    expect(within(panel()).getByRole("button", { name: "Concluir" })).toBeInTheDocument();
    expect(sb.updates).toEqual([]);
  });

  it("lembrete de outro dia não tem botões", () => {
    addNotification({
      kind: "reminder",
      title: "Antiga",
      action: { type: "task", id: "t9", date: "2020-01-01", time: "09:00", title: "Antiga" },
    });
    mount();
    fireEvent.click(bell());
    expect(within(panel()).queryByRole("button", { name: "Concluir" })).toBeNull();
  });

  it("aceita um pedido de compartilhamento", async () => {
    addNotification({ kind: "share", title: "Bia quer acompanhar sua agenda", action: { type: "share", id: "r1" } });
    mount();
    fireEvent.click(bell());
    fireEvent.click(within(panel()).getByRole("button", { name: "Aceitar" }));
    await waitFor(() => expect(within(panel()).getByText("Você aceitou")).toBeInTheDocument());
    expect(sb.updates).toEqual([["activity_share_requests", expect.objectContaining({ status: "approved" })]]);
  });

  it("pedido cancelado antes da resposta não vira 'aceito'", async () => {
    sb.result = [];
    addNotification({ kind: "share", title: "Bia quer acompanhar sua agenda", action: { type: "share", id: "r1" } });
    mount();
    fireEvent.click(bell());
    fireEvent.click(within(panel()).getByRole("button", { name: "Aceitar" }));
    await waitFor(() => expect(within(panel()).getByRole("button", { name: "Aceitar" })).toBeEnabled());
    expect(within(panel()).queryByText("Você aceitou")).toBeNull();
  });
});

describe("cuidar da lista", () => {
  it("filtra, marca tudo como lido, remove uma e limpa", () => {
    reminder("t1", "Primeira");
    reminder("t2", "Segunda");
    mount();
    fireEvent.click(bell());
    const p = within(panel());
    fireEvent.click(p.getByRole("button", { name: 'Remover o aviso "Primeira"' }));
    expect(p.queryByText("Primeira")).toBeNull();
    fireEvent.click(p.getByRole("button", { name: "Marcar como lidas" }));
    fireEvent.click(p.getByRole("button", { name: "Não lidas" }));
    expect(p.getByText("Você já viu tudo")).toBeInTheDocument();
    fireEvent.click(p.getByRole("button", { name: "Todas" }));
    expect(p.getByText("Segunda")).toBeInTheDocument();
    fireEvent.click(p.getByRole("button", { name: "Limpar tudo" }));
    expect(p.getByText("Nenhum aviso por enquanto")).toBeInTheDocument();
  });

  it("silencia por 1 hora e reativa", () => {
    mount();
    fireEvent.click(bell());
    fireEvent.click(within(panel()).getByRole("button", { name: "por 1 hora" }));
    expect(getPrefs().mutedUntil).toBeGreaterThan(Date.now() + 59 * 60_000);
    expect(bell()).toHaveAccessibleName("Notificações, silenciadas");
    fireEvent.click(within(panel()).getByRole("button", { name: "Reativar" }));
    expect(getPrefs().mutedUntil).toBeNull();
  });
});
