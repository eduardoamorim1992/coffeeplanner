import crypto from "node:crypto";
import { getSupabaseAdmin } from "./supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "./http.js";

export type AppUser = {
  authId: string;
  email: string | null;
  /** id na tabela public.users — é o que vai em atividades.user_id e outlook_connections.user_id */
  appId: string;
  nome: string | null;
  /** valor de users.role (ex.: "admin", "gerente"…) */
  role: string | null;
  /** Empresa do usuário (users.organization_id). null = sem empresa. */
  organizationId: string | null;
  /**
   * true quando o banco já tem a migração multiempresa (coluna
   * users.organization_id). Com false, o servidor funciona como antes.
   */
  multiOrg: boolean;
};

function readBearer(req: ApiRequest): string | null {
  const raw = req?.headers?.authorization ?? req?.headers?.Authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header || typeof header !== "string") return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

type DbError = { code?: string; message?: string } | null | undefined;

/** Coluna inexistente (banco ainda sem a migração multiempresa). */
export function isMissingColumn(error: DbError): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist/i.test(error.message || "");
}

/** Tabela inexistente (banco ainda sem a migração multiempresa). */
export function isMissingTable(error: DbError): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /relation .* does not exist|could not find the table/i.test(error.message || "")
  );
}

type UserLookup = { id: string; nome: string | null; role: string | null; organization_id?: string | null };

async function findUserRow(
  column: "id" | "email",
  value: string
): Promise<{ row: UserLookup | null; multiOrg: boolean }> {
  const admin = getSupabaseAdmin();
  const full = await admin
    .from("users")
    .select("id, nome, role, organization_id")
    .eq(column, value)
    .maybeSingle();
  if (!full.error) return { row: (full.data as UserLookup | null) ?? null, multiOrg: true };

  if (isMissingColumn(full.error)) {
    const legacy = await admin.from("users").select("id, nome, role").eq(column, value).maybeSingle();
    return { row: (legacy.data as UserLookup | null) ?? null, multiOrg: false };
  }
  return { row: null, multiOrg: true };
}

/**
 * Valida o JWT do Supabase enviado em Authorization: Bearer <token>
 * e resolve a linha do usuário na tabela `users` (por id, com fallback por email,
 * mesmo padrão do restante do app). Retorna null se não autenticado.
 */
export async function requireUser(req: ApiRequest): Promise<AppUser | null> {
  const token = readBearer(req);
  if (!token) return null;

  const admin = getSupabaseAdmin();
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;

  const authUser = data.user;

  let found = await findUserRow("id", authUser.id);
  if (!found.row && authUser.email) {
    found = await findUserRow("email", authUser.email.toLowerCase());
  }
  const row = found.row;
  if (!row) return null;

  return {
    authId: authUser.id,
    email: authUser.email ?? null,
    appId: row.id,
    nome: row.nome ?? null,
    role: row.role ?? null,
    organizationId: row.organization_id ?? null,
    multiOrg: found.multiOrg,
  };
}

/** Empresa existe e não está suspensa. */
export async function isOrganizationActive(organizationId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from("organizations")
    .select("status")
    .eq("id", organizationId)
    .maybeSingle();
  if (error || !data) return false;
  return (data as { status?: string }).status === "ativa";
}

/**
 * Dono da plataforma (tabela platform_admins): vê todas as empresas e os
 * contatos comerciais. Sem a migração multiempresa, vale o papel "admin".
 */
export async function isPlatformAdmin(user: AppUser): Promise<boolean> {
  if (!user.multiOrg) return user.role === "admin";
  const { data, error } = await getSupabaseAdmin()
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", user.appId)
    .maybeSingle();
  if (error) return isMissingTable(error) ? user.role === "admin" : false;
  return Boolean(data);
}

/**
 * Igual a requireUser, mas só aceita o administrador de uma empresa ativa
 * (role "admin" em public.users). Responde 401/403 por conta própria;
 * retorna null nesses casos.
 */
export async function requireAdmin(req: ApiRequest, res: ApiResponse): Promise<AppUser | null> {
  const user = await requireUser(req);
  if (!user) {
    res.status(401).json({ error: "Não autenticado." });
    return null;
  }
  if (user.role !== "admin") {
    res.status(403).json({ error: "Acesso restrito a administradores." });
    return null;
  }
  if (user.multiOrg) {
    if (!user.organizationId) {
      res.status(403).json({ error: "Sua conta não está ligada a nenhuma empresa." });
      return null;
    }
    if (!(await isOrganizationActive(user.organizationId))) {
      res.status(403).json({ error: "O acesso da sua empresa está suspenso." });
      return null;
    }
  }
  return user;
}

/** Só o dono da plataforma. Responde 401/403 por conta própria. */
export async function requirePlatformAdmin(req: ApiRequest, res: ApiResponse): Promise<AppUser | null> {
  const user = await requireUser(req);
  if (!user) {
    res.status(401).json({ error: "Não autenticado." });
    return null;
  }
  if (!(await isPlatformAdmin(user))) {
    res.status(403).json({ error: "Acesso restrito ao dono da plataforma." });
    return null;
  }
  return user;
}

function stateSecret(): string {
  // Usa um segredo dedicado se existir; senão reaproveita a service role key (também secreta).
  return process.env.OUTLOOK_STATE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
}

/** Assina um "state" curto (proteção CSRF do OAuth) com HMAC-SHA256. */
export function signState(payload: Record<string, unknown>): string {
  const body = Buffer.from(
    JSON.stringify({ ...payload, iat: Date.now() })
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", stateSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

/** Verifica e decodifica o "state". Retorna null se inválido ou expirado. */
export function verifyState<T = Record<string, unknown>>(
  state: string,
  maxAgeMs = 10 * 60 * 1000
): T | null {
  if (!state || typeof state !== "string" || !state.includes(".")) return null;
  const [body, sig] = state.split(".");
  const expected = crypto
    .createHmac("sha256", stateSecret())
    .update(body)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (
      typeof payload.iat === "number" &&
      Date.now() - payload.iat > maxAgeMs
    ) {
      return null;
    }
    return payload as T;
  } catch {
    return null;
  }
}
