import { beforeEach, describe, expect, it, vi } from "vitest";

/* reconciliar: o que está pago vem de todas as assinaturas que a empresa já teve. */

const m = vi.hoisted(() => ({ asaas: vi.fn(), update: vi.fn() }));

vi.mock("../../api/_lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      update: (v: unknown) => {
        m.update(v);
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));
vi.mock("../../api/_lib/asaas", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../api/_lib/asaas")>();
  return {
    ...real,
    asaas: m.asaas,
    asaasConfigurado: () => true,
    listarPagamentosDaAssinatura: async (id: string) => m.asaas("pagamentos", id),
    listarMensalidadesDoCliente: async (id: string) => m.asaas("cliente", id),
  };
});

import { reconciliar, type EmpresaCobranca } from "../../api/_lib/billing";

const empresa: EmpresaCobranca = {
  id: "org-1",
  nome: "Acme",
  status: "ativa",
  plano: "cliente",
  trial_ends_at: "2026-11-01T12:00:00Z",
  asaas_customer_id: "cus_1",
  asaas_subscription_id: "sub_2",
  assinatura_status: "pendente",
  assinatura_valor: 50,
  pago_ate: "2027-01-25T23:59:59-03:00",
  cobranca_link: null,
};
const nova = { status: "PENDING", dueDate: "2027-01-20", invoiceUrl: "https://fatura/nova" };

function responder(antiga: { status: string; dueDate: string }) {
  m.asaas.mockImplementation(async (o: string) => {
    if (o === "pagamentos") return [nova];
    if (o === "cliente") return [antiga, nova];
    return { id: "sub_2", status: "ACTIVE", value: 50 };
  });
}

beforeEach(() => {
  m.asaas.mockReset();
  m.update.mockReset();
});

describe("reconciliar depois de cancelar e assinar de novo", () => {
  it("mantém o mês pago na assinatura anterior, com a fatura nova em aberto", async () => {
    responder({ status: "RECEIVED", dueDate: "2026-12-20" });
    expect(await reconciliar(empresa)).toMatchObject({
      pago_ate: "2027-01-25T23:59:59-03:00",
      assinatura_status: "pendente",
      cobranca_link: "https://fatura/nova",
    });
  });

  it("se o pagamento anterior foi estornado, não sobra acesso pago", async () => {
    responder({ status: "REFUNDED", dueDate: "2026-12-20" });
    expect((await reconciliar(empresa)).pago_ate).toBeNull();
  });
});
