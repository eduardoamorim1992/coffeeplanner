import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() }, from: vi.fn() } }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const fetchLinks = vi.fn();
const addLink = vi.fn();
const updateLink = vi.fn();
const deleteLink = vi.fn();
vi.mock("@/lib/links", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/links")>();
  return {
    ...real,
    fetchLinks: () => fetchLinks(),
    addLink: (...args: unknown[]) => addLink(...args),
    updateLink: (...args: unknown[]) => updateLink(...args),
    deleteLink: (id: string) => deleteLink(id),
  };
});
const confirmAction = vi.fn();
vi.mock("@/lib/uiStore", () => ({ confirmAction: (r: unknown) => confirmAction(r) }));

import Links from "./Links";

const SALVOS = [
  { id: "1", titulo: "Portal de compras", url: "https://compras.empresa.com.br/", created_at: "2026-12-20T10:00:00Z" },
  { id: "2", titulo: "drive.google.com", url: "https://drive.google.com/drive/u/0", created_at: "2026-12-19T10:00:00Z" },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <Links />
    </MemoryRouter>
  );
}

describe("Links", () => {
  beforeEach(() => {
    fetchLinks.mockReset();
    addLink.mockReset();
    updateLink.mockReset();
    deleteLink.mockReset();
    confirmAction.mockReset();
  });

  it("cada link abre numa aba nova, sem dar acesso à página de origem", async () => {
    fetchLinks.mockResolvedValue(SALVOS);
    renderPage();
    const portal = await screen.findByRole("link", { name: /portal de compras/i });
    expect(portal).toHaveAttribute("href", "https://compras.empresa.com.br/");
    expect(portal).toHaveAttribute("target", "_blank");
    expect(portal).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("Meus links (2)")).toBeInTheDocument();
  });

  it("completa o endereço e salva; recusa endereço inválido", async () => {
    fetchLinks.mockResolvedValue([]);
    addLink.mockResolvedValue({ id: "3", titulo: "empresa.com.br", url: "https://empresa.com.br/", created_at: "" });
    renderPage();
    expect(await screen.findByText("Nenhum link salvo")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Endereço"), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: /salvar link/i }));
    expect(await screen.findByText(/digite um endereço válido/i)).toBeInTheDocument();
    expect(addLink).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Endereço"), { target: { value: "empresa.com.br" } });
    fireEvent.click(screen.getByRole("button", { name: /salvar link/i }));
    await waitFor(() => expect(addLink).toHaveBeenCalledWith("", "https://empresa.com.br/", { icone: null, cor: null }));
  });

  it("salva o link com o ícone e a cor escolhidos", async () => {
    fetchLinks.mockResolvedValue([]);
    addLink.mockResolvedValue({ id: "4", titulo: "Gate Control", url: "https://centralos.empresa.com.br/", created_at: "" });
    renderPage();
    await screen.findByText("Nenhum link salvo");

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Gate Control" } });
    fireEvent.change(screen.getByLabelText("Endereço"), { target: { value: "centralos.empresa.com.br" } });
    fireEvent.click(screen.getByRole("button", { name: /escolher ícone e cor/i }));
    fireEvent.click(screen.getByRole("button", { name: "Logística" }));
    fireEvent.click(screen.getByRole("button", { name: "Azul" }));
    expect(screen.getByRole("button", { name: "Logística" })).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: /salvar link/i }));
    await waitFor(() =>
      expect(addLink).toHaveBeenCalledWith("Gate Control", "https://centralos.empresa.com.br/", { icone: "truck", cor: "azul" })
    );
  });

  it("busca ícone pelo nome", async () => {
    fetchLinks.mockResolvedValue([]);
    renderPage();
    await screen.findByText("Nenhum link salvo");
    fireEvent.click(screen.getByRole("button", { name: /escolher ícone e cor/i }));
    fireEvent.change(screen.getByLabelText("Buscar ícone"), { target: { value: "planilha" } });
    expect(screen.getByRole("button", { name: "Planilha" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Logística" })).not.toBeInTheDocument();
  });

  it("na edição troca o ícone de um link salvo", async () => {
    fetchLinks.mockResolvedValue([{ ...SALVOS[0], icone: "cart", cor: "verde" }, SALVOS[1]]);
    updateLink.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Editar Portal de compras" }));
    expect(screen.getByRole("button", { name: "Compras" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Pedidos" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(updateLink).toHaveBeenCalledWith("1", "Portal de compras", "https://compras.empresa.com.br/", { icone: "package", cor: "verde" })
    );
  });

  it("excluir pede confirmação", async () => {
    fetchLinks.mockResolvedValue(SALVOS);
    confirmAction.mockResolvedValue(false);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Excluir Portal de compras" }));
    await waitFor(() => expect(confirmAction).toHaveBeenCalled());
    expect(deleteLink).not.toHaveBeenCalled();

    confirmAction.mockResolvedValue(true);
    deleteLink.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Excluir Portal de compras" }));
    await waitFor(() => expect(deleteLink).toHaveBeenCalledWith("1"));
  });

  it("mostra o aviso quando a lista não carrega", async () => {
    fetchLinks.mockRejectedValue(new Error("Os links ainda estão sendo ativados no sistema. Tente de novo mais tarde."));
    renderPage();
    expect(await screen.findByText(/ainda estão sendo ativados/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /tentar de novo/i })).toBeInTheDocument();
  });
});
