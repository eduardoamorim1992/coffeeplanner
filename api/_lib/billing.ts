import { getSupabaseAdmin } from "./supabaseAdmin.js";
import {
  AsaasError,
  asaas,
  asaasAtualizar,
  asaasConfigurado,
  listarMensalidadesDoCliente,
  listarPagamentosDaAssinatura,
  type AsaasAssinatura,
} from "./asaas.js";
import { billingAccess, calcularMensalidade, resumirPagamentos } from "./pricing.js";

/** Empresa com os campos de cobrança (tabela organizations). */
export type EmpresaCobranca = {
  id: string;
  nome: string;
  status: string;
  plano: string;
  trial_ends_at: string | null;
  asaas_customer_id: string | null;
  asaas_subscription_id: string | null;
  assinatura_status: string | null;
  assinatura_valor: number | string | null;
  pago_ate: string | null;
  cobranca_link: string | null;
};

const COLUNAS =
  "id, nome, status, plano, trial_ends_at, asaas_customer_id, asaas_subscription_id, assinatura_status, assinatura_valor, pago_ate, cobranca_link";

export async function carregarEmpresa(orgId: string): Promise<EmpresaCobranca | null> {
  const { data, error } = await getSupabaseAdmin().from("organizations").select(COLUNAS).eq("id", orgId).maybeSingle();
  if (error) throw error;
  return (data as EmpresaCobranca | null) ?? null;
}

/** Acha a empresa de um evento do Asaas: pela assinatura, pelo cliente ou pela referência. */
export async function empresaDoAsaas(ref: {
  subscription?: string | null;
  customer?: string | null;
  externalReference?: string | null;
}): Promise<EmpresaCobranca | null> {
  const admin = getSupabaseAdmin();
  if (ref.subscription) {
    const { data } = await admin.from("organizations").select(COLUNAS).eq("asaas_subscription_id", ref.subscription).maybeSingle();
    if (data) return data as EmpresaCobranca;
  }
  if (ref.customer) {
    const { data } = await admin.from("organizations").select(COLUNAS).eq("asaas_customer_id", ref.customer).limit(1).maybeSingle();
    if (data) return data as EmpresaCobranca;
  }
  if (ref.externalReference && /^[0-9a-f-]{36}$/i.test(ref.externalReference)) {
    return carregarEmpresa(ref.externalReference);
  }
  return null;
}

/** Teste encerrado ou mensalidade vencida: a empresa só volta a cadastrar pessoas depois de pagar. */
export async function assinaturaBloqueada(orgId: string): Promise<boolean> {
  const empresa = await carregarEmpresa(orgId);
  if (!empresa) return false;
  return (
    billingAccess({
      plano: empresa.plano,
      trialEndsAt: empresa.trial_ends_at,
      pagoAte: empresa.pago_ate,
      temAssinatura: Boolean(empresa.asaas_subscription_id),
    }) === "bloqueada"
  );
}

/**
 * Pessoas que contam na mensalidade: as aprovadas (quem aguarda aprovação não
 * conta). O admin entra no sistema mesmo sem aprovação, então conta sempre.
 */
export async function contarPessoas(orgId: string): Promise<number> {
  const { count, error } = await getSupabaseAdmin()
    .from("users")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .or("aprovado.is.null,aprovado.eq.true,role.eq.admin");
  if (error) throw error;
  return count ?? 0;
}

/** Recalcula a mensalidade e, se mudou, atualiza a assinatura no Asaas (e as faturas em aberto). */
export async function sincronizarValor(orgId: string): Promise<{ valor: number; pessoas: number; atualizado: boolean }> {
  const [empresa, pessoas] = await Promise.all([carregarEmpresa(orgId), contarPessoas(orgId)]);
  const { valor } = calcularMensalidade(pessoas);
  if (!empresa?.asaas_subscription_id || empresa.assinatura_status === "cancelada" || !asaasConfigurado()) {
    return { valor, pessoas, atualizado: false };
  }
  if (Number(empresa.assinatura_valor) === valor) return { valor, pessoas, atualizado: false };

  await asaasAtualizar(`/subscriptions/${encodeURIComponent(empresa.asaas_subscription_id)}`, {
    value: valor,
    updatePendingPayments: true,
  });
  const { error } = await getSupabaseAdmin()
    .from("organizations")
    .update({ assinatura_valor: valor, cobranca_atualizada_em: new Date().toISOString() })
    .eq("id", orgId);
  if (error) throw error;
  return { valor, pessoas, atualizado: true };
}

/** Igual a sincronizarValor, mas nunca falha (roda depois de cadastrar ou excluir pessoas). */
export async function sincronizarValorSemFalhar(orgId: string | null | undefined): Promise<void> {
  if (!orgId) return;
  try {
    await sincronizarValor(orgId);
  } catch (e) {
    console.error("cobrança: sincronizar valor", e);
  }
}

/**
 * Traz para o banco o que está no Asaas: situação da assinatura, até quando
 * está pago e a fatura em aberto. Pode rodar quantas vezes for preciso.
 */
export async function reconciliar(empresa: EmpresaCobranca): Promise<EmpresaCobranca> {
  if (!empresa.asaas_subscription_id || !asaasConfigurado()) return empresa;
  const id = empresa.asaas_subscription_id;

  const [assinatura, pagamentos, mensalidades] = await Promise.all([
    asaas<AsaasAssinatura>("GET", `/subscriptions/${encodeURIComponent(id)}`).catch((e: unknown) => {
      if (e instanceof AsaasError && e.status === 404) return { id, deleted: true } as AsaasAssinatura;
      throw e;
    }),
    listarPagamentosDaAssinatura(id),
    empresa.asaas_customer_id ? listarMensalidadesDoCliente(empresa.asaas_customer_id) : [],
  ]);

  const resumo = resumirPagamentos(pagamentos);
  // Quem cancelou e assinou de novo continua com o mês que pagou na assinatura anterior.
  const { pagoAte, algumPago } = resumirPagamentos([...mensalidades, ...pagamentos]);
  const cancelada = assinatura.deleted === true || assinatura.status === "INACTIVE" || assinatura.status === "EXPIRED";
  const mudancas: Partial<EmpresaCobranca> & { cobranca_atualizada_em: string } = {
    assinatura_status: cancelada ? "cancelada" : resumo.status,
    pago_ate: pagoAte,
    cobranca_link: cancelada ? null : resumo.link,
    cobranca_atualizada_em: new Date().toISOString(),
  };
  if (algumPago) mudancas.plano = "cliente";
  if (typeof assinatura.value === "number") mudancas.assinatura_valor = assinatura.value;

  const { error } = await getSupabaseAdmin().from("organizations").update(mudancas).eq("id", empresa.id);
  if (error) throw error;
  return { ...empresa, ...mudancas };
}
