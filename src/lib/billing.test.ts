import { describe, expect, it } from "vitest";
import { acessoLiberadoAte, billingBadge, formatDia } from "./billing";
import { billingAccess } from "./organization";
import { mensagemDeAcesso } from "./colaborador";

const agora = new Date("2026-12-20T12:00:00Z");

describe("billingAccess (bloqueio depois do teste)", () => {
  it("cliente sem assinatura no Asaas (cortesia) nunca bloqueia", () => {
    expect(billingAccess({ plano: "cliente", trialEndsAt: null, pagoAte: null, temAssinatura: false }, agora)).toBe("ok");
  });

  it("libera durante o teste e bloqueia quando acaba sem pagamento", () => {
    expect(billingAccess({ plano: "teste", trialEndsAt: "2026-12-30T00:00:00Z", temAssinatura: false }, agora)).toBe("ok");
    expect(billingAccess({ plano: "teste", trialEndsAt: "2026-12-19T00:00:00Z", temAssinatura: false }, agora)).toBe("bloqueada");
  });

  it("com assinatura, vale o pago até", () => {
    const base = { plano: "cliente" as const, trialEndsAt: "2026-12-01T00:00:00Z", temAssinatura: true };
    expect(billingAccess({ ...base, pagoAte: "2027-01-25T23:59:59-03:00" }, agora)).toBe("ok");
    expect(billingAccess({ ...base, pagoAte: "2026-12-10T23:59:59-03:00" }, agora)).toBe("bloqueada");
    expect(billingAccess({ ...base, pagoAte: null }, agora)).toBe("bloqueada");
  });

  it("assinou durante o teste: o teste continua valendo até o fim", () => {
    expect(
      billingAccess({ plano: "teste", trialEndsAt: "2026-12-30T00:00:00Z", pagoAte: null, temAssinatura: true }, agora)
    ).toBe("ok");
  });

  it("teste sem data de fim e contexto ausente não bloqueiam", () => {
    expect(billingAccess({ plano: "teste", trialEndsAt: null, temAssinatura: false }, agora)).toBe("ok");
    expect(billingAccess(null, agora)).toBe("ok");
  });
});

describe("billingBadge", () => {
  const base = { isenta: false, temAssinatura: false, assinaturaStatus: null, trialEndsAt: null };

  it("mostra a situação da assinatura", () => {
    expect(billingBadge({ ...base, isenta: true }, agora).label).toBe("Sem mensalidade");
    expect(billingBadge({ ...base, temAssinatura: true, assinaturaStatus: "ativa" }, agora)).toEqual({
      label: "Assinatura ativa",
      tone: "success",
    });
    expect(billingBadge({ ...base, temAssinatura: true, assinaturaStatus: "atrasada" }, agora).tone).toBe("danger");
  });

  it("conta os dias do teste", () => {
    expect(billingBadge({ ...base, trialEndsAt: "2026-12-22T12:00:00Z" }, agora)).toEqual({
      label: "Teste grátis · 2 dias",
      tone: "warning",
    });
    expect(billingBadge({ ...base, trialEndsAt: "2026-12-01T12:00:00Z" }, agora).label).toBe("Teste encerrado");
  });

  it("formata o dia no fuso de São Paulo", () => {
    expect(formatDia("2027-01-25T23:59:59-03:00")).toBe("25/01/2027");
    expect(formatDia(null)).toBe("");
  });
});

describe("mensagem para o colaborador", () => {
  it("traz o link, o e-mail e a senha temporária", () => {
    const msg = mensagemDeAcesso(
      { nome: "Ana Paula Souza", email: "ana@empresa.com", senha: "Kp7m-Qx4R-9wTe" },
      "https://coffeplanner.online/"
    );
    expect(msg).toContain("Oi, Ana!");
    expect(msg).toContain("https://coffeplanner.online/login");
    expect(msg).toContain("E-mail: ana@empresa.com");
    expect(msg).toContain("Senha temporária: Kp7m-Qx4R-9wTe");
  });
});

describe("acessoLiberadoAte (depois de cancelar)", () => {
  it("vale o que acaba por último: o mês pago ou o teste", () => {
    expect(acessoLiberadoAte({ pagoAte: "2027-01-25T23:59:59-03:00", trialEndsAt: "2027-01-01T12:00:00Z" }, agora)).toBe(
      "2027-01-25T23:59:59-03:00"
    );
    expect(acessoLiberadoAte({ pagoAte: null, trialEndsAt: "2027-01-01T12:00:00Z" }, agora)).toBe("2027-01-01T12:00:00Z");
  });

  it("nada no futuro: null", () => {
    expect(acessoLiberadoAte({ pagoAte: "2026-12-01T00:00:00Z", trialEndsAt: null }, agora)).toBeNull();
    expect(acessoLiberadoAte({ pagoAte: "data-ruim", trialEndsAt: null }, agora)).toBeNull();
  });
});
