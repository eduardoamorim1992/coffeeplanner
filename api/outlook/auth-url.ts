import crypto from "node:crypto";
import { requireUser, signState } from "../_lib/auth.js";
import { connectCookie } from "../_lib/connectCookie.js";
import { buildAuthorizeUrl } from "../_lib/msGraph.js";
import type { ApiRequest, ApiResponse } from "../_lib/http.js";

/**
 * GET /api/outlook/auth-url
 * Devolve a URL de login da Microsoft para o usuário autenticado.
 * Exige Authorization: Bearer <jwt do Supabase>.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const user = await requireUser(req);
  if (!user) return res.status(401).json({ error: "Não autenticado." });

  if (!process.env.MS_CLIENT_ID || !process.env.MS_REDIRECT_URI) {
    return res
      .status(500)
      .json({ error: "Integração com o Outlook não está configurada." });
  }

  // O mesmo código vai no link e num cookie deste navegador: o link não serve em outro aparelho.
  const nonce = crypto.randomBytes(16).toString("base64url");
  const state = signState({ uid: user.appId, nonce });
  res.setHeader("Set-Cookie", connectCookie(nonce, req));
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ url: buildAuthorizeUrl(state) });
}
