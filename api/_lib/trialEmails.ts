/**
 * E-mails do teste grátis: até três por empresa, ao administrador. O relógio do
 * banco chama (migração 20261231120000_teste_gratis.sql); aqui se decide o que sai.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { contarPessoas } from "./billing.js";
import { escapeHtml } from "./leads.js";
import { calcularMensalidade, diaEmSaoPaulo, formatarReais } from "./pricing.js";
import { claimRun, type Answer } from "./pushEngine.js";
import { getSupabaseAdmin } from "./supabaseAdmin.js";

const SITE = "https://coffeplanner.online";
/** O Resend aceita 2 envios por segundo, e a função tem 60 segundos. O resto sai na hora seguinte. */
const MAX_PER_RUN = 40;
const PAUSE_MS = 550;

export type TrialStage = "inicio" | "meio" | "fim";
type Org = { id: string; created_at: string; trial_ends_at: string; asaas_subscription_id: string | null };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Dias de calendário até o último dia do teste. */
export function trialDaysLeft(trialEndsAt: string, now: Date): number {
  return daysBetween(diaEmSaoPaulo(now), diaEmSaoPaulo(new Date(trialEndsAt)));
}

/** O e-mail que cabe hoje, ou null. As janelas têm folga para um dia em que o envio falhe. */
export function trialStage(org: Pick<Org, "created_at" | "trial_ends_at">, now: Date): TrialStage | null {
  const left = trialDaysLeft(org.trial_ends_at, now);
  if (left >= 0 && left <= 3) return "fim";
  if (left >= 5 && left <= 7) return "meio";
  const age = daysBetween(diaEmSaoPaulo(new Date(org.created_at)), diaEmSaoPaulo(now));
  return left > 7 && age <= 3 ? "inicio" : null;
}

export type TrialFacts = { nome: string; pessoas: number; concluidas: number; diasRestantes: number };

const plural = (n: number, um: string, muitos: string) => `${n} ${n === 1 ? um : muitos}`;

export function trialEmail(stage: TrialStage, f: TrialFacts): { subject: string; html: string } {
  const sozinho = f.pessoas <= 1;
  const valor = formatarReais(calcularMensalidade(f.pessoas).valor);
  const quando = f.diasRestantes === 0 ? "hoje" : f.diasRestantes === 1 ? "amanhã" : `em ${f.diasRestantes} dias`;
  const feito = f.concluidas > 0 ? `Até agora, ${plural(f.concluidas, "atividade foi concluída", "atividades foram concluídas")}. ` : "";

  const content = {
    inicio: {
      subject: "Seus primeiros passos no Coffe Planner",
      lines: [
        "Que bom ter você aqui. Para ver o sistema funcionando com a sua equipe, comece por três passos:",
        "1. Monte a sua rotina: escolha um modelo pronto e ajuste.\n2. Convide a equipe com um link pelo WhatsApp.\n3. Passe a primeira atividade e acompanhe quem concluiu.",
      ],
      button: "Começar agora",
      path: "/inicio",
    },
    meio: sozinho
      ? {
          subject: "Falta chamar a sua equipe",
          lines: [
            `${feito}O Coffe Planner ajuda mais quando a equipe entra: você passa as atividades e vê o que foi feito, sem perguntar.`,
            "O convite é um link. Mande no grupo do WhatsApp e cada pessoa cria o próprio acesso.",
          ],
          button: "Convidar a equipe",
          path: "/configuracoes?aba=empresa",
        }
      : {
          subject: "Como está a sua equipe no Coffe Planner",
          lines: [
            `Vocês já são ${f.pessoas} pessoas. ${feito}`.trim(),
            "Em Equipe, você vê quem está em dia, quem tem atividades atrasadas e como andam as metas.",
          ],
          button: "Ver a minha equipe",
          path: "/equipe",
        },
    fim: {
      subject: `Seu teste do Coffe Planner termina ${quando}`,
      lines: [
        `${feito}Seu teste grátis termina ${quando}. Para continuar, assine por ${valor} por mês${
          sozinho ? "" : ` para ${f.pessoas} pessoas`
        }, com Pix, boleto ou cartão.`,
        "Você pode cancelar quando quiser. Sem a assinatura, o acesso é pausado, mas nada é apagado.",
      ],
      button: "Assinar",
      path: "/configuracoes?aba=plano",
    },
  }[stage];

  const primeiro = f.nome.trim().split(/\s+/)[0];
  const p = (t: string) => `<p style="margin:0 0 16px;line-height:1.6;">${escapeHtml(t).replace(/\n/g, "<br>")}</p>`;
  return {
    subject: content.subject,
    html: `
<div style="font-family:Inter,Arial,sans-serif;color:#111827;font-size:15px;max-width:520px;">
  ${p(primeiro ? `Olá, ${primeiro}!` : "Olá!")}
  ${content.lines.map(p).join("\n  ")}
  <p style="margin:24px 0;"><a href="${SITE}${content.path}" style="background:#b91c1c;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block;">${content.button}</a></p>
  <p style="margin:24px 0 0;color:#6b7280;font-size:12px;line-height:1.5;">Você recebe poucos e-mails como este, e só durante o teste grátis. Dúvidas? <a href="${SITE}/contato" style="color:#6b7280;">Fale com a gente</a>.</p>
</div>`.trim(),
  };
}

