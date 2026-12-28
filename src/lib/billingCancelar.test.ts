import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/* Testa /api/billing?acao=cancelar e a volta (assinar de novo) com o Asaas e o banco falsos. */

const m = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  carregarEmpresa: vi.fn(),
  reconciliar: vi.fn(),
  contarPessoas: vi.fn(),
  asaas: vi.fn(),
  asaasAtualizar: vi.fn(),
  update: vi.fn(),
  gravou: vi.fn(),
}));

vi.mock("../../api/_lib/auth", () => ({ requireAdmin: m.requireAdmin, requireUser: vi.fn() }));
vi.mock("../../api/_lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      update: (valores: unknown) => {
        m.update(valores);
        const consulta = {
          eq: () => consulta,
          is: () => consulta,
          select: async () => ({ data: m.gravou() ? [{ id: "org-1" }] : [], error: null }),
          then: (ok: (r: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok),
        };
        return consulta;
      },
    }),
  }),
}));
vi.mock("../../api/_lib/asaas", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/_lib/asaas")>()),
  asaas: m.asaas,
  asaasAtualizar: m.asaasAtualizar,
  asaasConfigurado: () => true,
}));
vi.mock("../../api/_lib/billing", () => ({
  carregarEmpresa: m.carregarEmpresa,
  contarPessoas: m.contarPessoas,
  reconciliar: m.reconciliar,
  empresaDoAsaas: vi.fn(),
  sincronizarValor: vi.fn(),
  sincronizarValorSemFalhar: vi.fn(),
}));

import handler from "../../api/billing";
import { AsaasError } from "../../api/_lib/asaas";

type Resposta = { statusCode: number; body: Record<string, unknown> };

async function chamar(acao: string, body: Record<string, unknown> = {}): Promise<Resposta> {
  const res = {
    statusCode: 0,
    body: {} as Record<string, unknown>,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(dados: Record<string, unknown>) {
      res.body = dados;
      return res;
    },
  };
  await handler({ method: "POST", query: { acao }, headers: {}, body } as never, res as never);
  return res;
}

const empresa = {
  id: "org-1",
  nome: "Acme",
  status: "ativa",
  plano: "cliente",
  trial_ends_at: "2026-11-01T12:00:00Z",
  asaas_customer_id: "cus_1",
  asaas_subscription_id: "sub_1",
  assinatura_status: "ativa",
  assinatura_valor: 60,
  pago_ate: "2027-01-25T23:59:59-03:00",
  cobranca_link: null,
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T12:00:00Z"));
  for (const fn of Object.values(m)) fn.mockReset();
  m.requireAdmin.mockResolvedValue({ organizationId: "org-1", role: "admin", email: "admin@acme.com" });
  m.carregarEmpresa.mockResolvedValue({ ...empresa });
  m.contarPessoas.mockResolvedValue(5);
  m.gravou.mockReturnValue(true);
  m.reconciliar.mockImplementation(async (e: typeof empresa) => ({ ...e, assinatura_status: "cancelada", cobranca_link: null }));
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("cancelar a assinatura", () => {
  it("apaga a assinatura no Asaas e devolve a situação cancelada, mantendo o pago até", async () => {
    m.asaas.mockResolvedValue({ deleted: true, id: "sub_1" });
    const r = await chamar("cancelar");

    expect(m.asaas).toHaveBeenCalledWith("DELETE", "/subscriptions/sub_1");
    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ assinaturaStatus: "cancelada", pagoAte: empresa.pago_ate, linkPagamento: null });
    expect(m.update).not.toHaveBeenCalled();
  });

  it("se a consulta ao Asaas ainda não refletir, marca como cancelada mesmo assim", async () => {
    m.asaas.mockResolvedValue({ deleted: true, id: "sub_1" });
    m.reconciliar.mockImplementation(async (e: typeof empresa) => ({ ...e }));
    const r = await chamar("cancelar");

    expect(m.update).toHaveBeenCalledWith({ assinatura_status: "cancelada", cobranca_link: null });
    expect(r.body).toMatchObject({ assinaturaStatus: "cancelada" });
  });

  it("assinatura que já não existe no Asaas também conta como cancelada", async () => {
    m.asaas.mockRejectedValue(new AsaasError("Assinatura não encontrada.", 404));
    const r = await chamar("cancelar");

    expect(r.statusCode).toBe(200);
    expect(r.body).toMatchObject({ assinaturaStatus: "cancelada" });
  });

  it("outro erro do Asaas não muda nada no banco", async () => {
    m.asaas.mockRejectedValue(new AsaasError("Falha no Asaas.", 500));
    const r = await chamar("cancelar");

    expect(r.statusCode).toBe(502);
    expect(m.reconciliar).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });

  it("sem assinatura ativa, não chama o Asaas", async () => {
    m.carregarEmpresa.mockResolvedValue({ ...empresa, assinatura_status: "cancelada" });
    expect((await chamar("cancelar")).statusCode).toBe(400);

    m.carregarEmpresa.mockResolvedValue({ ...empresa, asaas_subscription_id: null });
    expect((await chamar("cancelar")).statusCode).toBe(400);

    expect(m.asaas).not.toHaveBeenCalled();
  });

  it("só o admin cancela", async () => {
    m.requireAdmin.mockResolvedValue(null); // requireAdmin já respondeu 401/403
    await chamar("cancelar");
    expect(m.asaas).not.toHaveBeenCalled();
  });
});

describe("assinar de novo depois de cancelar", () => {
  it("a primeira fatura nova vence quando acaba o mês já pago", async () => {
    m.carregarEmpresa.mockResolvedValue({ ...empresa, assinatura_status: "cancelada" });
    m.asaasAtualizar.mockResolvedValue({});
    m.asaas.mockResolvedValue({ id: "sub_2" });
    m.reconciliar.mockImplementation(async (e: typeof empresa) => ({ ...e }));

    const r = await chamar("assinar", { cpfCnpj: "111.444.777-35", nome: "Acme" });

    expect(r.statusCode).toBe(200);
    expect(m.asaas).toHaveBeenCalledWith("POST", "/subscriptions", expect.objectContaining({ nextDueDate: "2027-01-20" }));
  });

  it("se outra aba assinou antes, apaga a assinatura repetida e devolve a que valeu", async () => {
    m.carregarEmpresa
      .mockResolvedValueOnce({ ...empresa, assinatura_status: "cancelada" })
      .mockResolvedValue({ ...empresa, asaas_subscription_id: "sub_outra", assinatura_status: "pendente" });
    m.asaasAtualizar.mockResolvedValue({});
    m.asaas.mockResolvedValue({ id: "sub_2" });
    m.gravou.mockReturnValue(false);
    m.reconciliar.mockImplementation(async (e: typeof empresa) => ({ ...e }));

    const r = await chamar("assinar", { cpfCnpj: "111.444.777-35", nome: "Acme" });

    expect(m.asaas).toHaveBeenCalledWith("DELETE", "/subscriptions/sub_2");
    expect(m.reconciliar).toHaveBeenCalledWith(expect.objectContaining({ asaas_subscription_id: "sub_outra" }));
    expect(r.statusCode).toBe(200);
  });
});
