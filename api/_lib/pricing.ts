/**
 * Preços e regras da assinatura. Arquivo sem dependências: usado pelo servidor
 * (cobrança no Asaas) e pelas telas. Para mudar um preço, mude só aqui.
 */
export const PRECOS = {
  /** Uma pessoa usando sozinha (R$ por mês). */
  individual: 30,
  /** Gestor com até 3 colaboradores (R$ por mês). */
  equipe: 50,
  /** Pessoas incluídas no plano Equipe: o gestor + 3 colaboradores. */
  incluidasNaEquipe: 4,
  /** Cada pessoa além das incluídas (R$ por mês). */
  porPessoaExtra: 10,
} as const;

/** Dias de folga depois do vencimento antes de bloquear o acesso. */
export const CARENCIA_DIAS = 5;

/**
 * Dias de teste grátis de uma empresa nova. Quem aplica é o banco
 * (organizations.trial_ends_at = now() + 14 days): se mudar aqui, mude lá também.
 */
export const TESTE_GRATIS_DIAS = 14;

export type Mensalidade = {
  plano: "individual" | "equipe";
  pessoas: number;
  extras: number;
  valor: number;
};

/** Mensalidade da empresa pelo número de pessoas ativas. */
export function calcularMensalidade(pessoas: number): Mensalidade {
  const n = Math.max(1, Math.floor(Number.isFinite(pessoas) ? pessoas : 1));
  if (n === 1) return { plano: "individual", pessoas: 1, extras: 0, valor: PRECOS.individual };
  const extras = Math.max(0, n - PRECOS.incluidasNaEquipe);
  return { plano: "equipe", pessoas: n, extras, valor: PRECOS.equipe + extras * PRECOS.porPessoaExtra };
}

