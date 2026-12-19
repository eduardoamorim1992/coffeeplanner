/**
 * Proxy para baixar feed ICS sem CORS no browser (Vercel serverless).
 * Exige usuário autenticado e bloqueia destinos na rede interna (SSRF).
 */
import { requireUser } from "./_lib/auth.js";
import { assertPublicHttpUrl } from "./_lib/safeUrl.js";
import { queryParam, type ApiRequest, type ApiResponse } from "./_lib/http.js";

const MAX_REDIRECTS = 3;
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const user = await requireUser(req);
  if (!user) return res.status(401).json({ error: "Não autenticado." });

  const raw = queryParam(req.query?.url);
  const urlParam = Array.isArray(raw) ? raw[0] : raw;
  if (!urlParam || typeof urlParam !== "string") {
    return res.status(400).json({ error: "Parâmetro url é obrigatório." });
  }

  let target: URL;
  try {
    target = new URL(urlParam);
  } catch {
    return res.status(400).json({ error: "URL inválida." });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    // Segue redirecionamentos manualmente para revalidar cada destino.
    let upstream: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      try {
        await assertPublicHttpUrl(target);
      } catch (e) {
        return res.status(400).json({ error: e instanceof Error ? e.message : "URL não permitida." });
      }

      upstream = await fetch(target.toString(), {
        signal: controller.signal,
        redirect: "manual",
        headers: {
          Accept: "text/calendar, text/plain, */*",
          "User-Agent": "Mozilla/5.0 (compatible; CoffeePlanner/1.0)",
        },
      });

      const location = upstream.headers.get("location");
      if (upstream.status >= 300 && upstream.status < 400 && location) {
        target = new URL(location, target);
        upstream = null;
        continue;
      }
      break;
    }

    if (!upstream) {
      return res.status(502).json({ error: "Redirecionamentos demais." });
    }

    if (!upstream.ok) {
      return res.status(502).json({
        error: `Servidor do calendário respondeu ${upstream.status}.`,
      });
    }

    const declared = Number(upstream.headers.get("content-length") || 0);
    if (declared > MAX_BYTES) {
      return res.status(502).json({ error: "Calendário grande demais." });
    }

    const text = await upstream.text();
    if (text.length > MAX_BYTES) {
      return res.status(502).json({ error: "Calendário grande demais." });
    }
    if (!text || text.length < 20) {
      return res.status(502).json({ error: "Resposta vazia do calendário." });
    }

    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    return res.status(200).send(text);
  } catch (e: unknown) {
    console.error("ics-proxy:", e);
    return res.status(502).json({ error: "Erro ao buscar o calendário." });
  } finally {
    clearTimeout(timer);
  }
}
