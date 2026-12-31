/**
 * Avisos com o sistema fechado. O relógio do banco (migração
 * 20261225120000_avisos_no_aparelho.sql) chama quando alguém tem algo a
 * receber; aqui se decide o que sai, com as mesmas regras das telas, e se envia
 * para os aparelhos da pessoa.
 *
 * Ninguém é avisado duas vezes: quem grava a chave do aviso em notification_log
 * é quem mostra, seja o servidor ou uma tela aberta.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingTable, signState, verifyState, type AppUser } from "./auth.js";
import { assignedDrafts, dailyDrafts, fetchShares, goalDrafts, shareDrafts, teamDrafts } from "./notificationData.js";
import {
  LATE_MIN,
  SNOOZE_MIN,
  billingAlerts,
  canReceive,
  dueReminders,
  isQuiet,
  logKey,
  logRows,
  minutesOfDay,
  newsSince,
  parseMinutes,
  parsePrefs,
  salesAlerts,
  snoozedReminders,
  type CompanyAccess,
  type Draft,
  type LogRow,
  type NotificationPrefs,
  type TaskLite,
} from "./notificationRules.js";
import { getSupabaseAdmin } from "./supabaseAdmin.js";
import { fetchTasksFrom, toIso } from "./tasks.js";
import { parseDevice, sendPush, type PushDevice, type PushMessage } from "./webPush.js";

const HOME = "/inicio";
/** Mais avisos do que isto de uma vez viram um resumo. */
const MAX_AT_ONCE = 3;
/** Resumo da manhã e fechamento: depois disso, já não interessa receber. */
const DAILY_WITHIN_MIN = 3 * 60;
/** O que já foi avisado, para não repetir: as chaves de hoje trazem o dia no nome. */
const RECENT_MS = 36 * 3_600_000;
/** Quem está sem acesso só volta a ser conferido depois disso. */
const RECHECK_MS = 15 * 60_000;
/** Pessoas atendidas ao mesmo tempo. */
const PARALLEL = 8;
const MAX_DEVICES = 10;
const DEFAULT_ZONE = "America/Sao_Paulo";

export type Answer = { status: number; body?: unknown };

const NOT_READY: Answer = { status: 503, body: { error: "Os avisos no aparelho ainda não foram ligados neste servidor." } };

const later = (ms: number) => new Date(Date.now() + ms).toISOString();

/** Relógio de parede da pessoa: um Date cujos campos locais são a hora no fuso dela. */
export function wallClock(at: Date, zone: string): Date {
  const read = (timeZone: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    }).formatToParts(at);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = read(zone);
  } catch {
    parts = read(DEFAULT_ZONE);
  }
  const n = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
}

/* ------------------------------------------------------------------ */
/* Quem                                                                 */
/* ------------------------------------------------------------------ */

type Device = PushDevice & { id: string; som: boolean };

type Person = {
  id: string;
  authId: string | null;
  role: string | null;
  aprovado: boolean | null;
  organizationId: string | null;
  access: Extract<CompanyAccess, object>;
  /** Assinatura da empresa, para os avisos de plano e pagamento. */
  billing: Parameters<typeof billingAlerts>[0];
  prefs: NotificationPrefs;
  zone: string;
  /** Novidades de antes de ligar os avisos não interessam. */
  since: number;
  devices: Device[];
};

function rowsOf<T>(r: { data: unknown; error: { message: string } | null }): T[] {
  if (r.error) throw r.error;
  return (r.data as T[] | null) ?? [];
}

