import crypto from "node:crypto";
import { requireAdmin, requireUser } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { queryParam, type ApiRequest, type ApiResponse } from "./_lib/http.js";
import { AsaasError, asaas, asaasAtualizar, asaasConfigurado, type AsaasAssinatura, type AsaasPagamento } from "./_lib/asaas.js";
import {
  carregarEmpresa,
  contarPessoas,
  empresaDoAsaas,
  reconciliar,
  sincronizarValor,
  sincronizarValorSemFalhar,
  type EmpresaCobranca,
} from "./_lib/billing.js";
import { calcularMensalidade, primeiroVencimento } from "./_lib/pricing.js";
import { documentoValido, limparDocumento } from "./_lib/documento.js";

/**
 * Assinatura da empresa no Asaas (uma função só, para caber no limite da Vercel):
 *   GET  /api/billing?acao=status    situação, mensalidade e fatura em aberto
 *   POST /api/billing?acao=assinar   { cpfCnpj, nome? } cria a assinatura (admin)
 *   POST /api/billing?acao=cancelar  cancela a assinatura (admin)
 *   POST /api/billing?acao=webhook   eventos do Asaas
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  const acao = queryParam(req.query?.acao) || "status";
  try {
    if (acao === "webhook" && req.method === "POST") return await webhook(req, res);
    if (acao === "status" && req.method === "GET") return await status(req, res);
    if (acao === "assinar" && req.method === "POST") return await assinar(req, res);
    if (acao === "cancelar" && req.method === "POST") return await cancelar(req, res);
    return res.status(404).json({ error: "Ação desconhecida." });
  } catch (e) {
    if (e instanceof AsaasError) {
      console.error("cobrança: asaas", e.status, e.message);
      return res.status(502).json({ error: `O Asaas recusou a operação: ${e.message}` });
    }
    console.error("cobrança", e);
    return res.status(500).json({ error: "Não foi possível concluir. Tente de novo em instantes." });
  }
}

function resposta(empresa: EmpresaCobranca, pessoas: number, isAdmin: boolean, aviso: string | null) {
  return {
    configurado: asaasConfigurado(),
    isAdmin,
    empresa: empresa.nome,
    plano: empresa.plano,
    trialEndsAt: empresa.trial_ends_at,
    pagoAte: empresa.pago_ate,
    assinaturaStatus: empresa.assinatura_status,
    temAssinatura: Boolean(empresa.asaas_subscription_id),
    isenta: empresa.plano === "cliente" && !empresa.asaas_subscription_id,
    pessoas,
    mensalidade: calcularMensalidade(pessoas),
    valorAssinatura: empresa.assinatura_valor == null ? null : Number(empresa.assinatura_valor),
    linkPagamento: isAdmin ? empresa.cobranca_link : null,
    aviso,
  };
}

async function status(req: ApiRequest, res: ApiResponse) {
  const user = await requireUser(req);
  if (!user) return res.status(401).json({ error: "Não autenticado." });
  if (!user.organizationId) return res.status(403).json({ error: "Sua conta não está ligada a nenhuma empresa." });

  let empresa = await carregarEmpresa(user.organizationId);
  if (!empresa) return res.status(404).json({ error: "Empresa não encontrada." });

  const isAdmin = user.role === "admin";
  let aviso: string | null = null;
  // O admin vê sempre o que está no Asaas (corrige qualquer aviso perdido).
  if (isAdmin && empresa.asaas_subscription_id && asaasConfigurado()) {
    try {
      await sincronizarValor(empresa.id);
      empresa = await reconciliar((await carregarEmpresa(empresa.id)) ?? empresa);
    } catch (e) {
      console.error("cobrança: status", e);
      aviso = "Não foi possível consultar o Asaas agora. Os dados podem estar desatualizados.";
    }
  }

  const pessoas = await contarPessoas(empresa.id);
  return res.status(200).json(resposta(empresa, pessoas, isAdmin, aviso));
}

async function assinar(req: ApiRequest, res: ApiResponse) {
  const user = await requireAdmin(req, res);
  if (!user) return;
  if (!user.organizationId) return res.status(403).json({ error: "Sua conta não está ligada a nenhuma empresa." });
  if (!asaasConfigurado()) {
    return res.status(503).json({ error: "O pagamento online ainda não está disponível. Fale com a equipe Coffe Planner." });
  }

  const documento = limparDocumento(String(req.body?.cpfCnpj || ""));
  if (!documentoValido(documento)) return res.status(400).json({ error: "Informe um CPF ou CNPJ válido." });

  let empresa = await carregarEmpresa(user.organizationId);
  if (!empresa) return res.status(404).json({ error: "Empresa não encontrada." });
  if (empresa.plano === "cliente" && !empresa.asaas_subscription_id) {
    return res.status(400).json({ error: "Sua empresa não paga mensalidade." });
  }

  // Já existe assinatura em andamento: devolve a fatura em aberto.
  if (empresa.asaas_subscription_id && empresa.assinatura_status !== "cancelada") {
    empresa = await reconciliar(empresa);
    if (empresa.assinatura_status !== "cancelada") {
      const pessoas = await contarPessoas(empresa.id);
      return res.status(200).json(resposta(empresa, pessoas, true, null));
    }
  }

  const nomeCobranca = String(req.body?.nome || "").trim().slice(0, 120) || empresa.nome;
  const pessoas = await contarPessoas(empresa.id);
  const { valor } = calcularMensalidade(pessoas);
  const admin = getSupabaseAdmin();

  let clienteId = empresa.asaas_customer_id;
  if (clienteId) {
    await asaasAtualizar(`/customers/${encodeURIComponent(clienteId)}`, { name: nomeCobranca, cpfCnpj: documento });
  } else {
    const cliente = await asaas<{ id: string }>("POST", "/customers", {
      name: nomeCobranca,
      cpfCnpj: documento,
      email: user.email ?? undefined,
      externalReference: empresa.id,
    });
    // Dois pedidos ao mesmo tempo (duas abas, dois admins): vale o cliente que gravou primeiro.
    const { data, error } = await admin
      .from("organizations")
      .update({ asaas_customer_id: cliente.id })
      .eq("id", empresa.id)
      .is("asaas_customer_id", null)
      .select("id");
    if (error) throw error;
    clienteId = data?.length ? cliente.id : ((await carregarEmpresa(empresa.id))?.asaas_customer_id ?? cliente.id);
  }

  const assinatura = await asaas<AsaasAssinatura>("POST", "/subscriptions", {
    customer: clienteId,
    billingType: "UNDEFINED", // a empresa escolhe: Pix, boleto ou cartão
    value: valor,
    // Quem cancelou e volta não paga de novo o tempo que ainda está pago.
    nextDueDate: primeiroVencimento(empresa.trial_ends_at, new Date(), empresa.pago_ate),
    cycle: "MONTHLY",
    description: `Coffe Planner: assinatura mensal (${empresa.nome})`,
    externalReference: empresa.id,
  });

  // Só grava se ninguém assinou enquanto isso: a empresa nunca fica com duas assinaturas cobrando.
  const anterior = empresa.asaas_subscription_id;
  const gravar = admin
    .from("organizations")
    .update({
      asaas_subscription_id: assinatura.id,
      assinatura_status: "pendente",
      assinatura_valor: valor,
      cobranca_link: null,
      cobranca_atualizada_em: new Date().toISOString(),
    })
    .eq("id", empresa.id);
  const { data: gravadas, error } = await (
    anterior ? gravar.eq("asaas_subscription_id", anterior) : gravar.is("asaas_subscription_id", null)
  ).select("id");
  if (error || !gravadas?.length) {
    await asaas("DELETE", `/subscriptions/${encodeURIComponent(assinatura.id)}`).catch((e: unknown) => {
      console.error("cobrança: assinatura repetida ficou no Asaas, apague à mão", assinatura.id, e);
    });
    if (error) throw error;
    const atual = await carregarEmpresa(empresa.id);
    if (!atual) return res.status(404).json({ error: "Empresa não encontrada." });
    return res.status(200).json(resposta(await reconciliar(atual), pessoas, true, null));
  }

  empresa = await reconciliar({
    ...empresa,
    asaas_customer_id: clienteId,
    asaas_subscription_id: assinatura.id,
    assinatura_status: "pendente",
  });
  return res.status(200).json(resposta(empresa, pessoas, true, null));
}

/**
 * Cancela a assinatura (só o admin). O Asaas apaga a assinatura e as faturas em
 * aberto; as pagas continuam valendo. O acesso segue até o fim do que já foi
 * pago (ou do teste) e depois bloqueia. Para voltar, é só assinar de novo.
 */
