/** As duas telas que trocam a senha: Configurações → Segurança e o link do e-mail. */
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const auth = vi.hoisted(() => ({ metadata: {} as Record<string, unknown>, signOut: vi.fn() }));
vi.mock("@/lib/supabase", () => {
  const user = () => ({ id: "auth-1", email: "ana@exemplo.com", user_metadata: auth.metadata });
  return {
    supabase: {
      auth: {
        getSession: async () => ({ data: { session: { user: user() } } }),
        getUser: async () => ({ data: { user: user() } }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
        signOut: auth.signOut,
      },
    },
  };
});
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@/components/LoginMouseBackground", () => ({ LoginMouseBackground: () => null }));
const toast = vi.hoisted(() => ({ success: vi.fn(), warning: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const changePassword = vi.hoisted(() => vi.fn());
vi.mock("@/lib/changePassword", () => ({ changePassword }));

import Configuracoes from "./Configuracoes";
import DefinirSenha from "./DefinirSenha";

function Destino() {
  const { pathname, state } = useLocation();
  return <p role="status">{`${pathname}: ${(state as { message?: string } | null)?.message ?? ""}`}</p>;
}

async function trocar(tela: string, botao: string) {
  render(
    <MemoryRouter initialEntries={[tela]}>
      <Routes>
        <Route path="/configuracoes" element={<Configuracoes />} />
        <Route path="/definir-senha" element={<DefinirSenha />} />
        <Route path="*" element={<Destino />} />
      </Routes>
    </MemoryRouter>
  );
  const enviar = await screen.findByRole("button", { name: botao });
  fireEvent.change(screen.getByLabelText("Nova senha"), { target: { value: "NovaSenha1" } });
  fireEvent.change(screen.getByLabelText("Repita a nova senha"), { target: { value: "NovaSenha1" } });
  fireEvent.click(enviar);
  await waitFor(() => expect(changePassword).toHaveBeenCalledWith("NovaSenha1"));
}

beforeEach(() => {
  vi.clearAllMocks();
  auth.metadata = {};
  changePassword.mockResolvedValue({ error: null, others: 0 });
});

describe("Configurações → Segurança", () => {
  const pagina = () => trocar("/configuracoes?aba=seguranca", "Alterar senha");

  it("sem outros aparelhos nos avisos, só confirma", async () => {
    await pagina();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Senha alterada"));
  });

  it("conta que os outros aparelhos pararam de receber, e como voltam", async () => {
    changePassword.mockResolvedValue({ error: null, others: 1 });
    await pagina();
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Senha alterada", {
        description: "Os outros aparelhos pararam de receber avisos. Para voltar, entre neles com a senha nova.",
        duration: expect.any(Number),
      })
    );
  });

  it("se não deu para tirar os outros, diz onde conferir", async () => {
    changePassword.mockResolvedValue({ error: null, others: null });
    await pagina();
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith("Senha alterada", {
        description: expect.stringMatching(/aba Notificações/),
        duration: expect.any(Number),
      })
    );
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("senha recusada: mostra o motivo e não diz que mudou", async () => {
    changePassword.mockResolvedValue({ error: { code: "same_password" }, others: null });
    await pagina();
    expect(await screen.findByRole("alert")).toHaveTextContent("A nova senha precisa ser diferente da atual.");
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.warning).not.toHaveBeenCalled();
  });
});

describe("link do e-mail", () => {
  it("sai de todos os aparelhos e pede a senha nova", async () => {
    await trocar("/definir-senha", "Salvar nova senha");
    expect(await screen.findByText("/login: Senha alterada. Entre com a nova senha.")).toBeInTheDocument();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "global" });
  });

  it("se não deu para tirar os outros aparelhos dos avisos, a tela de entrada diz", async () => {
    changePassword.mockResolvedValue({ error: null, others: null });
    await trocar("/definir-senha", "Salvar nova senha");
    expect(await screen.findByText(/^\/login: Senha alterada\..*confira em Configurações → Notificações\.$/)).toBeInTheDocument();
  });

  it("primeiro acesso, com a senha temporária: segue para o sistema com a conta aberta", async () => {
    auth.metadata = { senha_temporaria: true };
    await trocar("/definir-senha", "Salvar e entrar");
    expect(await screen.findByText("/app:")).toBeInTheDocument();
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});