async function loadPeople(db: SupabaseClient, ids: string[]): Promise<Person[]> {
  type UserRow = { id: string; auth_id: string | null; role: string | null; aprovado: boolean | null; organization_id: string | null };
  type OrgRow = {
    id: string;
    status: string;
    plano: string;
    trial_ends_at: string | null;
    pago_ate: string | null;
    assinatura_status: string | null;
    asaas_subscription_id: string | null;
  };
  const [users, prefs, devices, owners] = await Promise.all([
    db.from("users").select("id, auth_id, role, aprovado, organization_id").in("id", ids).then(rowsOf<UserRow>),
    db.from("notification_prefs").select("user_id, prefs, fuso, created_at").in("user_id", ids)
      .then(rowsOf<{ user_id: string; prefs: unknown; fuso: string; created_at: string }>),
    db.from("notification_devices").select("id, user_id, endpoint, p256dh, auth, som").in("user_id", ids)
      .then(rowsOf<Device & { user_id: string }>),
    db.from("platform_admins").select("user_id").in("user_id", ids).then(rowsOf<{ user_id: string }>),
  ]);
  const orgIds = [...new Set(users.map((u) => u.organization_id).filter((id): id is string => Boolean(id)))];
  const orgs = orgIds.length
    ? await db
        .from("organizations")
        .select("id, status, plano, trial_ends_at, pago_ate, assinatura_status, asaas_subscription_id")
        .in("id", orgIds)
        .then(rowsOf<OrgRow>)
    : [];

  return users.flatMap((u): Person[] => {
    const p = prefs.find((x) => x.user_id === u.id);
    if (!p) return [];
    const o = orgs.find((x) => x.id === u.organization_id);
    const company = o && {
      status: o.status,
      plano: o.plano,
      trialEndsAt: o.trial_ends_at,
      pagoAte: o.pago_ate,
      assinaturaStatus: o.assinatura_status,
      temAssinatura: Boolean(o.asaas_subscription_id),
    };
    return [
      {
        id: u.id,
        authId: u.auth_id,
        role: u.role,
        aprovado: u.aprovado,
        organizationId: o?.id ?? null,
        access: { isPlatformAdmin: owners.some((a) => a.user_id === u.id), organization: company ?? null },
        billing: company ?? null,
        prefs: parsePrefs(p.prefs),
        zone: p.fuso,
        since: newsSince(new Date(p.created_at).getTime()),
        devices: devices.filter((d) => d.user_id === u.id),
      },
    ];
  });
}

/* ------------------------------------------------------------------ */
/* O quê                                                                */
/* ------------------------------------------------------------------ */

async function newOnes(db: SupabaseClient, userId: string, drafts: Draft[]): Promise<Draft[]> {
  if (drafts.length === 0) return [];
  const known = await db
    .from("notification_log")
    .select("key")
    .eq("user_id", userId)
    .in("key", drafts.map((d) => d.keys[0]))
    .then(rowsOf<{ key: string }>);
  const have = new Set(known.map((k) => k.key));
  return drafts.filter((d) => !have.has(d.keys[0]));
}

async function salesDrafts(db: SupabaseClient, p: Person): Promise<Draft[]> {
  const since = new Date(p.since).toISOString();
  const [leads, orgs] = await Promise.all([
    db.from("leads").select("id, created_at, nome, empresa, plano, status").eq("status", "novo").gt("created_at", since)
      .then(rowsOf<Parameters<typeof salesAlerts>[0]["leads"][number]>),
    db.from("organizations").select("id, nome, created_at").gt("created_at", since)
      .then(rowsOf<{ id: string; nome: string; created_at: string }>),
  ]);
  const others = orgs.filter((o) => o.id !== p.organizationId);
  const admins = others.length
    ? await db
        .from("users")
        .select("nome, organization_id")
        .eq("role", "admin")
        .in("organization_id", others.map((o) => o.id))
        .order("created_at", { ascending: true })
        .then(rowsOf<{ nome: string | null; organization_id: string }>)
    : [];
  return salesAlerts({
    leads,
    orgs: others.map((o) => ({
      id: o.id,
      nome: o.nome,
      createdAt: o.created_at,
      adminNome: admins.find((a) => a.organization_id === o.id)?.nome ?? null,
    })),
    since: p.since,
  });
}

