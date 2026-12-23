import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const signUp = vi.fn();
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { onAuthStateChange: vi.fn(), signOut: vi.fn(), signUp: (args: unknown) => signUp(args) },
    rpc: vi.fn(),
  },
}));
vi.mock("@/components/LoginMouseBackground", () => ({ LoginMouseBackground: () => null }));

const getInviteInfo = vi.fn();
vi.mock("@/lib/organization", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/organization")>();
  return {
    ...real,
    getInviteInfo: (token: string) => getInviteInfo(token),
    refreshOrgContext: vi.fn(),
  };
});

import Cadastro from "./Cadastro";
import { LEGAL } from "@/lib/legal";

function renderPage(path = "/cadastro") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/cadastro" element={<Cadastro />} />
        <Route path="/cadastro/obrigado" element={<p>Confira seu e-mail</p>} />
      </Routes>
    </MemoryRouter>
  );
}

function preencher(nome: string, aceitarTermos = true) {
  fireEvent.change(screen.getByLabelText("Seu nome"), { target: { value: nome } });
  fireEvent.change(screen.getByLabelText("E-mail de trabalho"), { target: { value: "ana@exemplo.com" } });
  fireEvent.change(screen.getByLabelText(/^senha/i), { target: { value: "senha-forte-1" } });
  if (aceitarTermos) fireEvent.click(screen.getByLabelText(/li e aceito/i));
}

describe("Cadastro", () => {
  beforeEach(() => {
    signUp.mockReset();
    getInviteInfo.mockReset();
    signUp.mockResolvedValue({ data: { user: { id: "u1", identities: [{ id: "i1" }] }, session: null }, error: null });
  });

  it("não pede o nome da empresa", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Crie sua conta" })).toBeInTheDocument();
    expect(screen.queryByLabelText(/nome da empresa/i)).not.toBeInTheDocument();
  });

  it("cria a empresa com um nome provisório tirado do nome da pessoa", async () => {
    renderPage();
    preencher("ana paula souza");
    fireEvent.click(screen.getByRole("button", { name: /criar conta grátis/i }));

    expect(await screen.findByText("Confira seu e-mail")).toBeInTheDocument();
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(signUp.mock.calls[0][0]).toMatchObject({
      email: "ana@exemplo.com",
      options: { data: { nome: "ana paula souza", empresa: "Empresa de Ana" } },
    });
    // O link de confirmação abre direto o sistema.
    expect(signUp.mock.calls[0][0].options.emailRedirectTo).toBe(`${window.location.origin}/app`);
  });

  it("pelo convite, entra na empresa de quem convidou sem criar outra", async () => {
    getInviteInfo.mockResolvedValue({ organizacao: "Transportes Andrade", role: "assistente", valido: true });
    renderPage("/cadastro?convite=abc123");
    expect(await screen.findByRole("heading", { name: "Entrar na Transportes Andrade" })).toBeInTheDocument();

    preencher("Ana Souza");
    fireEvent.click(screen.getByRole("button", { name: /criar meu acesso/i }));

    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    const data = signUp.mock.calls[0][0].options.data;
    expect(data).toMatchObject({ nome: "Ana Souza", convite: "abc123", termos_versao: LEGAL.versao });
    expect(data).not.toHaveProperty("empresa");
  });

  it("sem aceitar os termos, avisa e não cria a conta", async () => {
    renderPage();
    preencher("Ana Souza", false);
    fireEvent.click(screen.getByRole("button", { name: /criar conta grátis/i }));
    expect(await screen.findByText(/aceite os Termos de uso e a Política de privacidade/i)).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });

  it("guarda na conta a versão dos termos aceita e quando", async () => {
    renderPage();
    preencher("Ana Souza");
    fireEvent.click(screen.getByRole("button", { name: /criar conta grátis/i }));
    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    const data = signUp.mock.calls[0][0].options.data;
    expect(data.termos_versao).toBe(LEGAL.versao);
    expect(Number.isNaN(Date.parse(data.termos_aceitos_em))).toBe(false);
  });

  it("os termos abrem em outra aba, sem perder o que foi digitado", () => {
    renderPage();
    const aceite = screen.getByText(/li e aceito/i).closest("label") as HTMLElement;
    expect(within(aceite).getByRole("link", { name: "Termos de uso" })).toHaveAttribute("target", "_blank");
    expect(within(aceite).getByRole("link", { name: "Política de privacidade" })).toHaveAttribute("href", "/privacidade");
  });

  it("sem nome, avisa e não cria nada", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /criar conta grátis/i }));
    expect(await screen.findByText("Informe seu nome.")).toBeInTheDocument();
    expect(signUp).not.toHaveBeenCalled();
  });
});
