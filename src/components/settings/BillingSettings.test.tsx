import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn() }, rpc: vi.fn() },
}));

import { PlanosCard } from "./BillingSettings";
import { calcularMensalidade } from "@/lib/billing";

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
