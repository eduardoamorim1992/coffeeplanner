import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ createRoutine: vi.fn() }));

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));
vi.mock("@/lib/routine", async (original) => ({
  ...(await original<typeof import("@/lib/routine")>()),
  createRoutine: h.createRoutine,
}));

import { RoutineStarter } from "./RoutineStarter";
import { todayIso } from "@/lib/tasks";

const open = (canInvite = false) =>
  render(
    <MemoryRouter>
      <RoutineStarter canInvite={canInvite} />
    </MemoryRouter>
  );
const field = () => screen.getByLabelText(/O que você faz no dia a dia/);

beforeEach(() => {
  h.createRoutine.mockReset().mockResolvedValue([{ id: "1" }]);
});

describe("Monte sua rotina", () => {
  it("lê uma atividade por linha e cria nos dias úteis", async () => {
    open();
    fireEvent.change(field(), { target: { value: "08:00 Abrir o caixa\n\nConferir o estoque" } });
    expect(screen.getByText(/^2 atividades em \d+ dias\.$/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Criar minha rotina" }));
    await waitFor(() => expect(h.createRoutine).toHaveBeenCalledTimes(1));
    const [items, everyWorkday, today] = h.createRoutine.mock.calls[0];
    expect(items).toEqual([
      expect.objectContaining({ title: "Abrir o caixa", time: "08:00" }),
      expect.objectContaining({ title: "Conferir o estoque", time: null }),
    ]);
    expect(everyWorkday).toBe(true);
    expect(today).toBe(todayIso());
  });

  it("sem nada escrito, pede a primeira atividade", () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Criar minha rotina" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escreva pelo menos uma atividade.");
    expect(h.createRoutine).not.toHaveBeenCalled();
  });

  it("se o banco recusa, o texto continua no campo", async () => {
    h.createRoutine.mockRejectedValue(new Error("Não foi possível salvar as atividades."));
    open();
    fireEvent.change(field(), { target: { value: "Abrir o caixa" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar minha rotina" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar as atividades.");
    expect(field()).toHaveValue("Abrir o caixa");
  });

  it("só quem pode cadastrar vê o convite para a equipe", () => {
    const { unmount } = open(false);
    expect(screen.queryByRole("link", { name: "Cadastrar colaborador" })).toBeNull();
    unmount();
    open(true);
    expect(screen.getByRole("link", { name: "Cadastrar colaborador" })).toHaveAttribute("href", "/equipe?novo=1");
  });
});
