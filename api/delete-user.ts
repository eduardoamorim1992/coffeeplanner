import { requireAdmin } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { sincronizarValorSemFalhar } from "./_lib/billing.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";

/**
 * POST /api/delete-user  { userId }
 * Exclui definitivamente a conta de um usuário (perfil, dados e login).
 * Restrito a administradores e a pessoas da mesma empresa; não permite
 * excluir a si mesmo.
 *
 * Ordem: dados dependentes → linha em public.users → usuário do Auth.
 * Tabelas com FK "on delete cascade" para auth.users (insights e modelos)
 * são removidas automaticamente quando o usuário do Auth é apagado.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const caller = await requireAdmin(req, res);
  if (!caller) return;

  const userId = String(req.body?.userId || "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return res.status(400).json({ error: "userId inválido." });
  }
  if (userId === caller.appId || userId === caller.authId) {
    return res.status(400).json({ error: "Você não pode excluir a sua própria conta." });
  }

  const admin = getSupabaseAdmin();

  type Target = {
    id: string;
    auth_id: string | null;
    email: string | null;
    nome: string | null;
    organization_id?: string | null;
  };
  const columns: string = caller.multiOrg
    ? "id, auth_id, email, nome, organization_id"
    : "id, auth_id, email, nome";
  const { data: targetData, error: findError } = await admin
    .from("users")
    .select(columns)
    .eq("id", userId)
    .maybeSingle();
  const target = targetData as unknown as Target | null;

  if (findError) {
    console.error("delete-user: busca", findError);
    return res.status(500).json({ error: "Erro ao localizar o usuário." });
  }
  // Pessoa de outra empresa: responde como se não existisse.
  if (!target || (caller.multiOrg && target.organization_id !== caller.organizationId)) {
    return res.status(404).json({ error: "Usuário não encontrado." });
  }

  const appId: string = target.id;

  // Os convites que a pessoa criou param de valer: com um deles ela voltaria à empresa.
  if (caller.multiOrg) {
    const { error } = await admin
      .from("organization_invites")
      .update({ revoked_at: new Date().toISOString() })
      .eq("created_by", appId)
      .is("revoked_at", null);
    if (error) {
      console.error("delete-user: convites", error);
      return res.status(500).json({ error: "Falha ao cancelar os convites dessa pessoa. Nada foi excluído." });
    }
  }

  // Dados ligados ao id de public.users.
  const cleanup: Array<{ table: string; column: string }> = [
    { table: "atividades", column: "user_id" },
    { table: "okrs", column: "user_id" },
    { table: "user_managers", column: "user_id" },
    { table: "user_managers", column: "manager_id" },
    { table: "activity_share_requests", column: "requester_id" },
    { table: "activity_share_requests", column: "target_id" },
    { table: "outlook_connections", column: "user_id" },
  ];

  for (const { table, column } of cleanup) {
    const { error } = await admin.from(table).delete().eq(column, appId);
    if (error) {
      console.error(`delete-user: limpeza ${table}.${column}`, error);
      return res.status(500).json({
        error: `Falha ao remover dados do usuário (${table}). Nada mais foi excluído depois disso.`,
      });
    }
  }

  const { error: rowError } = await admin.from("users").delete().eq("id", appId);
  if (rowError) {
    console.error("delete-user: users", rowError);
    return res.status(500).json({ error: "Falha ao remover o perfil do usuário." });
  }

  // Mensalidade acompanha o número de pessoas.
  await sincronizarValorSemFalhar(caller.organizationId);

  // Remove o login (Auth). O id do Auth é auth_id (ou o próprio id em linhas antigas).
  const authId: string = target.auth_id || appId;
  const { error: authError } = await admin.auth.admin.deleteUser(authId);
  if (authError && !/not.?found/i.test(authError.message)) {
    console.error("delete-user: auth", authError);
    return res.status(200).json({
      ok: true,
      warning:
        "Perfil e dados excluídos, mas o login no Auth não pôde ser removido. Remova-o no painel do Supabase.",
    });
  }

  return res.status(200).json({ ok: true });
}
