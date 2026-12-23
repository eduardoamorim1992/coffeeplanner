import { supabase } from "@/lib/supabase";
import type { Mensalidade } from "../../api/_lib/pricing";

export {
  CARENCIA_DIAS,
  PRECOS,
  TESTE_GRATIS_DIAS,
  calcularMensalidade,
  descreverMensalidade,
  formatarReais,
  acrescimoAoCadastrar,
} from "../../api/_lib/pricing";
export { documentoValido, formatarDocumento, limparDocumento } from "../../api/_lib/documento";

export type AssinaturaStatus = "pendente" | "ativa" | "atrasada" | "cancelada";

/** Resposta de GET /api/billing?acao=status. */
export type BillingStatus = {
  configurado: boolean;
  isAdmin: boolean;
  empresa: string;
  plano: string;
  trialEndsAt: string | null;
  pagoAte: string | null;
  assinaturaStatus: AssinaturaStatus | null;
  temAssinatura: boolean;
  isenta: boolean;
  pessoas: number;
  mensalidade: Mensalidade;
  valorAssinatura: number | null;
  linkPagamento: string | null;
  aviso: string | null;
};

async function call<T>(acao: string, init?: { method?: "GET" | "POST"; body?: unknown }): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(`/api/billing?acao=${acao}`, {
      method: init?.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    throw new Error("Sem conexão com o servidor. Confira a internet e tente de novo.");
  }
  const payload = (await res.json().catch(() => null)) as ({ error?: string } & T) | null;
  if (!res.ok || !payload) {
    throw new Error(
      payload?.error ||
        (res.status === 404 || res.status >= 500
          ? "O servidor de cobrança não respondeu. Tente de novo em instantes."
          : "Não foi possível concluir.")
    );
  }
  return payload as T;
}

export function fetchBillingStatus(): Promise<BillingStatus> {
  return call<BillingStatus>("status");
}

/** Cria a assinatura no Asaas (só o admin). Devolve a situação nova, com o link da fatura. */
export function startSubscription(cpfCnpj: string, nome?: string): Promise<BillingStatus> {
  return call<BillingStatus>("assinar", { method: "POST", body: { cpfCnpj, nome } });
}

/**
 * Cancela a assinatura no Asaas (só o admin): as faturas em aberto somem e não
 * vem fatura nova. Devolve a situação nova.
 */
export function cancelSubscription(): Promise<BillingStatus> {
  return call<BillingStatus>("cancelar", { method: "POST" });
}

/** Até quando o acesso segue liberado (fim do teste ou do mês pago, o que vier depois); null se já acabou. */
export function acessoLiberadoAte(
  s: Pick<BillingStatus, "pagoAte" | "trialEndsAt">,
  now: Date = new Date()
): string | null {
  let melhor: { iso: string; t: number } | null = null;
  for (const iso of [s.pagoAte, s.trialEndsAt]) {
    if (!iso) continue;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t) || t <= now.getTime()) continue;
    if (!melhor || t > melhor.t) melhor = { iso, t };
  }
  return melhor?.iso ?? null;
}

export type Tone = "success" | "warning" | "danger" | "neutral";

/** Selo da situação da assinatura. */
export function billingBadge(
  s: Pick<BillingStatus, "isenta" | "temAssinatura" | "assinaturaStatus" | "trialEndsAt">,
  now: Date = new Date()
): { label: string; tone: Tone } {
  if (s.isenta) return { label: "Sem mensalidade", tone: "success" };
  if (s.temAssinatura && s.assinaturaStatus) {
    if (s.assinaturaStatus === "ativa") return { label: "Assinatura ativa", tone: "success" };
    if (s.assinaturaStatus === "pendente") return { label: "Aguardando pagamento", tone: "warning" };
    if (s.assinaturaStatus === "atrasada") return { label: "Pagamento atrasado", tone: "danger" };
    return { label: "Assinatura cancelada", tone: "danger" };
  }
  const fim = s.trialEndsAt ? new Date(s.trialEndsAt).getTime() : NaN;
  if (!Number.isNaN(fim) && fim > now.getTime()) {
    const dias = Math.max(1, Math.ceil((fim - now.getTime()) / 86_400_000));
    return { label: `Teste grátis · ${dias} dia${dias === 1 ? "" : "s"}`, tone: dias <= 3 ? "warning" : "neutral" };
  }
  return { label: "Teste encerrado", tone: "danger" };
}

/** "20/12/2026" (vazio se a data não for válida). */
export function formatDia(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