/** Quanto a mensalidade sobe ao cadastrar mais uma pessoa. */
export function acrescimoAoCadastrar(pessoasAtuais: number): number {
  return calcularMensalidade(pessoasAtuais + 1).valor - calcularMensalidade(pessoasAtuais).valor;
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** "R$ 50,00" (com espaço comum, para caber em qualquer texto). */
export function formatarReais(valor: number): string {
  return BRL.format(valor).replace(/\u00a0/g, " ");
}

/** "Plano Equipe: 6 pessoas = R$ 50,00 + 2 × R$ 10,00". */
export function descreverMensalidade(m: Mensalidade): string {
  if (m.plano === "individual") return `Plano Individual: 1 pessoa = ${formatarReais(m.valor)}`;
  const base = `Plano Equipe: ${m.pessoas} pessoas = ${formatarReais(PRECOS.equipe)}`;
  return m.extras > 0 ? `${base} + ${m.extras} × ${formatarReais(PRECOS.porPessoaExtra)}` : base;
}

/* ------------------------------------------------------------------ */
/* Datas (sempre no fuso de São Paulo)                                  */
/* ------------------------------------------------------------------ */

const DIA_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** "AAAA-MM-DD" do dia em São Paulo. */
export function diaEmSaoPaulo(data: Date): string {
  return DIA_SP.format(data);
}

function partes(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function iso(y: number, mo: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Soma meses sem pular mês (31/01 + 1 mês = 28 ou 29/02). */
export function somarMeses(diaIso: string, meses: number): string {
  const p = partes(diaIso);
  if (!p) return diaIso;
  const [y, mo, d] = p;
  const total = y * 12 + (mo - 1) + meses;
  const ny = Math.floor(total / 12);
  const nmo = (total % 12) + 1;
  const ultimo = new Date(Date.UTC(ny, nmo, 0)).getUTCDate();
  return iso(ny, nmo, Math.min(d, ultimo));
}

export function somarDias(diaIso: string, dias: number): string {
  const p = partes(diaIso);
  if (!p) return diaIso;
  const t = Date.UTC(p[0], p[1] - 1, p[2]) + dias * 86_400_000;
  const dt = new Date(t);
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/**
 * Até quando o acesso fica liberado depois de pagar a mensalidade que vence em
 * `vencimento`: o mês seguinte inteiro mais a carência, até 23:59 de São Paulo.
 */
export function pagoAteDoVencimento(vencimento: string, carenciaDias: number = CARENCIA_DIAS): string | null {
  if (!partes(vencimento)) return null;
  return `${somarDias(somarMeses(vencimento, 1), carenciaDias)}T23:59:59-03:00`;
}

function diaDe(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : diaEmSaoPaulo(d);
}

/**
 * Primeiro vencimento ao assinar: hoje, ou mais tarde se a empresa ainda tem
 * dias liberados. Conta o fim do teste e, para quem cancelou e assina de novo,
 * o fim do mês já pago (o `pagoAte` sem a carência), para não cobrar duas vezes.
 */
export function primeiroVencimento(
  trialEndsAt: string | null | undefined,
  agora: Date = new Date(),
  pagoAte?: string | null
): string {
  const hoje = diaEmSaoPaulo(agora);
  const fimDoTeste = diaDe(trialEndsAt);
  const fimDoPago = diaDe(pagoAte);
  const candidatos = [fimDoTeste, fimDoPago ? somarDias(fimDoPago, -CARENCIA_DIAS) : null];
  return candidatos.reduce<string>((maior, dia) => (dia && dia > maior ? dia : maior), hoje);
}

/* ------------------------------------------------------------------ */
/* Cobranças de uma assinatura                                          */
/* ------------------------------------------------------------------ */

/** O que importa de uma cobrança do Asaas para decidir o acesso. */
export type PagamentoResumo = {
  status: string;
  dueDate: string;
  invoiceUrl?: string | null;
  deleted?: boolean;
};

const PAGOS = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);
const EM_ABERTO = new Set(["PENDING", "OVERDUE"]);

export type ResumoPagamentos = {
  /** Até quando o acesso está pago (null = nenhuma mensalidade paga). */
  pagoAte: string | null;
  /** Fatura em aberto mais antiga, para a empresa pagar. */
  link: string | null;
  status: "pendente" | "ativa" | "atrasada";
  algumPago: boolean;
};

/** Lê as cobranças de uma assinatura: até quando está pago e qual fatura falta pagar. */
export function resumirPagamentos(pagamentos: PagamentoResumo[]): ResumoPagamentos {
  const validos = pagamentos.filter((p) => !p.deleted && /^\d{4}-\d{2}-\d{2}/.test(p.dueDate || ""));
  const pagos = validos
    .filter((p) => PAGOS.has(p.status))
    .map((p) => p.dueDate.slice(0, 10))
    .sort();
  const abertos = validos
    .filter((p) => EM_ABERTO.has(p.status))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const ultimoPago = pagos.length ? pagos[pagos.length - 1] : null;
  const atrasada = abertos.some((p) => p.status === "OVERDUE");
  return {
    pagoAte: ultimoPago ? pagoAteDoVencimento(ultimoPago) : null,
    link: abertos[0]?.invoiceUrl || null,
    status: atrasada ? "atrasada" : ultimoPago ? "ativa" : "pendente",
    algumPago: Boolean(ultimoPago),
  };
}

/* ------------------------------------------------------------------ */
/* Acesso                                                               */
/* ------------------------------------------------------------------ */

/** O que importa da empresa para saber se o acesso está liberado. */
export type BillingInfo = {
  plano: string;
  trialEndsAt: string | null;
  pagoAte?: string | null;
  temAssinatura?: boolean;
};

/**
 * Acesso liberado pela assinatura?
 * - cliente sem assinatura no Asaas (cortesia ou cobrado por fora): sempre;
 * - no teste grátis ou com a mensalidade paga: sim;
 * - teste encerrado sem pagamento: bloqueado (os dados ficam guardados).
 */
export function billingAccess(
  org: BillingInfo | null | undefined,
  now: Date = new Date()
): "ok" | "bloqueada" {
  if (!org) return "ok";
  if (org.plano === "cliente" && !org.temAssinatura) return "ok";
  // Teste sem data de fim (definido à mão pelo dono da plataforma): não bloqueia.
  if (org.plano === "teste" && !org.trialEndsAt && !org.temAssinatura) return "ok";
  const t = now.getTime();
  const ate = (iso: string | null | undefined) => {
    if (!iso) return false;
    const v = new Date(iso).getTime();
    return !Number.isNaN(v) && v > t;
  };
  // O teste vale o último dia inteiro, que é também o vencimento da primeira fatura.
  const ultimoDia = diaDe(org.trialEndsAt);
  const emTeste = ultimoDia !== null && ultimoDia >= diaEmSaoPaulo(now);
  return emTeste || ate(org.pagoAte) ? "ok" : "bloqueada";
}
