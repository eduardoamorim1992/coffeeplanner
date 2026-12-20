import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { CreditCard, ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, inputClass } from "@/components/ui/Modal";
import { refreshOrgContext } from "@/lib/organization";
import {
  PRECOS,
  billingBadge,
  descreverMensalidade,
  documentoValido,
  fetchBillingStatus,
  formatDia,
  formatarDocumento,
  formatarReais,
  startSubscription,
  type BillingStatus,
  type Tone,
} from "@/lib/billing";

const TONE_CLASS: Record<Tone, string> = {
  success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warning: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  danger: "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300",
  neutral: "border-border bg-muted text-muted-foreground",
};

export function StatusBadge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASS[tone]}`}>
      {label}
    </span>
  );
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm first:pt-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium tabular-nums">{children}</span>
    </div>
  );
}

/** Abre a fatura do Asaas numa aba nova (o link é sempre do domínio do Asaas). */
export function PayLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary/90"
    >
      <CreditCard className="h-4 w-4" aria-hidden />
      {children}
      <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden />
    </a>
  );
}

/** Configurações → Plano: situação da assinatura, mensalidade e pagamento. */
export function BillingSettings() {
  const [status, setStatus] = useState<BillingStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (silencioso = false) => {
    if (!silencioso) setLoading(true);
    try {
      const s = await fetchBillingStatus();
      setStatus(s);
      setError("");
      return s;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar a assinatura.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !status) {
    return (
      <Card title="Plano e pagamento">
        <div className="space-y-3">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-16 w-full" />
        </div>
      </Card>
    );
  }

  if (!status) {
    return (
      <Card title="Plano e pagamento">
        <p className="text-sm text-muted-foreground">{error || "Não foi possível carregar a assinatura."}</p>
        <ActionButton className="mt-3" icon={<RefreshCw aria-hidden />} onClick={() => void load()}>
          Tentar de novo
        </ActionButton>
      </Card>
    );
  }

  const badge = billingBadge(status);
  const m = status.mensalidade;
  const precisaAssinar = status.isAdmin && !status.isenta && (!status.temAssinatura || status.assinaturaStatus === "cancelada");

  return (
    <>
      <Card title="Sua assinatura" actions={<StatusBadge {...badge} />}>
        {status.aviso ? <p className="mb-3 text-xs text-amber-700 dark:text-amber-300">{status.aviso}</p> : null}
        <div className="divide-y divide-border">
          <Row label="Empresa">{status.empresa}</Row>
          <Row label="Pessoas ativas">{status.pessoas}</Row>
          {status.isenta ? (
            <Row label="Mensalidade">Sem cobrança</Row>
          ) : (
            <>
              <Row label="Mensalidade">{formatarReais(m.valor)} por mês</Row>
              <Row label="Cálculo">
                <span className="font-normal text-muted-foreground">{descreverMensalidade(m)}</span>
              </Row>
            </>
          )}
          {!status.temAssinatura && status.trialEndsAt && !status.isenta ? (
            <Row label="Teste grátis até">{formatDia(status.trialEndsAt)}</Row>
          ) : null}
          {status.pagoAte ? <Row label="Acesso pago até">{formatDia(status.pagoAte)}</Row> : null}
        </div>
      </Card>

      {status.isAdmin && !status.isenta ? (
        <Card title="Pagamento" description="Pix, boleto ou cartão. A cobrança é feita pelo Asaas.">
          {!status.configurado ? (
            <p className="text-sm text-muted-foreground">
              O pagamento online está sendo configurado. Enquanto isso, fale com a equipe Coffe Planner para ativar a assinatura.
            </p>
          ) : precisaAssinar ? (
            <CheckoutForm
              empresa={status.empresa}
              onDone={(s) => {
                setStatus(s);
                void refreshOrgContext();
              }}
            />
          ) : status.linkPagamento ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {status.assinaturaStatus === "atrasada"
                  ? "Há uma fatura vencida. Pague para não perder o acesso."
                  : "A fatura está aberta. Escolha Pix, boleto ou cartão na página de pagamento."}
              </p>
              <div className="flex flex-wrap gap-2">
                <PayLink href={status.linkPagamento}>Pagar agora</PayLink>
                <CheckAgain onChecked={setStatus} load={load} />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden />
                Tudo pago. A próxima fatura chega por e-mail antes do vencimento.
              </p>
              <CheckAgain onChecked={setStatus} load={load} />
            </div>
          )}
        </Card>
      ) : null}

      {!status.isAdmin && !status.isenta ? (
        <Card title="Pagamento">
          <p className="text-sm text-muted-foreground">Quem cuida da assinatura é o administrador da sua empresa.</p>
        </Card>
      ) : null}

      {!status.isenta ? (
        <Card title="Como a mensalidade é calculada">
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-4">
              <span>Individual (1 pessoa)</span>
              <span className="font-medium tabular-nums">{formatarReais(PRECOS.individual)}/mês</span>
            </li>
            <li className="flex justify-between gap-4">
              <span>Equipe (gestor + até {PRECOS.incluidasNaEquipe - 1} colaboradores)</span>
              <span className="font-medium tabular-nums">{formatarReais(PRECOS.equipe)}/mês</span>
            </li>
            <li className="flex justify-between gap-4">
              <span>Cada colaborador a mais</span>
              <span className="font-medium tabular-nums">+ {formatarReais(PRECOS.porPessoaExtra)}/mês</span>
            </li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            O valor acompanha o número de pessoas ativas: ao cadastrar ou excluir alguém, a próxima fatura já vem ajustada.
          </p>
        </Card>
      ) : null}
    </>
  );
}

function CheckAgain({
  onChecked,
  load,
}: {
  onChecked: (s: BillingStatus) => void;
  load: (silencioso?: boolean) => Promise<BillingStatus | null>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <ActionButton
      icon={<RefreshCw aria-hidden />}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const s = await load(true);
        setBusy(false);
        if (!s) return;
        onChecked(s);
        await refreshOrgContext();
        toast.success(s.assinaturaStatus === "ativa" ? "Pagamento confirmado." : "Situação atualizada.");
      }}
    >
      Já paguei: atualizar
    </ActionButton>
  );
}

/** Formulário para assinar: nome na fatura e CPF/CNPJ. */
export function CheckoutForm({ empresa, onDone }: { empresa: string; onDone: (s: BillingStatus) => void }) {
  const [nome, setNome] = useState(empresa);
  const [documento, setDocumento] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!documentoValido(documento)) {
      setError("Confira o CPF ou CNPJ.");
      return;
    }
    setBusy(true);
    try {
      const s = await startSubscription(documento, nome.trim());
      onDone(s);
      toast.success(s.linkPagamento ? "Assinatura criada. Abra a página de pagamento." : "Assinatura criada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a assinatura.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-3 sm:grid-cols-2" noValidate>
      <Field label="Nome na fatura" htmlFor="cob-nome" hint="Razão social ou seu nome.">
        <input id="cob-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} className={inputClass} />
      </Field>
      <Field label="CPF ou CNPJ" htmlFor="cob-doc" hint="Exigido pelo Asaas para emitir a cobrança.">
        <input
          id="cob-doc"
          inputMode="text"
          autoComplete="off"
          value={documento}
          onChange={(e) => setDocumento(formatarDocumento(e.target.value))}
          placeholder="000.000.000-00"
          className={inputClass}
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400 sm:col-span-2">
          {error}
        </p>
      ) : null}
      <div className="sm:col-span-2">
        <ActionButton type="submit" variant="primary" icon={<CreditCard aria-hidden />} disabled={busy}>
          {busy ? "Criando assinatura…" : "Assinar e gerar a fatura"}
        </ActionButton>
      </div>
    </form>
  );
}