/** O que não tem hora marcada: conferido a cada 15 minutos. */
async function slowDrafts(
  db: SupabaseClient,
  p: Person,
  now: Date,
  today: string,
  sent: (key: string) => boolean
): Promise<Draft[]> {
  const jobs: Promise<Draft[]>[] = [];
  if (p.prefs.assigned) {
    // `sent` só conhece as últimas horas. Atividade mais antiga que isso fica para a tela avisar.
    const since = Math.max(p.since, now.getTime() - RECENT_MS);
    jobs.push(assignedDrafts(db, { meId: p.id, organizationId: p.organizationId, today, since, sent }));
  }
  if (p.prefs.goals) jobs.push(goalDrafts(db, { meId: p.id, today, since: p.since }));
  if (p.prefs.shareRequests && p.organizationId) {
    const mine = { meId: p.id, organizationId: p.organizationId, since: p.since };
    jobs.push(
      fetchShares(db, p.id).then((rows) => shareDrafts(db, { ...mine, rows, isNew: (d) => newOnes(db, p.id, d) }))
    );
  }
  if (p.role === "admin" && p.organizationId) {
    if (p.prefs.team) jobs.push(teamDrafts(db, { meId: p.id, organizationId: p.organizationId, since: p.since }));
    if (p.prefs.billing) jobs.push(Promise.resolve(billingAlerts(p.billing, now, (d) => wallClock(d, p.zone))));
  }
  if (p.access.isPlatformAdmin && p.prefs.sales) jobs.push(salesDrafts(db, p));
  // Um assunto que falhar não atrapalha os outros.
  const done = await Promise.allSettled(jobs);
  for (const r of done) if (r.status === "rejected") console.error("avisos: consulta", r.reason);
  return done.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}

/** Tudo o que há para avisar a esta pessoa agora, menos o que já foi avisado. */
async function draftsFor(db: SupabaseClient, p: Person, full: boolean, now: Date): Promise<{ drafts: Draft[]; nothing: string[] }> {
  const local = wallClock(now, p.zone);
  const today = toIso(local);
  const [tasks, recent, snoozed] = await Promise.all([
    fetchTasksFrom(db, { userIds: [p.id], from: today, to: today }) as Promise<TaskLite[]>,
    db.from("notification_log").select("key").eq("user_id", p.id).gte("created_at", later(-RECENT_MS))
      .then(rowsOf<{ key: string }>),
    db.from("notification_snoozes").select("task_id, avisar_em").eq("user_id", p.id).lte("avisar_em", now.toISOString())
      .then(rowsOf<{ task_id: string; avisar_em: string }>),
  ]);
  const sent = new Set(recent.map((r) => r.key));
  const done = (key: string) => sent.has(key);

  const reminders = p.prefs.reminders
    ? dueReminders({ tasks, now: local, leadMin: p.prefs.leadMin, href: HOME, sent: done })
    : [];
  const again = snoozedReminders(
    snoozed.map((s) => ({ taskId: s.task_id, at: new Date(s.avisar_em).getTime() })),
    tasks,
    HOME
  );
  const daily = await dailyDrafts(db, {
    meId: p.id,
    organizationId: p.organizationId,
    prefs: p.prefs,
    tasks,
    now: local,
    done,
    within: DAILY_WITHIN_MIN,
  });
  const slow = full ? await slowDrafts(db, p, now, today, done) : [];
  return { drafts: [...reminders, ...again, ...daily.drafts, ...slow], nothing: daily.nothing };
}

/** Grava no registro o que ainda não estava lá e devolve as chaves gravadas agora. */
async function record(db: SupabaseClient, rows: LogRow[]): Promise<Set<string>> {
  if (rows.length === 0) return new Set();
  const saved = await db
    .from("notification_log")
    .upsert(rows, { onConflict: "user_id,key", ignoreDuplicates: true })
    .select("key")
    .then(rowsOf<{ key: string }>);
  return new Set(saved.map((r) => r.key));
}

/* ------------------------------------------------------------------ */
/* Envio                                                                */
/* ------------------------------------------------------------------ */

function ttlOf(d: Draft, local: Date): number {
  const key = d.keys[0];
  if (d.kind !== "reminder") return d.kind === "briefing" || d.kind === "wrapup" ? 3 * 3600 : 24 * 3600;
  const at = key.startsWith("reminder:") ? parseMinutes(key.slice(-5)) : null;
  // Lembrete que chega muito depois da hora só atrapalha.
  return at === null ? LATE_MIN * 60 : Math.max(60, (at + LATE_MIN - minutesOfDay(local)) * 60);
}

