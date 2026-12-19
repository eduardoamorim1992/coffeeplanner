import { requireUser } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";

/**
 * POST /api/touch — registra o "último uso" do usuário logado
 * (public.users.last_seen_at). O app chama no máximo a cada 15 minutos.
 * Roda no servidor para não depender de permissão de UPDATE na tabela users.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const user = await requireUser(req);
  if (!user) return res.status(401).json({ error: "Não autenticado." });

  const { error } = await getSupabaseAdmin()
    .from("users")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", user.appId);

  if (error) {
    // Ex.: coluna ainda não criada (migration 20261219120000 pendente).
    console.error("touch:", error.message);
    return res.status(500).json({ error: "Não foi possível registrar o acesso." });
  }

  return res.status(204).end();
}
