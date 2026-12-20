import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn(), signOut: vi.fn() }, rpc: vi.fn() },
}));
vi.mock("@/components/LoginMouseBackground", () => ({ LoginMouseBackground: () => null }));

const createOrganization = vi.fn();
const acceptInvite = vi.fn();
vi.mock("@/lib/organization", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/organization")>();
  return {
    ...real,
    createOrganization: (nome: string) => createOrganization(nome),
    acceptInvite: (token: string) => acceptInvite(token),
  };
});

import SemEmpresa from "./SemEmpresa";

function renderPage(kind: "sem-empresa" | "suspensa") {
  return render(
    <MemoryRouter>
      <SemEmpresa kind={kind} />
    </MemoryRouter>
  );
}

describe("SemEmpresa", () => {
  beforeEach(() => {
    createOrganization.mockReset();
    acceptInvite.mockReset();
  });

  it("empresa suspensa: explica e oferece contato", () => {
    renderPage("suspensa");
    expect(screen.getByRole("heading", { name: /acesso da sua empresa está suspenso/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /falar com a equipe/i })).toHaveAttribute("href", "/contato");
    expect(screen.getByRole("button", { name: /sair da conta/i })).toBeInTheDocument();
  });

  it("criar empresa exige o nome", async () => {
    renderPage("sem-empresa");
    fireEvent.click(screen.getByRole("button", { name: /criar empresa e começar/i }));
    expect(await screen.findByText("Informe o nome da empresa.")).toBeInTheDocument();
    expect(createOrganization).not.toHaveBeenCalled();
  });

  it("convite: recusa texto que não é link de convite", async () => {
    renderPage("sem-empresa");
    fireEvent.click(screen.getByRole("tab", { name: /tenho um convite/i }));
    fireEvent.change(screen.getByLabelText("Link do convite"), { target: { value: "oi" } });
    fireEvent.click(screen.getByRole("button", { name: /entrar na empresa/i }));
    expect(await screen.findByText(/cole o link de convite completo/i)).toBeInTheDocument();
    expect(acceptInvite).not.toHaveBeenCalled();
  });

  it("mostra o erro do banco quando o convite não vale", async () => {
    acceptInvite.mockRejectedValue(new Error("Convite inválido ou expirado. Peça um novo link ao administrador da empresa."));
    renderPage("sem-empresa");
    fireEvent.click(screen.getByRole("tab", { name: /tenho um convite/i }));
    fireEvent.change(screen.getByLabelText("Link do convite"), {
      target: { value: "https://coffeplanner.online/cadastro?convite=3f2a9c1e0b7d4e6f8a1b2c3d4e5f6a7b" },
    });
    fireEvent.click(screen.getByRole("button", { name: /entrar na empresa/i }));
    expect(await screen.findByText(/convite inválido ou expirado/i)).toBeInTheDocument();
    expect(acceptInvite).toHaveBeenCalledWith("3f2a9c1e0b7d4e6f8a1b2c3d4e5f6a7b");
  });
});
