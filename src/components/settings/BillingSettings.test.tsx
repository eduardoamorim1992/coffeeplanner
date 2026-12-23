import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn() }, rpc: vi.fn() },
}));

const m = vi.hoisted(() => ({
  fetchBillingStatus: vi.fn(),
  cancelSubscription: vi.fn(),
  confirmAction: vi.fn(),
}));
vi.mock("@/lib/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/billing")>()),
  fetchBillingStatus: m.fetchBillingStatus,
  cancelSubscription: m.cancelSubscription,
}));
vi.mock("@/lib/uiStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/uiStore")>()),
  confirmAction: m.confirmAction,
}));
vi.mock("@/lib/organization", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/organization")>()),
  refreshOrgContext: vi.fn(),
}));

import { BillingSettings, PlanosCard } from "./BillingSettings";
import { calcularMensalidade, type BillingStatus } from "@/lib/billing";

function Destino() {
  const loc = useLocation();
  return <p>destino {loc.pathname + loc.search}</p>;
}

function renderCard(props: Partial<Parameters<typeof PlanosCard>[0]> = {}) {
  return render(
    <MemoryRouter initialEntries={["/configuracoes?aba=plano"]}>
      <Routes>
        <Route
          path="/configuracoes"
          element={
            <PlanosCard atual={calcularMensalidade(1)} pessoas={1} isAdmin temAssinatura={false} {...props} />
          }
        />
        <Route path="/equipe" element={<Destino />} />
      </Routes>
    </MemoryRouter>
  );
}

const reais = (s: string) => s.replace(/\u00a0/g, " ");

describe("PlanosCard", () => {
  it("mostra os dois planos e destaca o atual", () => {
    renderCard();
    const individual = screen.getByLabelText("Plano Individual");
    const equipe = screen.getByLabelText("Plano Equipe");
    expect(within(individual).getByText("Seu plano")).toBeInTheDocument();
    expect(within(equipe).queryByText("Seu plano")).not.toBeInTheDocument();
    expect(reais(equipe.textContent ?? "")).toContain("R$ 50,00");
    expect(equipe.textContent).toContain("Você + até 3 colaboradores");
  });

  it("explica como passar para o plano Equipe", () => {
    renderCard({ temAssinatura: true });
    expect(
      screen.getByText(/cadastre o primeiro colaborador: a mensalidade passa sozinha para R\$\s50,00, já na fatura em aberto/)
    ).toBeInTheDocument();
  });

  it("simula o preço com mais pessoas", () => {
    renderCard();
    const mais = screen.getByRole("button", { name: "Uma pessoa a mais" });
    for (let i = 0; i < 3; i++) fireEvent.click(mais);
    expect(screen.getByText("4 pessoas")).toBeInTheDocument();
    expect(reais(screen.getByText(/\/mês$/, { selector: "p.font-semibold" }).textContent ?? "")).toBe("R$ 50,00/mês");

    fireEvent.click(mais);
    fireEvent.click(mais);
    expect(screen.getByText("6 pessoas")).toBeInTheDocument();
    expect(reais(screen.getByText(/\/mês$/, { selector: "p.font-semibold" }).textContent ?? "")).toBe("R$ 70,00/mês");
    expect(screen.getByRole("button", { name: "Uma pessoa a menos" })).toBeEnabled();
  });

  it("não deixa simular menos de 1 pessoa", () => {
    renderCard();
    expect(screen.getByRole("button", { name: "Uma pessoa a menos" })).toBeDisabled();
  });

  it("admin vai direto para o cadastro de colaborador", () => {
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /cadastrar colaborador/i }));
    expect(screen.getByText("destino /equipe?novo=1")).toBeInTheDocument();
  });

  it("quem não é admin não vê os botões", () => {
    renderCard({ isAdmin: false });
    expect(screen.queryByRole("button", { name: /cadastrar colaborador/i })).not.toBeInTheDocument();
  });

  it("no plano Equipe destaca o Equipe", () => {
    renderCard({ atual: calcularMensalidade(6), pessoas: 6 });
    expect(within(screen.getByLabelText("Plano Equipe")).getByText("Seu plano")).toBeInTheDocument();
    expect(screen.getByText("6 pessoas")).toBeInTheDocument();
  });
});

function assinaturaAtiva(extra: Partial<BillingStatus> = {}): BillingStatus {
  return {
    configurado: true,
    isAdmin: true,
    empresa: "Acme",
    plano: "cliente",
    trialEndsAt: null,
    pagoAte: "2099-01-25T23:59:59-03:00",
    assinaturaStatus: "ativa",
    temAssinatura: true,
    isenta: false,
    pessoas: 5,
    mensalidade: calcularMensalidade(5),
    valorAssinatura: 60,
    linkPagamento: null,
    aviso: null,
    ...extra,
  };
}

function renderBilling() {
  return render(
    <MemoryRouter>
      <BillingSettings />
    </MemoryRouter>
  );
}

describe("BillingSettings: cancelar a assinatura", () => {
  beforeEach(() => {
    m.fetchBillingStatus.mockReset();
    m.cancelSubscription.mockReset();
    m.confirmAction.mockReset();
  });

  it("o admin cancela, vê até quando o acesso segue e pode assinar de novo", async () => {
    m.fetchBillingStatus.mockResolvedValue(assinaturaAtiva());
    m.confirmAction.mockResolvedValue(true);
    m.cancelSubscription.mockResolvedValue(assinaturaAtiva({ assinaturaStatus: "cancelada" }));
    renderBilling();

    fireEvent.click(await screen.findByRole("button", { name: "Cancelar assinatura" }));

    await waitFor(() => expect(m.cancelSubscription).toHaveBeenCalledTimes(1));
    expect(m.confirmAction).toHaveBeenCalledWith(
      expect.objectContaining({ tone: "danger", description: expect.stringContaining("O acesso continua até 25/01/2099") })
    );
    expect(await screen.findByText(/Assinatura cancelada\. O acesso continua até 25\/01\/2099\./)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar assinatura" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /assinar e gerar a fatura/i })).toBeInTheDocument();
  });

  it("se não confirmar, nada muda", async () => {
    m.fetchBillingStatus.mockResolvedValue(assinaturaAtiva());
    m.confirmAction.mockResolvedValue(false);
    renderBilling();

    fireEvent.click(await screen.findByRole("button", { name: "Cancelar assinatura" }));

    await waitFor(() => expect(m.confirmAction).toHaveBeenCalledTimes(1));
    expect(m.cancelSubscription).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancelar assinatura" })).toBeInTheDocument();
  });

  it("quem não é admin não vê o cancelamento", async () => {
    m.fetchBillingStatus.mockResolvedValue(assinaturaAtiva({ isAdmin: false }));
    renderBilling();

    expect(await screen.findByText("Quem cuida da assinatura é o administrador da sua empresa.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar assinatura" })).not.toBeInTheDocument();
  });

  it("sem assinatura (no teste) não há o que cancelar", async () => {
    m.fetchBillingStatus.mockResolvedValue(
      assinaturaAtiva({ temAssinatura: false, assinaturaStatus: null, pagoAte: null, trialEndsAt: "2099-01-01T12:00:00Z" })
    );
    renderBilling();

    expect(await screen.findByRole("button", { name: /assinar e gerar a fatura/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar assinatura" })).not.toBeInTheDocument();
  });
});
