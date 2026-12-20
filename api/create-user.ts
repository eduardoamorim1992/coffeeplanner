import { requireAdmin } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";

const ALLOWED_ROLES = new Set([
  "assistente",
  "analista",
  "coordenador",
  "supervisor",
  "gerente",
  "diretor",
  "admin",
]);

/**
 * POST /api/create-user  { nome, email, password, role }
 * Cria o login (já confirmado) e o perfil em public.users, já aprovado.
 * Restrito a administradores. Roda no servidor para não trocar a sessão
 * do admin no navegador (o que acontecia com supabase.auth.signUp).
 * A pessoa entra na mesma empresa de quem a criou.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const caller = await requireAdmin(req, res);
  if (!caller) return;

  const body = req.body ?? {};
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const nome = String(body.nome || "").trim().slice(0, 120);
  const role = String(body.role || "").trim();

  if (!nome) return res.status(400).json({ error: "Informe o nome." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Email inválido." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "A senha precisa ter ao menos 8 caracteres." });
  }
  if (!ALLOWED_ROLES.has(role)) {
    return res.status(400).json({ error: "Papel (role) inválido." });
  }

  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existing) {
    return res.status(409).json({ error: "Já existe um usuário com este email." });
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nome, role },
  });

  if (error || !data?.user) {
    const msg = error?.message || "";
    if (/already|registered|exists/i.test(msg)) {
      return res.status(409).json({ error: "Já existe um login com este email." });
    }
    console.error("create-user: auth", error);
    return res.status(400).json({ error: "Não foi possível criar o login." });
  }

  const uid = data.user.id;
  // O trigger do banco já cria a linha (aprovado = false); aqui ela é
  // completada com o papel escolhido e aprovada.
  const row: Record<string, unknown> = {
    id: uid,
    auth_id: uid,
    nome,
    email,
    role,
    aprovado: true,
  };
  if (caller.multiOrg) row.organization_id = caller.organizationId;

  let { error: profileError } = await supabase.from("users").upsert(row, { onConflict: "id" });
  if (profileError) {
    // Bancos antigos sem a coluna auth_id.
    const { auth_id: _ignored, ...fallback } = row;
    ({ error: profileError } = await supabase
      .from("users")
      .upsert(fallback, { onConflict: "id" }));
  }

  if (profileError) {
    console.error("create-user: perfil", profileError);
    // Desfaz o login para não deixar conta sem perfil.
    await supabase.auth.admin.deleteUser(uid).catch(() => undefined);
    return res.status(500).json({ error: "Não foi possível salvar o perfil do usuário." });
  }

  return res.status(200).json({ ok: true, id: uid });
}
