import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";

/* ------------------------------------------------------------------ */
/* Tipos                                                                */
/* ------------------------------------------------------------------ */

export type OrganizationStatus = "ativa" | "suspensa";
export type OrganizationPlan = "teste" | "cliente";

export type Organization = {
  id: string;
  nome: string;
  status: OrganizationStatus;
  plano: OrganizationPlan;
  trialEndsAt: string | null;
  createdAt: string | null;
  /** Até quando a mensalidade está paga (Asaas). */
  pagoAte?: string | null;
  assinaturaStatus?: "pendente" | "ativa" | "atrasada" | "cancelada" | null;
  /** Tem assinatura no Asaas (mesmo cancelada). */
  temAssinatura?: boolean;
};

export type OrgContext = {
  profileId: string;
  role: string;
  isPlatformAdmin: boolean;
  organization: Organization | null;
};

/**
 * - ready: contexto carregado (context null = conta sem perfil);
 * - unavailable: banco ainda sem a migração multiempresa (ou falha de rede):
 *   o app funciona como antes, sem telas de empresa.
 */
export type OrgState = {
  status: "idle" | "loading" | "ready" | "unavailable";
  context: OrgContext | null;
};

export type Invite = {
  id: string;
  token: string;
  role: string;
  createdAt: string | null;
  expiresAt: string;
  uses: number;
  createdByNome: string | null;
};

export type InviteInfo = { organizacao: string; role: string; valido: boolean };

export type PlatformOrganization = {
  id: string;
  nome: string;
  status: OrganizationStatus;
  plano: OrganizationPlan;
  trialEndsAt: string | null;
  createdAt: string;
  membros: number;
  pendentes: number;
  ultimoUso: string | null;
  adminNome: string | null;
  adminEmail: string | null;
};

/** Papéis que podem vir num convite (o banco aceita os mesmos). */
export const INVITE_ROLES = [
  "assistente",
  "analista",
  "coordenador",
  "supervisor",
  "gerente",
  "diretor",
  "admin",
] as const;

/* ------------------------------------------------------------------ */
/* Funções puras (testadas)                                             */
/* ------------------------------------------------------------------ */

type RpcError = { code?: string; message?: string } | null | undefined;

/** A função não existe no banco (migração multiempresa ainda não aplicada). */
export function isMissingFunction(error: RpcError): boolean {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    error.code === "42883" ||
    /could not find the function|function .* does not exist/i.test(error.message || "")
  );
}

/** Mensagem para mostrar ao usuário: a do banco quando é legível, senão a padrão. */
export function rpcErrorMessage(error: RpcError, fallback: string): string {
  const msg = (error?.message || "").trim();
  if (!msg) return fallback;
  if (/fetch|network|jwt|pgrst|schema cache|function|permission denied|violates|syntax/i.test(msg)) {
    return fallback;
  }
  return msg;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

const ASSINATURA_STATUS = ["pendente", "ativa", "atrasada", "cancelada"] as const;

/** Converte a resposta de my_context() para o formato do app. */
export function mapContext(raw: unknown): OrgContext | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const o = r.organization && typeof r.organization === "object" ? (r.organization as Record<string, unknown>) : null;
  return {
    profileId: String(r.profile_id ?? ""),
    role: String(r.role ?? ""),
    isPlatformAdmin: r.is_platform_admin === true,
    organization: o
      ? {
          id: String(o.id ?? ""),
          nome: String(o.nome ?? ""),
          status: o.status === "suspensa" ? "suspensa" : "ativa",
          plano: o.plano === "cliente" ? "cliente" : "teste",
          trialEndsAt: str(o.trial_ends_at),
          createdAt: str(o.created_at),
          pagoAte: str(o.pago_ate),
          assinaturaStatus: ASSINATURA_STATUS.includes(o.assinatura_status as never)
            ? (o.assinatura_status as Organization["assinaturaStatus"])
            : null,
          temAssinatura: o.tem_assinatura === true,
        }
      : null,
  };
}

/** Dias que faltam do teste grátis (null quando não está em teste). */
export function trialDaysLeft(
  org: Pick<Organization, "plano" | "trialEndsAt"> | null | undefined,
  now: Date = new Date()
): number | null {
  if (!org || org.plano !== "teste" || !org.trialEndsAt) return null;
  const end = new Date(org.trialEndsAt).getTime();
  if (Number.isNaN(end)) return null;
  return Math.max(0, Math.ceil((end - now.getTime()) / 86_400_000));
}

