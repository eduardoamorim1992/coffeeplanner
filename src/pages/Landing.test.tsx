import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { onAuthStateChange: vi.fn(), getSession: vi.fn().mockResolvedValue({ data: { session: null } }) },
  },
}));

vi.mock("@/lib/village/images", () => ({ villageImage: () => new Promise(() => {}), villageChange: vi.fn() }));

import Landing from "./Landing";

function renderLanding() {
  return render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>
  );
}

const texto = (el: Element | null) => (el?.textContent ?? "").replace(/\u00a0/g, " ");

function simulador(): HTMLElement {
  return screen.getByRole("heading", { name: "Simule o valor" }).parentElement as HTMLElement;
}

describe("Landing: planos e preços", () => {
  it("mostra os preços da cobrança, sem 'sob consulta'", () => {
    renderLanding();
    const planos = document.getElementById("planos");
    expect(texto(planos)).toContain("R$ 30,00/mês");
    expect(texto(planos)).toContain("R$ 50,00/mês");
    expect(texto(planos)).toContain("+ R$ 10,00/mês por pessoa a mais");
    expect(texto(planos)).toContain("Teste grátis por 14 dias, sem cartão");
    expect(screen.queryByText(/sob consulta/i)).not.toBeInTheDocument();
  });

  it("os botões de teste grátis levam ao cadastro", () => {
    renderLanding();
    const links = screen.getAllByRole("link", { name: /começar teste grátis/i });
    expect(links.length).toBeGreaterThanOrEqual(4);
    for (const link of links) expect(link).toHaveAttribute("href", "/cadastro");
  });

  it("simula a mensalidade pela mesma regra da cobrança", () => {
    renderLanding();
    // 6 pessoas: R$ 50 + 2 × R$ 10.
    expect(texto(simulador())).toContain("R$ 70,00/mês");

    fireEvent.click(within(simulador()).getByRole("button", { name: "Uma pessoa a mais" }));
    expect(texto(simulador())).toContain("R$ 80,00/mês");

    fireEvent.change(within(simulador()).getByLabelText("Número de pessoas"), { target: { value: "25" } });
    expect(texto(simulador())).toContain("R$ 260,00/mês");
    expect(texto(simulador())).toContain("Cerca de R$ 10,40 por pessoa");
  });

  it("o simulador não sai de 1 pessoa para baixo", () => {
    renderLanding();
    const campo = within(simulador()).getByLabelText("Número de pessoas");
    fireEvent.change(campo, { target: { value: "0" } });
    expect(texto(simulador())).toContain("R$ 30,00/mês");
    fireEvent.blur(campo);
    expect(campo).toHaveValue(1);
    expect(within(simulador()).getByRole("button", { name: "Uma pessoa a menos" })).toBeDisabled();
  });

  it("mostra a vila do café entre os recursos e o passo a passo", () => {
    renderLanding();
    const vila = screen.getByRole("region", { name: "Cada atividade concluída faz uma vila crescer" });
    expect(within(vila).getByText("Tudo começa com uma cafeteria.")).toBeInTheDocument();
    expect(within(vila).getByRole("link", { name: "Começar teste grátis" })).toHaveAttribute("href", "/cadastro");
    expect(vila.previousElementSibling).toBe(document.getElementById("recursos"));
    expect(vila.nextElementSibling).toBe(document.getElementById("como-funciona"));
  });

  it("responde as dúvidas de preço, teste e cancelamento", () => {
    renderLanding();
    expect(screen.getByText("Quanto custa?")).toBeInTheDocument();
    expect(screen.getByText("Preciso de cartão para testar?")).toBeInTheDocument();
    expect(screen.getByText("Posso cancelar quando quiser?")).toBeInTheDocument();
  });

  it("o rodapé leva aos Termos de uso e à Política de privacidade", () => {
    renderLanding();
    const rodape = screen.getByRole("navigation", { name: "Rodapé" });
    expect(within(rodape).getByRole("link", { name: "Termos de uso" })).toHaveAttribute("href", "/termos");
    expect(within(rodape).getByRole("link", { name: "Privacidade" })).toHaveAttribute("href", "/privacidade");
  });
});
