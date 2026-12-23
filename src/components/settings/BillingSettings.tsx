import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CreditCard, ExternalLink, Link2, Minus, Plus, RefreshCw, ShieldCheck, UserPlus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, inputClass } from "@/components/ui/Modal";
import { refreshOrgContext } from "@/lib/organization";
import { confirmAction } from "@/lib/uiStore";
import {
  PRECOS,
  acessoLiberadoAte,
  billingBadge,
  calcularMensalidade,
  cancelSubscription,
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
  const podeCancelar = status.temAssinatura && status.assinaturaStatus !== "cancelada";
  const acessoAte = formatDia(acessoLiberadoAte(status));
  const atualizar = (s: BillingStatus) => {
    setStatus(s);
    void refreshOrgContext();
  };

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
            <>
              {status.assinaturaStatus === "cancelada" ? (
                <p className="mb-4 text-sm text-muted-foreground">
                  Assinatura cancelada. {acessoAte ? `O acesso continua até ${acessoAte}. ` : ""}
                  Para continuar usando o Coffe Planner, assine de novo.
                </p>
              ) : null}
              <CheckoutForm empresa={status.empresa} onDone={atualizar} />
            </>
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
          {status.configurado && podeCancelar ? <CancelarAssinatura acessoAte={acessoAte} onDone={atualizar} /> : null}
        </Card>
      ) : null}

      {!status.isAdmin && !status.isenta ? (
        <Card title="Pagamento">
          <p className="text-sm text-muted-foreground">Quem cuida da assinatura é o administrador da sua empresa.</p>
        </Card>
      ) : null}

      {!status.isenta ? (
        <PlanosCard atual={m} pessoas={status.pessoas} isAdmin={status.isAdmin} temAssinatura={status.temAssinatura} />
      ) : null}
    </>
  );
}

const PLANOS = [
  { id: "individual", nome: "Individual", preco: PRECOS.individual, quem: "Só você" },
  { id: "equipe", nome: "Equipe", preco: PRECOS.equipe, quem: `Você + até ${PRECOS.incluidasNaEquipe - 1} colaboradores` },
] as const;

const SIMULAR_MAX = 200;

/**
 * Planos: não se escolhe nem se troca. O plano segue o número de pessoas ativas;
 * cadastrar ou excluir alguém já muda a mensalidade (no Asaas também).
 */
export function PlanosCard({
  atual,
  pessoas,
  isAdmin,
  temAssinatura,
}: {
  atual: BillingStatus["mensalidade"];
  pessoas: number;
  isAdmin: boolean;
  temAssinatura: boolean;
}) {
  const navigate = useNavigate();
  const [simular, setSimular] = useState(() => Math.min(SIMULAR_MAX, Math.max(1, pessoas)));
  const sim = calcularMensalidade(simular);
  const naFatura = temAssinatura ? ", já na fatura em aberto" : "";

  return (
    <Card
      title="Planos"
      description="Não precisa escolher nem trocar: o plano acompanha o número de pessoas ativas na empresa."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {PLANOS.map((p) => {
          const ativo = atual.plano === p.id;
          return (
            <div
              key={p.id}
              className={`rounded-lg border p-4 ${ativo ? "border-primary/60 bg-primary/5" : "border-border"}`}
              aria-current={ativo ? "true" : undefined}
              aria-label={`Plano ${p.nome}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{p.nome}</span>
                {ativo ? <StatusBadge label="Seu plano" tone="success" /> : null}
              </div>
              <p className="mt-2 text-2xl font-semibold tabular-nums">
                {formatarReais(p.preco)}
                <span className="text-sm font-normal text-muted-foreground">/mês</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">{p.quem}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Mais de {PRECOS.incluidasNaEquipe} pessoas: + {formatarReais(PRECOS.porPessoaExtra)}/mês por pessoa a mais.
      </p>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
        <div className="flex items-center gap-3">
          <span id="simular-label" className="text-sm text-muted-foreground">
            Simular com
          </span>
          <div className="flex items-center rounded-md border border-border bg-background" role="group" aria-labelledby="simular-label">
            <button
              type="button"
              aria-label="Uma pessoa a menos"
              disabled={simular <= 1}
              onClick={() => setSimular((n) => Math.max(1, n - 1))}
              className="flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden />
            </button>
            <span className="min-w-[6.5rem] text-center text-sm font-medium tabular-nums" aria-live="polite">
              {simular} {simular === 1 ? "pessoa" : "pessoas"}
            </span>
            <button
              type="button"
              aria-label="Uma pessoa a mais"
              disabled={simular >= SIMULAR_MAX}
              onClick={() => setSimular((n) => Math.min(SIMULAR_MAX, n + 1))}
              className="flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm font-semibold tabular-nums">{formatarReais(sim.valor)}/mês</p>
          <p className="text-xs text-muted-foreground">{descreverMensalidade(sim)}</p>
        </div>
      </div>

      {isAdmin ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <p className="max-w-md text-sm text-muted-foreground">
            {atual.plano === "individual"
              ? `Para usar com a equipe, cadastre o primeiro colaborador: a mensalidade passa sozinha para ${formatarReais(PRECOS.equipe)}${naFatura}.`
              : `Ao cadastrar ou excluir alguém, a mensalidade muda sozinha${naFatura}.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <ActionButton onClick={() => navigate("/configuracoes?aba=empresa")} icon={<Link2 aria-hidden />}>
              Convidar por link
            </ActionButton>
            <ActionButton variant="primary" onClick={() => navigate("/equipe?novo=1")} icon={<UserPlus aria-hidden />}>
              Cadastrar colaborador
            </ActionButton>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

/** Cancelar a assinatura: confirma, cancela no Asaas e mostra até quando o acesso segue. */
function CancelarAssinatura({ acessoAte, onDone }: { acessoAte: string; onDone: (s: BillingStatus) => void }) {
  const [busy, setBusy] = useState(false);

  async function cancelar() {
    const ok = await confirmAction({
      title: "Cancelar a assinatura?",
      description:
        "Nenhuma fatura nova será gerada e a fatura em aberto será removida. " +
        (acessoAte ? `O acesso continua até ${acessoAte}; depois disso, ` : "A partir de agora, ") +
        "o sistema fica bloqueado até alguém assinar de novo. Os dados da empresa continuam guardados.",
      confirmLabel: "Cancelar assinatura",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const s = await cancelSubscription();
      onDone(s);
      toast.success("Assinatura cancelada.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível cancelar a assinatura.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
      <p className="text-sm text-muted-foreground">Você pode cancelar quando quiser, sem multa.</p>
      <ActionButton size="sm" disabled={busy} onClick={() => void cancelar()}>
        {busy ? "Cancelando…" : "Cancelar assinatura"}
      </ActionButton>
    </div>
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
