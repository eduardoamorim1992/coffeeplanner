import { Link } from "react-router-dom";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BadgeCheck, Building2, CreditCard, ExternalLink, FileText, LogOut, RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { signOutHere } from "@/lib/signOut";
import {
  AuthField,
  AuthLayout,
  AuthMessage,
  AuthSubmit,
  authFieldClass,
  type AuthFeature,
} from "@/components/auth/AuthLayout";
import { billingAccess, refreshOrgContext } from "@/lib/organization";
import { usePageTitle } from "@/hooks/usePageTitle";
import {
  PRECOS,
  descreverMensalidade,
  documentoValido,
  fetchBillingStatus,
  formatarDocumento,
  formatarReais,
  startSubscription,
  type BillingStatus,
} from "@/lib/billing";

const FEATURES: readonly AuthFeature[] = [
  { icon: ShieldCheck, title: "Nada foi apagado", text: "Atividades, metas e histórico continuam guardados." },
  { icon: CreditCard, title: "Pix, boleto ou cartão", text: "Você escolhe na página de pagamento do Asaas." },
  { icon: Sparkles, title: "Volta na hora", text: "Assim que o pagamento é confirmado, todos voltam a entrar." },
];

async function signOut() {
  if (await signOutHere()) window.location.replace("/login");
}

/** Tela única quando o teste grátis acabou e a mensalidade não foi paga. */
export default function AssinaturaPendente() {
  usePageTitle("Assinatura");
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "info" | "success"; text: string } | null>(null);
  const [nome, setNome] = useState("");
  const [documento, setDocumento] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await fetchBillingStatus();
      setStatus(s);
      setNome((n) => n || s.empresa);
      return s;
    } catch (e) {
      setMessage({ kind: "error", text: e instanceof Error ? e.message : "Não foi possível carregar a assinatura." });
      return null;
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function verificar() {
    setChecking(true);
    setMessage(null);
    await load();
    const org = await refreshOrgContext();
    setChecking(false);
    if (org.status === "ready" && billingAccess(org.context?.organization) === "ok") {
      window.location.replace("/app");
      return;
    }
    setMessage({
      kind: "info",
      text: "O pagamento ainda não foi confirmado. Pix costuma cair em minutos; boleto, em até 3 dias úteis.",
    });
  }

  async function assinar(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!documentoValido(documento)) {
      setMessage({ kind: "error", text: "Confira o CPF ou CNPJ." });
      return;
    }
    setLoading(true);
    try {
      const s = await startSubscription(documento, nome.trim());
      setStatus(s);
      setMessage(
        s.linkPagamento
          ? { kind: "success", text: "Fatura gerada. Abra a página de pagamento abaixo." }
          : { kind: "info", text: "Assinatura criada. A fatura aparece aqui em instantes: clique em verificar." }
      );
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : "Não foi possível gerar a fatura." });
    } finally {
      setLoading(false);
    }
  }

  const m = status?.mensalidade;
  const podeAssinar = Boolean(status?.isAdmin && status.configurado && (!status.temAssinatura || status.assinaturaStatus === "cancelada"));

  return (
    <AuthLayout
      eyebrow="Assinatura"
      headline="Seu período de teste terminou."
      lead="Para continuar usando o Coffe Planner, ative a assinatura da sua empresa. Os dados ficam guardados enquanto isso."
      features={FEATURES}
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <BadgeCheck className="h-6 w-6" aria-hidden />
      </span>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">Ative a assinatura</h1>

      {!status ? (
        <p className="mt-2 text-sm text-zinc-400">{message ? "" : "Carregando…"}</p>
      ) : (
        <div className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-zinc-300">
          <div className="flex items-baseline justify-between gap-3">
            <span>{status.empresa}</span>
            <span className="text-lg font-semibold text-white">{m ? formatarReais(m.valor) : ""}/mês</span>
          </div>
          {m ? <p className="mt-1 text-xs text-zinc-400">{descreverMensalidade(m)}</p> : null}
          <p className="mt-2 text-xs text-zinc-400">
            Individual {formatarReais(PRECOS.individual)} · Equipe {formatarReais(PRECOS.equipe)} (gestor + {PRECOS.incluidasNaEquipe - 1}) · colaborador a
            mais {formatarReais(PRECOS.porPessoaExtra)}
          </p>
        </div>
      )}

      <div className="mt-5 space-y-4">
        {message ? <AuthMessage kind={message.kind}>{message.text}</AuthMessage> : null}

        {status && !status.isAdmin ? (
          <p className="text-sm leading-relaxed text-zinc-400">
            Quem ativa a assinatura é o administrador da sua empresa. Avise a ele; assim que o pagamento for confirmado, você volta a
            entrar normalmente.
          </p>
        ) : null}

        {status?.isAdmin && !status.configurado ? (
          <AuthMessage kind="info">
            O pagamento online está sendo configurado. Fale com a equipe Coffe Planner para ativar a sua empresa.
          </AuthMessage>
        ) : null}

        {podeAssinar ? (
          <form onSubmit={assinar} className="space-y-4" noValidate>
            <AuthField id="ap-nome" label="Nome na fatura" icon={Building2} hint="Razão social ou seu nome">
              <input id="ap-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} className={authFieldClass} />
            </AuthField>
            <AuthField id="ap-doc" label="CPF ou CNPJ" icon={FileText} hint="Exigido para emitir a cobrança">
              <input
                id="ap-doc"
                autoComplete="off"
                value={documento}
                onChange={(e) => setDocumento(formatarDocumento(e.target.value))}
                placeholder="000.000.000-00"
                className={authFieldClass}
              />
            </AuthField>
            <AuthSubmit loading={loading} loadingLabel="Gerando a fatura…">
              Gerar a fatura
            </AuthSubmit>
          </form>
        ) : null}

        {status?.isAdmin && status.linkPagamento ? (
          <a
            href={status.linkPagamento}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110"
          >
            <CreditCard size={16} aria-hidden /> Pagar agora <ExternalLink size={14} aria-hidden />
          </a>
        ) : null}

        <button
          type="button"
          onClick={() => void verificar()}
          disabled={checking}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/10 text-sm text-zinc-300 hover:bg-white/[0.04] disabled:opacity-60"
        >
          <RefreshCw size={15} className={checking ? "animate-spin" : ""} aria-hidden /> Já paguei: verificar
        </button>
        <button
          type="button"
          onClick={() => void signOut()}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
        >
          <LogOut size={16} aria-hidden /> Sair da conta
        </button>
        <p className="text-center text-xs text-zinc-400">
          Dúvida com o pagamento?{" "}
          <Link to="/contato" className="font-medium text-white hover:text-primary">
            Fale com a gente
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
