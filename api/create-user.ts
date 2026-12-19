import { requireAdmin } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";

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
 * POST /api/create-user — cria usuário no Auth + perfil.
 * Restrito a administradores (usa a service role key, que ignora RLS).
 */
export default async function handler(req: any, res: any) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const caller = await requireAdmin(req, res);
  if (!caller) return;

  const body = req.body ?? {};
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const nome = String(body.nome || "").trim();
  const role = String(body.role || "").trim();
  const division_id = body.division_id ?? null;

  if (!email || !email.includes("@")) {
    return res.status(400).json({ error: "Email inválido." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "A senha precisa ter ao menos 8 caracteres." });
  }
  if (!ALLOWED_ROLES.has(role)) {
    return res.status(400).json({ error: "Papel (role) inválido." });
  }

  try {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error || !data?.user) {
      return res.status(400).json({ error: error?.message || "Erro ao criar usuário." });
    }

    const { error: profileError } = await supabase.from("users_profile").insert({
      id: data.user.id,
      nome,
      role,
      division_id,
      ativo: true,
    });

    if (profileError) {
      return res.status(400).json({ error: profileError.message });
    }

    return res.status(200).json({ success: true });
  } catch (err: unknown) {
    console.error("create-user:", err);
    return res.status(500).json({ error: "Erro interno ao criar usuário." });
  }
}
