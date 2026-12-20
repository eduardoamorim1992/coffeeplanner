import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() }, from: vi.fn() } }));
vi.mock("@/components/layout/AppShell", () => ({ AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div> }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const fetchLinks = vi.fn();
const addLink = vi.fn();
const deleteLink = vi.fn();
vi.mock("@/lib/links", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/links")>();
  return {
    ...real,
    fetchLinks: () => fetchLinks(),
    addLink: (t: string, u: string) => addLink(t, u),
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
    await waitFor(() => expect(addLink).toHaveBeenCalledWith("", "https://empresa.com.br/"));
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