async function cancelar(req: ApiRequest, res: ApiResponse) {
  const user = await requireAdmin(req, res);
  if (!user) return;
  if (!user.organizationId) return res.status(403).json({ error: "Sua conta não está ligada a nenhuma empresa." });
  if (!asaasConfigurado()) {
    return res.status(503).json({ error: "A cobrança online não está disponível agora. Fale com a equipe Coffe Planner." });
  }

  let empresa = await carregarEmpresa(user.organizationId);
  if (!empresa) return res.status(404).json({ error: "Empresa não encontrada." });
  const assinaturaId = empresa.asaas_subscription_id;
  if (!assinaturaId || empresa.assinatura_status === "cancelada") {
    return res.status(400).json({ error: "Não há assinatura ativa para cancelar." });
  }

  try {
    await asaas("DELETE", `/subscriptions/${encodeURIComponent(assinaturaId)}`);
  } catch (e) {
    // Já não existe no Asaas: só falta o banco saber.
    if (!(e instanceof AsaasError && e.status === 404)) throw e;
  }
  console.info("cobrança: assinatura cancelada pelo admin", empresa.id);

  empresa = await reconciliar(empresa);
  if (empresa.assinatura_status !== "cancelada") {
    // O Asaas já confirmou a exclusão: não depende da consulta refletir na hora.
    const mudancas = { assinatura_status: "cancelada", cobranca_link: null };
    const { error } = await getSupabaseAdmin().from("organizations").update(mudancas).eq("id", empresa.id);
    if (error) throw error;
    empresa = { ...empresa, ...mudancas };
  }

  const pessoas = await contarPessoas(empresa.id);
  return res.status(200).json(resposta(empresa, pessoas, true, null));
}