/** Vale por um dia, só para esta pessoa e esta atividade. */
const TOKEN_MS = 24 * 3_600_000;

function messageFor(userId: string, d: Draft, local: Date, som: boolean): PushMessage {
  const row = logRows(userId, d)[0];
  const task = row.action?.type === "task" ? row.action : null;
  return {
    payload: JSON.stringify({
      title: row.title,
      body: row.body ?? undefined,
      tag: row.key,
      href: row.href ?? HOME,
      silent: !som,
      ...(task ? { task, token: signState({ t: "aviso", u: userId, a: task.id }) } : {}),
    }),
    ttl: ttlOf(d, local),
    urgency: d.kind === "reminder" ? "high" : "normal",
  };
}

type Delivery = { ok: number; failed: string[]; tryAgain: boolean };

/** Manda os avisos a todos os aparelhos. Aparelho que não existe mais sai da lista. */
async function sendTo(db: SupabaseClient, devices: Device[], messages: (d: Device) => PushMessage[]): Promise<Delivery> {
  const out: Delivery = { ok: 0, failed: [], tryAgain: false };
  let gone = 0;
  await Promise.all(
    devices.map(async (d) => {
      for (const m of messages(d)) {
        const r = await sendPush(d, m);
        if (r.status === "ok") {
          out.ok++;
          continue;
        }
        out.failed.push(r.detail ?? r.status);
        if (r.status === "gone") {
          gone++;
          await db.from("notification_devices").delete().eq("id", d.id);
        } else {
          await db.from("notification_devices").update({ ultimo_erro: (r.detail ?? r.status).slice(0, 300) }).eq("id", d.id);
          if (r.status === "retry") out.tryAgain = true;
        }
        return;
      }
    })
  );
  // Todos os aparelhos saíram: quem avisa volta a ser a tela, quando a pessoa abrir.
  if (gone === devices.length) out.tryAgain = true;
  return out;
}

/** Lembretes adiados que já foram tratados saem da lista. */
async function clearSnoozes(db: SupabaseClient, p: Person, now: Date): Promise<void> {
  await db.from("notification_snoozes").delete().eq("user_id", p.id).lte("avisar_em", now.toISOString());
}

async function attend(db: SupabaseClient, p: Person, full: boolean, now: Date): Promise<Delivery & { notices: number }> {
  const none = { ok: 0, failed: [], tryAgain: false, notices: 0 };
  if (!canReceive(p, p.access)) {
    await db.from("notification_prefs").update({ pausado_ate: later(RECHECK_MS) }).eq("user_id", p.id);
    return none;
  }
  const { drafts, nothing } = await draftsFor(db, p, full, now);
  const saved = await record(db, [...drafts.flatMap((d) => logRows(p.id, d)), ...nothing.map((k) => logKey(p.id, k))]);
  const mine = drafts.filter((d) => d.keys.some((k) => saved.has(k)));
  const local = wallClock(now, p.zone);
  // Em silêncio, o aviso fica só no sino.
  if (mine.length === 0 || isQuiet(p.prefs, now, local)) {
    await clearSnoozes(db, p, now);
    return none;
  }

  const shown = mine.length > MAX_AT_ONCE ? mine.slice(0, MAX_AT_ONCE - 1) : mine;
  const rest = mine.length - shown.length;
  const more: Draft = { keys: ["resumo"], kind: "system", title: `Mais ${rest} avisos`, href: HOME };
  const result = await sendTo(db, p.devices, (d) => [
    ...shown.map((n) => messageFor(p.id, n, local, d.som)),
    ...(rest > 0 ? [messageFor(p.id, more, local, false)] : []),
  ]);

  if (result.ok === 0 && result.tryAgain) {
    // Ninguém recebeu: devolve, para tentar no próximo minuto ou para a tela avisar.
    await db.from("notification_log").delete().eq("user_id", p.id).in("key", mine.flatMap((d) => d.keys));
    return { ...result, notices: 0 };
  }
  await clearSnoozes(db, p, now);
  return { ...result, notices: mine.length };
}

