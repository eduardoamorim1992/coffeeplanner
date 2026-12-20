import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { BillingStatus } from "@/lib/billing";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn(), signOut: vi.fn(), getSession: vi.fn() }, rpc: vi.fn() },
}));
vi.mock("@/components/LoginMouseBackground", () => ({ LoginMouseBackground: () => null }));

const fetchBillingStatus = vi.fn();
const startSubscription = vi.fn();
vi.mock("@/lib/billing", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/billing")>();
  return {
    ...real,
    fetchBillingStatus: () => fetchBillingStatus(),
    startSubscription: (doc: string, nome?: string) => startSubscription(doc, nome),
  };
});
const refreshOrgContext = vi.fn();
vi.mock("@/lib/organization", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/organization")>();
  return { ...real, refreshOrgContext: () => refreshOrgContext() };
});

import AssinaturaPendente from "./AssinaturaPendente";
import { calcularMensalidade } from "@/lib/billing";

function status(over: Partial<BillingStatus> = {}): BillingStatus {
  return {
    configurado: true,
    isAdmin: true,
    empresa: "Transportes Andrade",
    plano: "teste",
    trialEndsAt: "2026-12-01T00:00:00Z",
    pagoAte: null,
    assinaturaStatus: null,
    temAssinatura: false,
    isenta: false,
    pessoas: 6,
    mensalidade: calcularMensalidade(6),
    valorAssinatura: null,
    linkPagamento: null,
    aviso: null,
    ...over,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AssinaturaPendente />
    </MemoryRouter>
  );
}

describe("AssinaturaPendente", () => {
  beforeEach(() => {
    fetchBillingStatus.mockReset();
    startSubscription.mockReset();
    refreshOrgContext.mockReset();
  });

  it("admin vê o valor e gera a fatura com CPF/CNPJ válido", async () => {
    fetchBillingStatus.mockResolvedValue(status());
    startSubscription.mockResolvedValue(
      status({ temAssinatura: true, assinaturaStatus: "pendente", linkPagamento: "https://www.asaas.com/i/abc" })
    );
    renderPage();
    expect(await screen.findByText("R$ 70,00/mês")).toBeInTheDocument();
    expect(screen.getByText("Plano Equipe: 6 pessoas = R$ 50,00 + 2 × R$ 10,00")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome na fatura")).toHaveValue("Transportes Andrade");

    fireEvent.change(screen.getByLabelText("CPF ou CNPJ"), { target: { value: "52998224726" } });
    fireEvent.click(screen.getByRole("button", { name: /gerar a fatura/i }));
    expect(await screen.findByText("Confira o CPF ou CNPJ.")).toBeInTheDocument();
    expect(startSubscription).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("CPF ou CNPJ"), { target: { value: "52998224725" } });
    expect(screen.getByLabelText("CPF ou CNPJ")).toHaveValue("529.982.247-25");
    fireEvent.click(screen.getByRole("button", { name: /gerar a fatura/i }));
    await waitFor(() => expect(startSubscription).toHaveBeenCalledWith("529.982.247-25", "Transportes Andrade"));

    const pagar = await screen.findByRole("link", { name: /pagar agora/i });
    expect(pagar).toHaveAttribute("href", "https://www.asaas.com/i/abc");
    expect(pagar).toHaveAttribute("target", "_blank");
    expect(screen.queryByRole("button", { name: /gerar a fatura/i })).not.toBeInTheDocument();
  });

  it("quem não é admin é orientado a falar com o administrador", async () => {
    fetchBillingStatus.mockResolvedValue(status({ isAdmin: false }));
    renderPage();
    expect(await screen.findByText(/quem ativa a assinatura é o administrador/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("CPF ou CNPJ")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sair da conta/i })).toBeInTheDocument();
  });

  it("sem Asaas configurado não mostra o formulário", async () => {
    fetchBillingStatus.mockResolvedValue(status({ configurado: false }));
    renderPage();
    expect(await screen.findByText(/pagamento online está sendo configurado/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("CPF ou CNPJ")).not.toBeInTheDocument();
  });

  it("'Já paguei' avisa quando o pagamento ainda não caiu", async () => {
    fetchBillingStatus.mockResolvedValue(
      status({ temAssinatura: true, assinaturaStatus: "pendente", linkPagamento: "https://www.asaas.com/i/abc" })
    );
    refreshOrgContext.mockResolvedValue({
      status: "ready",
      context: {
        profileId: "u1",
        role: "admin",
        isPlatformAdmin: false,
        organization: {
          id: "o1",
          nome: "E",
          status: "ativa",
          plano: "teste",
          trialEndsAt: "2026-12-01T00:00:00Z",
          createdAt: null,
          pagoAte: null,
          assinaturaStatus: "pendente",
          temAssinatura: true,
        },
      },
    });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /já paguei/i }));
    expect(await screen.findByText(/ainda não foi confirmado/i)).toBeInTheDocument();
  });
});