function header(req: ApiRequest, nome: string): string {
  const v = req.headers?.[nome] ?? req.headers?.[nome.toLowerCase()];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

function iguais(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Eventos do Asaas. O corpo só serve para achar a empresa: a situação é sempre
 * lida de novo na API do Asaas (com a nossa chave), então um aviso falso não
 * libera acesso. Se ASAAS_WEBHOOK_TOKEN estiver definido, o cabeçalho
 * asaas-access-token precisa bater com ele.
 */
async function webhook(req: ApiRequest, res: ApiResponse) {
  const esperado = process.env.ASAAS_WEBHOOK_TOKEN?.trim();
  if (esperado && !iguais(header(req, "asaas-access-token"), esperado)) {
    return res.status(401).json({ error: "Token inválido." });
  }

  const corpo = (req.body ?? {}) as Record<string, unknown>;
  const evento = String(corpo.event || "");
  const pagamento = (corpo.payment ?? null) as Partial<AsaasPagamento> | null;
  const assinatura = (corpo.subscription ?? null) as Partial<AsaasAssinatura> | null;

  try {
    const empresa = await empresaDoAsaas({
      subscription: pagamento?.subscription ?? assinatura?.id ?? null,
      customer: pagamento?.customer ?? assinatura?.customer ?? null,
      externalReference: pagamento?.externalReference ?? assinatura?.externalReference ?? null,
    });
    if (empresa?.asaas_subscription_id) {
      await reconciliar(empresa);
      // Fatura nova do mês: confere se o número de pessoas mudou.
      if (evento === "PAYMENT_CREATED") await sincronizarValorSemFalhar(empresa.id);
    }
  } catch (e) {
    // Responde 200 mesmo assim: o Asaas pausa a fila depois de muitas falhas,
    // e a próxima consulta do admin (ou o próximo evento) corrige a situação.
    console.error("cobrança: webhook", evento, e);
  }
  return res.status(200).json({ ok: true });
}
