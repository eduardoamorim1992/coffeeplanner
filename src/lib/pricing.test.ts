import { describe, expect, it } from "vitest";
import {
  acrescimoAoCadastrar,
  calcularMensalidade,
  descreverMensalidade,
  formatarReais,
  pagoAteDoVencimento,
  primeiroVencimento,
  resumirPagamentos,
  somarDias,
  somarMeses,
} from "../../api/_lib/pricing";

describe("calcularMensalidade", () => {
  it("uma pessoa sozinha paga o Individual", () => {
    expect(calcularMensalidade(1)).toEqual({ plano: "individual", pessoas: 1, extras: 0, valor: 30 });
    expect(calcularMensalidade(0).valor).toBe(30);
  });

  it("gestor com até 3 colaboradores paga o Equipe", () => {
    expect(calcularMensalidade(2).valor).toBe(50);
    expect(calcularMensalidade(4)).toEqual({ plano: "equipe", pessoas: 4, extras: 0, valor: 50 });
  });

  it("cada pessoa além de 4 soma R$ 10", () => {
    expect(calcularMensalidade(5)).toEqual({ plano: "equipe", pessoas: 5, extras: 1, valor: 60 });
    expect(calcularMensalidade(6).valor).toBe(70);
    expect(calcularMensalidade(14).valor).toBe(150);
  });

  it("quanto sobe ao cadastrar mais um", () => {
    expect(acrescimoAoCadastrar(1)).toBe(20);
    expect(acrescimoAoCadastrar(3)).toBe(0);
    expect(acrescimoAoCadastrar(4)).toBe(10);
  });
});

describe("textos de preço", () => {
  it("formata em reais com espaço comum", () => {
    expect(formatarReais(50)).toBe("R$ 50,00");
    expect(formatarReais(1234.5)).toBe("R$ 1.234,50");
  });

  it("descreve o cálculo", () => {
    expect(descreverMensalidade(calcularMensalidade(1))).toBe("Plano Individual: 1 pessoa = R$ 30,00");
    expect(descreverMensalidade(calcularMensalidade(3))).toBe("Plano Equipe: 3 pessoas = R$ 50,00");
    expect(descreverMensalidade(calcularMensalidade(6))).toBe("Plano Equipe: 6 pessoas = R$ 50,00 + 2 × R$ 10,00");
  });
});

describe("datas da cobrança", () => {
  it("soma meses sem pular para o mês seguinte", () => {
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2028-01-31", 1)).toBe("2028-02-29");
    expect(somarMeses("2026-12-20", 1)).toBe("2027-01-20");
  });

  it("soma dias atravessando o ano", () => {
    expect(somarDias("2026-12-30", 5)).toBe("2027-01-04");
  });

  it("pago até: mês seguinte + 5 dias de carência, fim do dia em São Paulo", () => {
    expect(pagoAteDoVencimento("2026-12-20")).toBe("2027-01-25T23:59:59-03:00");
    expect(pagoAteDoVencimento("invalida")).toBeNull();
  });

  it("primeiro vencimento: fim do teste se ainda não passou, senão hoje", () => {
    const agora = new Date("2026-12-20T15:00:00Z");
    expect(primeiroVencimento("2027-01-03T12:00:00Z", agora)).toBe("2027-01-03");
    expect(primeiroVencimento("2026-12-01T12:00:00Z", agora)).toBe("2026-12-20");
    expect(primeiroVencimento(null, agora)).toBe("2026-12-20");
  });

  it("quem cancelou e assina de novo só paga quando acaba o mês já pago", () => {
    const agora = new Date("2026-12-20T15:00:00Z");
    // Pago até 25/01 (vencimento 20/01 + 5 dias de carência): o próximo vence em 20/01.
    expect(primeiroVencimento("2026-11-01T12:00:00Z", agora, "2027-01-25T23:59:59-03:00")).toBe("2027-01-20");
    // O mês pago já acabou: vence hoje.
    expect(primeiroVencimento(null, agora, "2026-12-10T23:59:59-03:00")).toBe("2026-12-20");
    // O teste acaba depois do mês pago: vale o fim do teste.
    expect(primeiroVencimento("2027-02-01T12:00:00Z", agora, "2027-01-25T23:59:59-03:00")).toBe("2027-02-01");
    expect(primeiroVencimento(null, agora, "data-ruim")).toBe("2026-12-20");
  });
});

describe("resumirPagamentos", () => {
  it("sem nada pago: pendente, com a fatura em aberto", () => {
    const r = resumirPagamentos([{ status: "PENDING", dueDate: "2027-01-03", invoiceUrl: "https://asaas.com/i/1" }]);
    expect(r).toEqual({ pagoAte: null, link: "https://asaas.com/i/1", status: "pendente", algumPago: false });
  });

  it("pago: acesso até o mês seguinte + carência e sem fatura em aberto", () => {
    const r = resumirPagamentos([{ status: "RECEIVED", dueDate: "2027-01-03", invoiceUrl: "https://asaas.com/i/1" }]);
    expect(r.status).toBe("ativa");
    expect(r.pagoAte).toBe("2027-02-08T23:59:59-03:00");
    expect(r.link).toBeNull();
  });

  it("usa o último mês pago e aponta a fatura aberta mais antiga", () => {
    const r = resumirPagamentos([
      { status: "CONFIRMED", dueDate: "2027-01-03" },
      { status: "PENDING", dueDate: "2027-03-03", invoiceUrl: "https://asaas.com/i/3" },
      { status: "RECEIVED", dueDate: "2027-02-03" },
      { status: "PENDING", dueDate: "2027-04-03", invoiceUrl: "https://asaas.com/i/4" },
    ]);
    expect(r.pagoAte).toBe("2027-03-08T23:59:59-03:00");
    expect(r.link).toBe("https://asaas.com/i/3");
    expect(r.status).toBe("ativa");
  });

  it("fatura vencida deixa a assinatura atrasada; estorno não conta como pago", () => {
    const r = resumirPagamentos([
      { status: "REFUNDED", dueDate: "2027-02-03" },
      { status: "RECEIVED", dueDate: "2027-01-03" },
      { status: "OVERDUE", dueDate: "2027-03-03", invoiceUrl: "https://asaas.com/i/3" },
    ]);
    expect(r.status).toBe("atrasada");
    expect(r.pagoAte).toBe("2027-02-08T23:59:59-03:00");
  });

  it("ignora cobranças apagadas", () => {
    const r = resumirPagamentos([{ status: "RECEIVED", dueDate: "2027-01-03", deleted: true }]);
    expect(r.algumPago).toBe(false);
  });
});