async function send(apiKey: string, to: string, mail: { subject: string; html: string }): Promise<void> {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.APP_FROM_EMAIL || "Coffe Planner <no-reply@coffeplanner.online>",
      to: [to],
      ...mail,
    }),
  });
  if (!r.ok) throw new Error(`Resend ${r.status}`);
}

/** Quem abriu a empresa, ou o administrador mais antigo, só com o e-mail confirmado. */
async function recipient(db: SupabaseClient, orgId: string): Promise<{ nome: string; email: string } | null> {
  const { data, error } = await db
    .from("users")
    .select("nome, email, auth_id")
    .eq("organization_id", orgId)
    .eq("role", "admin")
    .order("created_at", { ascending: true })
    .limit(1);
  if (error) throw error;
  const admin = (data as { nome: string | null; email: string | null; auth_id: string | null }[] | null)?.[0];
  if (!admin?.email || !admin.auth_id) return null;
  const login = await db.auth.admin.getUserById(admin.auth_id);
  if (login.error) throw login.error;
  return login.data.user?.email_confirmed_at ? { nome: admin.nome ?? "", email: admin.email } : null;
}

async function completedSince(db: SupabaseClient, orgId: string): Promise<number> {
  const people = await db.from("users").select("id").eq("organization_id", orgId);
  if (people.error) throw people.error;
  const ids = ((people.data as { id: string }[] | null) ?? []).map((u) => u.id);
  if (ids.length === 0) return 0;
  const { count, error } = await db
    .from("atividades")
    .select("id", { count: "exact", head: true })
    .in("user_id", ids)
    .eq("completed", true);
  if (error) throw error;
  return count ?? 0;
}

type Sent = { organization_id: string; etapa: TrialStage; fim_do_teste: string };

/** Não saiu: a etapa fica livre para a próxima chamada. */
async function release(db: SupabaseClient, k: Sent): Promise<void> {
  await db.from("trial_emails").delete().eq("organization_id", k.organization_id).eq("etapa", k.etapa).eq("fim_do_teste", k.fim_do_teste);
}

/** Uma chamada do relógio. O id vale uma vez: quem não o conhece não dispara nada. */
export async function runTrialEmails(runId: unknown, now = new Date(), pauseMs = PAUSE_MS): Promise<Answer> {
  const db = getSupabaseAdmin();
  const run = await claimRun(db, runId);
  if (!run) return { status: 403 };
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    await run.finish("e-mails do teste: falta RESEND_API_KEY no servidor");
    return { status: 204 };
  }

  let sent = 0;
  const failed: string[] = [];
  try {
    const { data, error } = await db
      .from("organizations")
      .select("id, created_at, trial_ends_at, asaas_subscription_id")
      .eq("plano", "teste")
      .eq("status", "ativa")
      .gt("trial_ends_at", new Date(now.getTime() - 86_400_000).toISOString());
    if (error) throw error;
    for (const org of (data as Org[] | null) ?? []) {
      const etapa = org.asaas_subscription_id ? null : trialStage(org, now);
      if (!etapa) continue;
      if (sent + failed.length >= MAX_PER_RUN) break;
      const key: Sent = { organization_id: org.id, etapa, fim_do_teste: diaEmSaoPaulo(new Date(org.trial_ends_at)) };
      let claimed = false;
      try {
        // Quem grava a linha é quem manda: duas chamadas juntas não repetem o e-mail.
        const mine = await db
          .from("trial_emails")
          .upsert(key, { onConflict: "organization_id,etapa,fim_do_teste", ignoreDuplicates: true })
          .select("etapa");
        if (mine.error) throw mine.error;
        if (!mine.data?.length) continue;
        claimed = true;
        const to = await recipient(db, org.id);
        if (!to) {
          // Pode confirmar o e-mail depois: tenta de novo na próxima chamada.
          await release(db, key);
          continue;
        }
        const [pessoas, concluidas] = await Promise.all([contarPessoas(org.id), completedSince(db, org.id)]);
        await send(apiKey, to.email, trialEmail(etapa, { nome: to.nome, pessoas, concluidas, diasRestantes: trialDaysLeft(org.trial_ends_at, now) }));
        sent++;
        await new Promise((r) => setTimeout(r, pauseMs));
      } catch (e) {
        failed.push((e as { message?: string })?.message ?? String(e));
        if (claimed) await release(db, key);
      }
    }
  } catch (e) {
    failed.push((e as { message?: string })?.message ?? String(e));
  }
  if (failed.length) console.error("e-mails do teste:", [...new Set(failed)].join("; "));
  await run.finish(
    `e-mails do teste: ${sent} enviados${failed.length ? `, ${failed.length} falhas (${[...new Set(failed)].slice(0, 3).join("; ")})` : ""}`
  );
  return { status: 204 };
}
