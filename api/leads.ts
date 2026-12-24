import crypto from "node:crypto";
import { isMissingTable, requirePlatformAdmin } from "./_lib/auth.js";
import { getSupabaseAdmin } from "./_lib/supabaseAdmin.js";
import type { ApiRequest, ApiResponse } from "./_lib/http.js";
import {
  LEAD_STATUSES,
  buildLeadEmailHtml,
  parseLead,
  type LeadInput,
  type LeadStatus,
} from "./_lib/leads.js";

const RESEND_API_URL = "https://api.resend.com/emails";
const MAX_PER_HOUR_PER_IP = 5;

function clientIpHash(req: ApiRequest): string | null {
  const raw = req.headers["x-forwarded-for"] ?? req.headers["x-real-ip"];
  const ip = (Array.isArray(raw) ? raw[0] : raw)?.split(",")[0]?.trim();
  if (!ip) return null;
  const salt = process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(-16) ?? "coffeplanner";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}

/** E-mails dos donos da plataforma (sem a migração multiempresa: todos os admins). */
async function platformAdminEmails(): Promise<string[]> {
  const admin = getSupabaseAdmin();
  const pick = (rows: Array<{ email: string | null }> | null) =>
    (rows || []).map((u) => u.email || "").filter(Boolean);

  const { data: owners, error } = await admin.from("platform_admins").select("user_id");
  if (error) {
    if (!isMissingTable(error)) return [];
    const { data } = await admin.from("users").select("email").eq("role", "admin");
    return pick(data);
  }
  const ids = (owners || []).map((o: { user_id: string }) => o.user_id);
  if (ids.length === 0) return [];
  const { data } = await admin.from("users").select("email").in("id", ids);
  return pick(data);
}

/** Avisa por e-mail: LEADS_NOTIFY_EMAIL (vírgulas) ou, sem ela, os donos da plataforma. */
async function notifyByEmail(lead: LeadInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;

  let to = (process.env.LEADS_NOTIFY_EMAIL || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (to.length === 0) to = await platformAdminEmails();
  if (to.length === 0) return;

  const from = process.env.APP_FROM_EMAIL || "Coffe Planner <no-reply@coffeplanner.online>";
  const r = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to,
      reply_to: lead.email,
      subject: `Novo contato comercial: ${lead.empresa}`,
      html: buildLeadEmailHtml(lead),
    }),
  });
  if (!r.ok) console.error("leads: Resend falhou", r.status, await r.text().catch(() => ""));
}

async function createLead(req: ApiRequest, res: ApiResponse) {
  const body = req.body ?? {};
  // Campo invisível: robôs preenchem, pessoas não. Finge sucesso.
  if (String(body.website ?? "").trim()) return res.status(200).json({ ok: true });

  const parsed = parseLead(body);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });

  const supabase = getSupabaseAdmin();
  const ipHash = clientIpHash(req);

  if (ipHash) {
    const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_HOUR_PER_IP) {
      return res
        .status(429)
        .json({ error: "Recebemos vários envios seguidos. Tente novamente mais tarde." });
    }
  }

  const { error } = await supabase.from("leads").insert({ ...parsed.lead, ip_hash: ipHash });
  if (error) {
    console.error("leads: insert", error.message);
    return res.status(500).json({ error: "Não foi possível enviar agora. Tente novamente." });
  }

  try {
    await notifyByEmail(parsed.lead);
  } catch (e) {
    console.error("leads: e-mail", e);
  }

  return res.status(200).json({ ok: true });
}

async function listLeads(res: ApiResponse) {
  const { data, error } = await getSupabaseAdmin()
    .from("leads")
    .select(
      "id, created_at, nome, empresa, email, telefone, cargo, tamanho_equipe, plano, mensagem, status"
    )
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) {
    console.error("leads: list", error.message);
    return res.status(500).json({ error: "Não foi possível carregar os contatos." });
  }
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ leads: data ?? [] });
}

async function updateStatus(req: ApiRequest, res: ApiResponse) {
  const id = String(req.body?.id ?? "");
  const status = String(req.body?.status ?? "") as LeadStatus;
  if (!/^[0-9a-f-]{36}$/i.test(id) || !LEAD_STATUSES.includes(status)) {
    return res.status(400).json({ error: "Dados inválidos." });
  }
  const { error } = await getSupabaseAdmin().from("leads").update({ status }).eq("id", id);
  if (error) return res.status(500).json({ error: "Não foi possível atualizar." });
  return res.status(200).json({ ok: true });
}

/**
 * /api/leads
 *  POST  (público)  — formulário de contato comercial
 *  GET   (dono da plataforma) — lista os contatos
 *  PATCH (dono da plataforma) — muda o status { id, status }
 * Um endpoint só, para caber no limite de funções do plano gratuito da Vercel.
 */
export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method === "POST") return createLead(req, res);

  if (req.method === "GET" || req.method === "PATCH") {
    const owner = await requirePlatformAdmin(req, res);
    if (!owner) return;
    return req.method === "GET" ? listLeads(res) : updateStatus(req, res);
  }

  return res.status(405).json({ error: "Method not allowed" });
}
