import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));

import { FirstStepsCard } from "./FirstStepsCard";
import { setDirectory } from "@/lib/teamDirectory";

const p = (id: string, nome = id) => ({ id, nome, role: "assistente" });
const dir = (ids: string[], monitoredIds: string[] = [], isAdmin = true) =>
  setDirectory({ me: p("eu", "Marina"), people: [p("eu", "Marina"), ...ids.map((i) => p(i))], isAdmin, isManager: false, monitoredIds, lockedIds: [] });
const open = (hasRoutine = true) =>
  render(
    <MemoryRouter>
      <FirstStepsCard hasRoutine={hasRoutine} today="2026-12-31" />
    </MemoryRouter>
  );

beforeEach(() => {
  db.reset();
  localStorage.clear();
  db.tables = { atividades: [], okrs: [], user_managers: [] };
});

it("sozinho na empresa, o próximo passo é trazer a equipe", async () => {
  dir([]);
  open();
  expect(await screen.findByText("1 de 4 prontos")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Convidar por link" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Passar atividade" })).toBeNull();
});

it("a equipe entrou pelo link: acompanha todos de uma vez", async () => {
  dir(["ana", "bia"]);
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Acompanhar as 2 pessoas" }));
  await waitFor(() => expect(db.tables.user_managers).toMatchObject([{ manager_id: "eu", user_id: "ana" }, { manager_id: "eu", user_id: "bia" }]));
});

it("com tudo feito, o cartão some", async () => {
  dir(["ana"], ["ana"]);
  db.tables.atividades = [{ id: "1", user_id: "ana", criado_por: "eu" }];
  const { rerender } = open();
  expect(await screen.findByText("3 de 4 prontos")).toBeInTheDocument();
  db.tables.okrs = [{ id: "m", user_id: "ana", created_by: "eu" }];
  rerender(<div />);
  open();
  await new Promise((r) => setTimeout(r, 30));
  expect(screen.queryByText("Primeiros passos")).toBeNull();
});

it("quem não é o administrador não vê", async () => {
  dir(["ana"], [], false);
  open();
  await new Promise((r) => setTimeout(r, 30));
  expect(screen.queryByText("Primeiros passos")).toBeNull();
});
