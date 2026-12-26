import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn() } },
}));

import Termos from "./Termos";
import Privacidade from "./Privacidade";
import { identificacaoLegal } from "@/lib/legal";

function renderPage(page: JSX.Element) {
  return render(<MemoryRouter>{page}</MemoryRouter>);
}

const secao = (id: string) => (document.getElementById(id)?.textContent ?? "").replace(/\u00a0/g, " ");

describe("Termos de uso", () => {
  it("usa os preços e prazos da cobrança", () => {
    renderPage(<Termos />);
    expect(screen.getByRole("heading", { level: 1, name: "Termos de uso" })).toBeInTheDocument();
    expect(secao("precos")).toContain("R$ 30,00 por mês, para 1 pessoa");
    expect(secao("precos")).toContain("R$ 50,00 por mês, para o gestor e até 3 colaboradores");
    expect(secao("precos")).toContain("R$ 10,00 por mês");
    expect(secao("teste")).toContain("14 dias de teste grátis");
    expect(secao("pagamento")).toContain("por mais 5 dias");
    expect(secao("cancelamento")).toContain("Configurações → Plano");
  });

  it("o índice leva a cada seção", () => {
    renderPage(<Termos />);
    const indice = screen.getByRole("navigation", { name: "Nesta página" });
    const links = within(indice).getAllByRole("link");
    expect(links.length).toBeGreaterThan(10);
    for (const link of links) {
      const id = (link.getAttribute("href") ?? "").slice(1);
      expect(document.getElementById(id)).not.toBeNull();
    }
  });
});

describe("Política de privacidade", () => {
  it("lista os fornecedores que recebem dados", () => {
    renderPage(<Privacidade />);
    expect(screen.getByRole("heading", { level: 1, name: "Política de privacidade" })).toBeInTheDocument();
    for (const nome of ["Supabase", "Vercel", "Asaas", "Resend", "Microsoft", "Google", "Apple", "Mozilla"]) {
      expect(secao("compartilhamento")).toContain(nome);
    }
  });

  it("sem e-mail definido, os pedidos vão pelo formulário de contato", () => {
    renderPage(<Privacidade />);
    const direitos = document.getElementById("direitos") as HTMLElement;
    expect(within(direitos).getByRole("link", { name: "formulário de contato" })).toHaveAttribute("href", "/contato");
  });
});

describe("identificacaoLegal", () => {
  it("junta o que foi preenchido e some quando está vazio", () => {
    expect(identificacaoLegal({ responsavel: "", documento: " ", endereco: "" })).toBeNull();
    expect(identificacaoLegal({ responsavel: "Café Ltda", documento: "CNPJ 00.000.000/0001-00", endereco: "" })).toBe(
      "Café Ltda · CNPJ 00.000.000/0001-00"
    );
  });
});
