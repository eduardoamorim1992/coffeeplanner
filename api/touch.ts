import { requireUser } from "./_lib/auth.js";
import { answerNotice, forgetDevice, registerDevice, runNotices, testDevice } from "./_lib/pushEngine.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import { pushPublicKey } from "./_lib/webPush.js";
import { runTrialEmails } from "./_lib/trialEmails.js";
import { queryParam, type ApiRequest, type ApiResponse } from "./_lib/http.js";

/**
 * POST /api/touch — registra o "último uso" do usuário logado
 * (public.users.last_seen_at). O app chama no máximo a cada 15 minutos.
 * Roda no servidor para não depender de permissão de UPDATE na tabela users.
 *
 * Com ?acao=, cuida dos avisos no aparelho (sistema fechado). Fica junto porque
 * o plano da Vercel aceita 12 funções, e todas já estão em uso:
 *  GET  chave      chave pública para o navegador se inscrever
 *  POST ativar     inscreve este aparelho (logado)
 *  POST teste      manda um aviso de teste a este aparelho (logado)
 *  POST desativar  tira este aparelho da lista
 *  POST aviso      "Concluir" ou "Lembrar em 10 min" tocado no aviso
 *  POST enviar     chamado pelo relógio do banco
 *  POST emails     e-mails do teste grátis, também chamado pelo relógio
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  const acao = queryParam(req.query?.acao);
  if (acao === "chave" && req.method === "GET") {
    const chave = pushPublicKey();
    // A chave só muda com o segredo do Supabase; trocá-lo exige publicar de novo, o que limpa este cache.
    res.setHeader("Cache-Control", chave ? "public, max-age=300, s-maxage=86400" : "no-store");
    return res.status(200).json({ chave });
  }
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }
  if (acao) return notices(acao, req, res);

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

async function notices(acao: string, req: ApiRequest, res: ApiResponse) {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  try {
    let out: { status: number; body?: unknown };
    if (acao === "enviar") out = await runNotices(body.id);
    else if (acao === "emails") out = await runTrialEmails(body.id);
    else if (acao === "aviso") out = await answerNotice(body);
    else if (acao === "desativar") out = await forgetDevice(body);
    else if (acao === "ativar" || acao === "teste") {
      const user = await requireUser(req);
      if (!user) return res.status(401).json({ error: "Não autenticado." });
      out = acao === "ativar" ? await registerDevice(user, body) : await testDevice(user, body);
    } else return res.status(404).json({ error: "Ação desconhecida." });
    return out.body === undefined ? res.status(out.status).end() : res.status(out.status).json(out.body);
  } catch (e) {
    console.error(`touch ${acao}:`, (e as { message?: string })?.message ?? e);
    return res.status(500).json({ error: "Não foi possível falar com o servidor de avisos." });
  }
}
