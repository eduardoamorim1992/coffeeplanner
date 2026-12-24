import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  rows: [] as { id: string; requester_id: string; target_id: string; status: string }[],
  insertError: null as { code: string } | null,
  updates: [] as { status: string }[],
}));

vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("@/lib/tasks", () => ({ getMyProfile: async () => ({ id: "eu", nome: "Edu" }), setTasksCompleted: vi.fn() }));
vi.mock("@/lib/supabase", () => {
  const people = [
    { id: "ana", nome: "Ana", email: "ana@exemplo.com" },
    { id: "bia", nome: "Bia", email: "bia@exemplo.com" },
  ];
  const from = (table: string) => {
    let filter: [string, string] = ["", ""];
    let patch: { status: string } | null = null;
    const q = {
      select: () => (patch ? Promise.resolve({ data: [{ id: "x" }], error: null }) : q),
      eq: (c: string, v: string) => {
        if (!filter[0]) filter = [c, v];
        return q;
      },
      in: async () => ({ data: people, error: null }),
      order: async () => ({
        data: h.rows.filter((r) => (r as Record<string, string>)[filter[0]] === filter[1]),
        error: null,
      }),
      maybeSingle: async () => ({ data: table === "users" ? people.find((p) => p.email === filter[1]) ?? null : null, error: null }),
      insert: async () => ({ error: h.insertError }),
      update: (p: { status: string }) => {
        patch = p;
        h.updates.push(p);
        return q;
      },
    };
    return q;
  };
  return { supabase: { from, auth: { onAuthStateChange: vi.fn() } } };
});

import CompartilhamentoAtividades from "./CompartilhamentoAtividades";
import { settleConfirm } from "@/lib/uiStore";

const open = () =>
  render(
    <MemoryRouter>
      <CompartilhamentoAtividades />
    </MemoryRouter>
  );
const send = (email: string) => {
  fireEvent.change(screen.getByLabelText("E-mail do colega"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
};

beforeEach(() => {
  h.rows = [];
  h.insertError = null;
  h.updates = [];
});

describe("Compartilhamentos", () => {
  it("quem liberou a agenda pode parar de compartilhar", async () => {
    h.rows = [{ id: "1", requester_id: "ana", target_id: "eu", status: "approved" }];
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Parar de compartilhar" }));
    expect(h.updates).toEqual([]);
    settleConfirm(true);
    await waitFor(() => expect(h.updates).toEqual([expect.objectContaining({ status: "rejected" })]));
  });

  it("mostra o que falta responder e leva à agenda liberada", async () => {
    h.rows = [
      { id: "1", requester_id: "ana", target_id: "eu", status: "pending" },
      { id: "2", requester_id: "eu", target_id: "bia", status: "approved" },
    ];
    open();
    const waiting = (await screen.findByText("Esperando sua resposta (1)")).closest("section") as HTMLElement;
    fireEvent.click(within(waiting).getByRole("button", { name: "Liberar" }));
    await waitFor(() => expect(h.updates).toEqual([expect.objectContaining({ status: "approved" })]));
    expect(screen.getByRole("link", { name: "Ver agenda" })).toHaveAttribute("href", "/user/bia");
  });

  it("explica por que o pedido não foi enviado", async () => {
    open();
    send("ana");
    expect(await screen.findByRole("alert")).toHaveTextContent("Digite um e-mail válido.");
    send("ninguem@exemplo.com");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/Ninguém da sua empresa/));
    h.insertError = { code: "23505" };
    send("ana@exemplo.com");
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/já fez um pedido/));
  });
});
