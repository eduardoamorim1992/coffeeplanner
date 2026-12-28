import { isOrganizationActive, requireUser } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { assinaturaBloqueada, sincronizarValorSemFalhar } from "./_lib/billing.js";
import { podeCadastrar, podeCriarPapel } from "./_lib/roles.js";
import { gerarSenhaTemporaria } from "./_lib/senha.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";

/**
 * POST /api/create-user
 *   { nome, email, role, password }                         senha escolhida pelo admin
 *   { nome, email, role, senhaTemporaria: true, acompanhar } senha gerada aqui
 *
 * Cria o login (já confirmado) e o perfil em public.users, já aprovado, na
 * mesma empresa de quem cadastrou. Roda no servidor para não trocar a sessão
 * de quem está cadastrando.
 *
 * - Administrador: qualquer cargo; pode escolher a senha ou gerar uma temporária.
 * - Gestor: só cargos abaixo do dele e sempre com senha temporária.
 * Com senha temporária, a pessoa troca a senha no primeiro acesso e passa a
 * aparecer na lista de quem cadastrou (acompanhar).
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const caller = await requireUser(req);
  if (!caller) return res.status(401).json({ error: "Não autenticado." });
  if (!podeCadastrar(caller.role)) {
    return res.status(403).json({ error: "Só administradores e gestores podem cadastrar pessoas." });
  }
  if (caller.multiOrg) {
    if (!caller.organizationId) {
      return res.status(403).json({ error: "Sua conta não está ligada a nenhuma empresa." });
    }
    if (!(await isOrganizationActive(caller.organizationId))) {
      return res.status(403).json({ error: "O acesso da sua empresa está suspenso." });
    }
    if (await assinaturaBloqueada(caller.organizationId)) {
      return res.status(403).json({ error: "A assinatura da empresa está vencida. Regularize para cadastrar pessoas." });
    }
  }

  const body = req.body ?? {};
  const email = String(body.email || "").trim().toLowerCase();
  const nome = String(body.nome || "").trim().slice(0, 120);
  const role = String(body.role || "").trim().toLowerCase();
  const isAdmin = caller.role === "admin";
  const temporaria = body.senhaTemporaria === true || !isAdmin;
  const acompanhar = temporaria && body.acompanhar !== false && role !== "admin";

  if (!nome) return res.status(400).json({ error: "Informe o nome." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "E-mail inválido." });
  }
  if (!podeCriarPapel(caller.role, role)) {
    return res.status(400).json({ error: "Você não pode cadastrar alguém com esse cargo." });
  }

  const password = temporaria ? gerarSenhaTemporaria() : String(body.password || "");
  if (password.length < 8) {
    return res.status(400).json({ error: "A senha precisa ter ao menos 8 caracteres." });
  }

  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existing) {
    return res.status(409).json({ error: "Já existe um usuário com este e-mail." });
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: temporaria ? { nome, role, senha_temporaria: true } : { nome, role },
  });

  if (error || !data?.user) {
    const msg = error?.message || "";
    if (/already|registered|exists/i.test(msg)) {
      return res.status(409).json({ error: "Já existe um login com este e-mail." });
    }
    if (/password/i.test(msg)) {
      return res.status(400).json({ error: "A senha não atende às regras de segurança do login." });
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

  let warning: string | undefined;
  if (acompanhar) {
    const { error: linkError } = await supabase
      .from("user_managers")
      .insert({ user_id: uid, manager_id: caller.appId });
    if (linkError) {
      console.error("create-user: acompanhar", linkError);
      warning = "A conta foi criada, mas não entrou na sua lista. Peça ao administrador para ligar a pessoa a você.";
    }
  }

  // Mensalidade acompanha o número de pessoas.
  await sincronizarValorSemFalhar(caller.organizationId);

  return res.status(200).json({
    ok: true,
    id: uid,
    ...(temporaria ? { senhaTemporaria: password } : {}),
    ...(warning ? { warning } : {}),
  });
}
