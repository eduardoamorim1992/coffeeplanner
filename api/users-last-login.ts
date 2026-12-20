import { requireAdmin } from "./_lib/auth.js";
import { filterLoginsToMembers } from "./_lib/orgScope.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";

/**
 * GET /api/users-last-login
 * Devolve a data/hora do último login de cada usuário do Auth.
 * O campo last_sign_in_at só é acessível com a service role, por isso
 * passa pelo servidor. Restrito a administradores, e só com as pessoas da
 * empresa de quem pede.
 *
 * Resposta: { users: [{ authId, email, lastSignInAt, createdAt }] }
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const caller = await requireAdmin(req, res);
  if (!caller) return;

  const admin = getSupabaseAdmin();
  const perPage = 1000;
  const users: Array<{
    authId: string;
    email: string | null;
    lastSignInAt: string | null;
    createdAt: string | null;
  }> = [];

  try {
    for (let page = 1; page <= 50; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
      if (error) throw error;
      const batch = data?.users ?? [];
      for (const u of batch) {
        users.push({
          authId: u.id,
          email: u.email ? u.email.toLowerCase() : null,
          lastSignInAt: u.last_sign_in_at ?? null,
          createdAt: u.created_at ?? null,
        });
      }
      if (batch.length < perPage) break;
    }
  } catch (err: unknown) {
    console.error("users-last-login:", err);
    return res.status(500).json({ error: "Não foi possível ler os últimos acessos." });
  }

  let visible = users;
  if (caller.multiOrg) {
    const { data: members, error } = await admin
      .from("users")
      .select("id, auth_id, email")
      .eq("organization_id", caller.organizationId);
    if (error) {
      console.error("users-last-login: empresa", error.message);
      return res.status(500).json({ error: "Não foi possível ler os últimos acessos." });
    }
    visible = filterLoginsToMembers(users, members ?? []);
  }

  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ users: visible });
}