/** "Cliente", "Teste grátis · 12 dias", "Teste grátis · termina hoje", "Teste encerrado". */
export function planLabel(org: Pick<Organization, "plano" | "trialEndsAt"> | null | undefined, now?: Date): string {
  if (!org) return "";
  if (org.plano === "cliente") return "Cliente";
  const days = trialDaysLeft(org, now);
  if (days === null) return "Teste grátis";
  if (days === 0) {
    const end = new Date(org.trialEndsAt as string).getTime();
    return end > (now ?? new Date()).getTime() ? "Teste grátis · termina hoje" : "Teste encerrado";
  }
  return `Teste grátis · ${days} dia${days === 1 ? "" : "s"}`;
}

/**
 * Acesso liberado pela assinatura?
 * - cliente sem assinatura no Asaas (cortesia ou cobrado por fora): sempre;
 * - no teste grátis ou com a mensalidade paga: sim;
 * - teste encerrado sem pagamento: bloqueado (os dados ficam guardados).
 */
/**
 * Empresa isenta, sem assinatura no Asaas: a cobrança dela é feita à mão pelo
 * dono da plataforma. Empresa em teste ou pagando pelo Asaas não é manual.
 */
export function temCobrancaManual(org: Pick<Organization, "plano" | "temAssinatura"> | null | undefined): boolean {
  return org?.plano === "cliente" && !org.temAssinatura;
}

export function billingAccess(
  org: Pick<Organization, "plano" | "trialEndsAt" | "pagoAte" | "temAssinatura"> | null | undefined,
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
  return ate(org.trialEndsAt) || ate(org.pagoAte) ? "ok" : "bloqueada";
}

/** Link que a pessoa convidada abre para criar o acesso. */
export function inviteUrl(token: string, origin: string = window.location.origin): string {
  return `${origin.replace(/\/+$/, "")}/cadastro?convite=${encodeURIComponent(token)}`;
}

/** Aceita o link completo do convite ou só o código. */
export function extractInviteToken(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw) || raw.includes("convite=")) {
    try {
      const url = new URL(raw, "https://x.invalid");
      const t = url.searchParams.get("convite");
      return t && /^[a-z0-9-]{16,80}$/i.test(t) ? t : null;
    } catch {
      return null;
    }
  }
  return /^[a-z0-9-]{16,80}$/i.test(raw) ? raw : null;
}

/** Texto pronto para mandar o convite por WhatsApp ou e-mail. */
export function inviteMessage(orgName: string, url: string): string {
  const quem = orgName.trim() ? ` da ${orgName.trim()}` : "";
  return `Oi! Estou te convidando para a equipe${quem} no Coffe Planner, onde organizamos a rotina e as atividades. Crie seu acesso por este link: ${url}`;
}

export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/* ------------------------------------------------------------------ */
/* Contexto da pessoa logada (store)                                    */
/* ------------------------------------------------------------------ */

let state: OrgState = { status: "idle", context: null };
let inflight: Promise<OrgState> | null = null;
/** Falha de rede: tenta de novo depois de um tempo. */
let failedAt: number | null = null;
let authHooked = false;
let lastUserId: string | null | undefined;
const listeners = new Set<() => void>();

function setState(next: OrgState): void {
  state = next;
  listeners.forEach((l) => l());
}

function hookAuth(): void {
  if (authHooked) return;
  authHooked = true;
  try {
    supabase.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      if (lastUserId !== undefined && uid !== lastUserId) {
        inflight = null;
        failedAt = null;
        setState({ status: "idle", context: null });
      }
      lastUserId = uid;
    });
  } catch {
    /* ambiente sem auth (testes) */
  }
}

/** Carrega (uma vez) a empresa e o papel da pessoa logada. */
export function loadOrgContext(force = false): Promise<OrgState> {
  hookAuth();
  if (!force) {
    if (inflight) return inflight;
    const retryable = state.status === "unavailable" && failedAt !== null && Date.now() - failedAt > 30_000;
    if ((state.status === "ready" || state.status === "unavailable") && !retryable) {
      return Promise.resolve(state);
    }
  }
  if (state.status === "idle") setState({ status: "loading", context: null });

  const p = (async (): Promise<OrgState> => {
    try {
      const { data, error } = await supabase.rpc("my_context");
      if (error) {
        failedAt = isMissingFunction(error) ? null : Date.now();
        return { status: "unavailable", context: null };
      }
      failedAt = null;
      return { status: "ready", context: mapContext(data) };
    } catch {
      failedAt = Date.now();
      return { status: "unavailable", context: null };
    }
  })().then((next) => {
    if (inflight === p) inflight = null;
    setState(next);
    return next;
  });
  inflight = p;
  return p;
}

export function refreshOrgContext(): Promise<OrgState> {
  return loadOrgContext(true);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Empresa e papel da pessoa logada; carrega na primeira vez que for usado. */
export function useOrgContext(): OrgState {
  const snap = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => {
    if (snap.status === "idle") void loadOrgContext();
  }, [snap.status]);
  return snap;
}