type Run = { completo: boolean; pessoas: string[]; finish: (resultado: string) => Promise<void> };

/**
 * Uma chamada do relógio do banco. O id só existe lá e vale uma vez: quem não o
 * conhece não consegue disparar nada.
 */
export async function claimRun(db: SupabaseClient, runId: unknown): Promise<Run | null> {
  if (typeof runId !== "string" || !/^[0-9a-f-]{36}$/i.test(runId)) return null;
  const { data, error } = await db
    .from("notification_runs")
    .update({ started_at: new Date().toISOString() })
    .eq("id", runId)
    .is("started_at", null)
    .gt("created_at", later(-5 * 60_000))
    .select("completo, pessoas")
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    ...(data as { completo: boolean; pessoas: string[] }),
    finish: async (resultado) => {
      await db
        .from("notification_runs")
        .update({ finished_at: new Date().toISOString(), resultado: resultado.slice(0, 500) })
        .eq("id", runId);
    },
  };
}

export async function runNotices(runId: unknown): Promise<Answer> {
  const db = getSupabaseAdmin();
  const run = await claimRun(db, runId);
  if (!run) return { status: 403 };

  const now = new Date();
  const total = { people: 0, notices: 0, ok: 0, failed: [] as string[] };
  let problem = "";
  try {
    for (let i = 0; i < run.pessoas.length; i += 100) {
      const queue = await loadPeople(db, run.pessoas.slice(i, i + 100));
      const worker = async () => {
        for (let p = queue.shift(); p; p = queue.shift()) {
          if (p.devices.length === 0) continue;
          total.people++;
          try {
            const r = await attend(db, p, run.completo, now);
            total.notices += r.notices;
            total.ok += r.ok;
            total.failed.push(...r.failed);
          } catch (e) {
            // Uma pessoa com problema não atrapalha as outras.
            problem = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
            console.error("avisos: pessoa", problem);
          }
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
    }
  } catch (e) {
    problem = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
    console.error("avisos:", problem);
  }
  const text = [
    `${total.people} pessoas, ${total.notices} avisos, ${total.ok} envios`,
    total.failed.length ? `${total.failed.length} falhas (${[...new Set(total.failed)].slice(0, 3).join("; ")})` : "",
    problem ? `erro: ${problem}` : "",
  ];
  await run.finish(text.filter(Boolean).join(", "));
  return { status: 204 };
}

/* ------------------------------------------------------------------ */
/* Aparelhos                                                            */
/* ------------------------------------------------------------------ */

function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Inscreve este aparelho. Também serve para atualizar o som. */
export async function registerDevice(user: AppUser, body: Record<string, unknown>): Promise<Answer> {
  const device = parseDevice(body);
  if (!device) {
    // O endereço em si é secreto; só o serviço ajuda a entender o que faltou aceitar.
    console.error("avisos: aparelho recusado", /^https:\/\/([^/]+)/.exec(text(body.endpoint, 200))?.[1] ?? "sem endereço");
    return { status: 400, body: { error: "Este navegador não recebe avisos com o sistema fechado." } };
  }
  const db = getSupabaseAdmin();
  const others = await db.from("notification_devices").select("id").eq("user_id", user.appId).limit(1);
  if (isMissingTable(others.error)) return NOT_READY;
  if (others.error) throw others.error;
  const { error } = await db.from("notification_prefs").upsert(
    {
      user_id: user.appId,
      fuso: text(body.fuso, 60) || DEFAULT_ZONE,
      // Quem acabou de ativar está com o sistema na frente.
      pausado_ate: later(100_000),
      // Com outro aparelho ativado, as escolhas da pessoa já estão no banco.
      ...(others.data?.length ? {} : { prefs: parsePrefs(body.prefs) }),
    },
    { onConflict: "user_id" }
  );
  if (error) throw error;

  // O mesmo navegador com outra conta: o aparelho passa a ser de quem entrou.
  const saved = await db
    .from("notification_devices")
    .upsert(
      {
        ...device,
        user_id: user.appId,
        aparelho: text(body.aparelho, 80) || "Aparelho",
        som: body.som !== false,
        ultimo_erro: null,
      },
      { onConflict: "endpoint" }
    )
    .select("id")
    .single();
  if (saved.error) throw saved.error;

  const all = await db.from("notification_devices").select("id").eq("user_id", user.appId).order("created_at", { ascending: false })
    .then(rowsOf<{ id: string }>);
  const id = (saved.data as { id: string }).id;
  const extra = all.filter((d) => d.id !== id).slice(MAX_DEVICES - 1).map((d) => d.id);
  if (extra.length) await db.from("notification_devices").delete().in("id", extra);
  return { status: 200, body: { id } };
}

/**
 * Tira o aparelho da lista. Não exige login porque roda depois de sair da
 * conta; quem conhece o endereço é só o próprio navegador.
 */
export async function forgetDevice(body: Record<string, unknown>): Promise<Answer> {
  const endpoint = text(body.endpoint, 1000);
  if (!endpoint) return { status: 400 };
  const { error } = await getSupabaseAdmin().from("notification_devices").delete().eq("endpoint", endpoint);
  if (error && !isMissingTable(error)) throw error;
  return { status: 204 };
}

/** Manda um aviso de teste a este aparelho, com tempo para a pessoa sair do sistema. */
export async function testDevice(user: AppUser, body: Record<string, unknown>, waitMs = 5000): Promise<Answer> {
  const db = getSupabaseAdmin();
  const { data, error } = await db
    .from("notification_devices")
    .select("id, endpoint, p256dh, auth, som")
    .eq("user_id", user.appId)
    .eq("endpoint", text(body.endpoint, 1000))
    .maybeSingle();
  if (error) throw error;
  const device = data as Device | null;
  if (!device) return { status: 404, body: { error: "Este aparelho não está mais inscrito. Ative os avisos de novo." } };
  await new Promise((r) => setTimeout(r, waitMs));
  const payload = JSON.stringify({
    title: "Aviso de teste",
    body: "É assim que os avisos do Coffe Planner chegam com o sistema fechado.",
    tag: "teste",
    href: "/configuracoes?aba=notificacoes",
    silent: !device.som,
  });
  const r = await sendTo(db, [device], () => [{ payload, ttl: 300, urgency: "high" }]);
  if (r.ok > 0) return { status: 200, body: { ok: true } };
  console.error("avisos: teste", r.failed.join("; "));
  return { status: 502, body: { error: "O aviso de teste não saiu. Tente de novo em alguns minutos." } };
}

/** Botão do aviso tocado com o sistema fechado: conclui ou adia sem precisar abrir. */
export async function answerNotice(body: Record<string, unknown>): Promise<Answer> {
  const pass = verifyState<{ t?: string; u?: string; a?: string }>(text(body.token, 1000), TOKEN_MS);
  if (!pass || pass.t !== "aviso" || !pass.u || !pass.a) {
    return { status: 403, body: { error: "Este aviso venceu." } };
  }
  const db = getSupabaseAdmin();
  const [person] = await loadPeople(db, [pass.u]);
  if (!person || !canReceive(person, person.access)) return { status: 403, body: { error: "Sem acesso." } };

  if (body.fazer === "concluir") {
    const { data, error } = await db.from("atividades").update({ completed: true }).eq("id", pass.a).eq("user_id", pass.u).select("id");
    if (error) throw error;
    if (!data?.length) return { status: 404, body: { error: "Essa atividade não existe mais." } };
    await db.from("notification_snoozes").delete().eq("user_id", pass.u).eq("task_id", pass.a);
    return { status: 200, body: { ok: true } };
  }
  if (body.fazer === "adiar") {
    const at = later(SNOOZE_MIN * 60_000);
    const { error } = await db
      .from("notification_snoozes")
      .upsert({ user_id: pass.u, task_id: pass.a, avisar_em: at }, { onConflict: "user_id,task_id" });
    if (error) throw error;
    return { status: 200, body: { ok: true, at } };
  }
  return { status: 400 };
}