/* ------------------------------------------------------------------ */
/* Ações                                                                */
/* ------------------------------------------------------------------ */

/**
 * Nome provisório da empresa criada no cadastro, que não pede esse dado:
 * "Empresa de Ana". O administrador troca em Configurações → Empresa.
 */
export function nomeEmpresaPadrao(nomePessoa: string): string {
  const primeiro = nomePessoa.trim().split(/\s+/)[0] ?? "";
  if (!primeiro) return "Minha empresa";
  const nome = primeiro.charAt(0).toLocaleUpperCase("pt-BR") + primeiro.slice(1);
  return `Empresa de ${nome}`.slice(0, 120);
}

export async function renameOrganization(nome: string): Promise<void> {
  const { error } = await supabase.rpc("rename_organization", { p_nome: nome });
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível salvar o nome da empresa."));
  await refreshOrgContext();
}

export async function createOrganization(nome: string): Promise<void> {
  const { error } = await supabase.rpc("create_organization", { p_nome: nome });
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível criar a empresa."));
  await refreshOrgContext();
}

export async function acceptInvite(token: string): Promise<void> {
  const { error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível usar o convite."));
  await refreshOrgContext();
}

type InviteRow = {
  id: string;
  token: string;
  role: string;
  created_at?: string | null;
  expires_at: string;
  uses?: number | null;
  created_by_nome?: string | null;
};

function mapInvite(r: InviteRow): Invite {
  return {
    id: r.id,
    token: r.token,
    role: r.role,
    createdAt: r.created_at ?? null,
    expiresAt: r.expires_at,
    uses: Number(r.uses ?? 0),
    createdByNome: r.created_by_nome ?? null,
  };
}

export async function listInvites(): Promise<Invite[]> {
  const { data, error } = await supabase.rpc("list_invites");
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível carregar os convites."));
  return ((data as InviteRow[] | null) ?? []).map(mapInvite);
}

export async function createInvite(role: string, dias: number): Promise<Invite> {
  const { data, error } = await supabase.rpc("create_invite", { p_role: role, p_dias: dias });
  if (error || !data) throw new Error(rpcErrorMessage(error, "Não foi possível gerar o convite."));
  return mapInvite({ ...(data as InviteRow), created_at: new Date().toISOString(), uses: 0 });
}

export async function revokeInvite(id: string): Promise<void> {
  const { error } = await supabase.rpc("revoke_invite", { p_id: id });
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível desativar o convite."));
}

/** null = convite não existe; "unavailable" = banco sem multiempresa ou falha. */
export async function getInviteInfo(token: string): Promise<InviteInfo | null | "unavailable"> {
  try {
    const { data, error } = await supabase.rpc("invite_info", { p_token: token });
    if (error) return "unavailable";
    if (!data || typeof data !== "object") return null;
    const d = data as Record<string, unknown>;
    return { organizacao: String(d.organizacao ?? ""), role: String(d.role ?? ""), valido: d.valido === true };
  } catch {
    return "unavailable";
  }
}

type PlatformRow = {
  id: string;
  nome: string;
  status: string;
  plano: string;
  trial_ends_at: string | null;
  created_at: string;
  membros: number | string | null;
  pendentes: number | string | null;
  ultimo_uso: string | null;
  admin_nome: string | null;
  admin_email: string | null;
};

export async function listPlatformOrganizations(): Promise<PlatformOrganization[]> {
  const { data, error } = await supabase.rpc("platform_organizations");
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível carregar as empresas."));
  return ((data as PlatformRow[] | null) ?? []).map((r) => ({
    id: r.id,
    nome: r.nome,
    status: r.status === "suspensa" ? "suspensa" : "ativa",
    plano: r.plano === "cliente" ? "cliente" : "teste",
    trialEndsAt: r.trial_ends_at,
    createdAt: r.created_at,
    membros: Number(r.membros ?? 0),
    pendentes: Number(r.pendentes ?? 0),
    ultimoUso: r.ultimo_uso,
    adminNome: r.admin_nome,
    adminEmail: r.admin_email,
  }));
}

export async function updatePlatformOrganization(
  id: string,
  patch: { status?: OrganizationStatus; plano?: OrganizationPlan; trialDias?: number }
): Promise<void> {
  const { error } = await supabase.rpc("platform_update_organization", {
    p_id: id,
    p_status: patch.status ?? null,
    p_plano: patch.plano ?? null,
    p_trial_dias: patch.trialDias ?? null,
  });
  if (error) throw new Error(rpcErrorMessage(error, "Não foi possível atualizar a empresa."));
}
