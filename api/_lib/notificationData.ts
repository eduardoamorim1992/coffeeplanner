/**
 * Consultas das notificações, as mesmas para as telas e para o servidor. Nas
 * telas, o banco só devolve o que a pessoa pode ver. O servidor enxerga tudo,
 * por isso sempre passa `organizationId`: o que for de outra empresa fica fora.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  NEWS_DAYS,
  assignedAlerts,
  assignedKey,
  briefing,
  newGoalAlerts,
  goalAlerts,
  isPast,
  lastWorkday,
  minutesOfDay,
  parseMinutes,
  shareAlerts,
  teamAlerts,
  wrapUp,
  type AssignedLite,
  type Draft,
  type GoalLite,
  type NotificationPrefs,
  type PersonLite,
  type ShareLite,
  type TaskLite,
} from "./notificationRules.js";
import { MISSING_COLUMN, addDaysIso, fetchAllPages, fetchTasksFrom, summarizeTasks, toIso } from "./tasks.js";

/** Quem é da empresa, com o nome. Sem `organizationId`, vale o que o banco deixar ver. */
async function peopleById(
  db: SupabaseClient,
  ids: string[],
  organizationId?: string | null
): Promise<Map<string, string | null>> {
  if (ids.length === 0) return new Map();
  let q = db.from("users").select("id, nome").in("id", ids);
  if (organizationId) q = q.eq("organization_id", organizationId);
  const { data, error } = await q;
  if (error) throw error;
  return new Map(((data as PersonLite[] | null) ?? []).map((p) => [p.id, p.nome]));
}

/* ------------------------------------------------------------------ */
/* Resumo da manhã e fechamento do dia                                  */
/* ------------------------------------------------------------------ */

type Mine = { meId: string; organizationId?: string | null };

async function briefingDraft(db: SupabaseClient, p: Mine & { tasks: TaskLite[]; now: Date }): Promise<Draft | null> {
  const iso = toIso(p.now);
  const { iso: workday, label } = lastWorkday(iso);
  const [late, managed] = await Promise.all([
    db
      .from("atividades")
      .select("id", { count: "exact", head: true })
      .eq("user_id", p.meId)
      .eq("completed", false)
      .gte("data", addDaysIso(iso, -90))
      .lt("data", iso),
    db.from("user_managers").select("user_id").eq("manager_id", p.meId),
  ]);
  if (late.error) throw late.error;
  let ids = ((managed.data as { user_id: string }[] | null) ?? []).map((r) => r.user_id);
  if (p.organizationId) ids = [...(await peopleById(db, ids, p.organizationId)).keys()];
  const team = summarizeTasks(await fetchTasksFrom(db, { userIds: ids, from: workday, to: workday }));
  return briefing({
    tasks: p.tasks,
    overdue: late.count ?? 0,
    now: p.now,
    team: { total: team.total, done: team.completed, label },
  });
}

/**
 * Cada um é avaliado uma vez por dia. `nothing` são os que não tinham o que
 * dizer: ficam registrados do mesmo jeito, para não conferir de novo.
 */
export async function dailyDrafts(
  db: SupabaseClient,
  p: Mine & {
    prefs: NotificationPrefs;
    tasks: TaskLite[];
    now: Date;
    done: (key: string) => boolean;
    /** Só até tantos minutos depois do horário escolhido. */
    within?: number;
  }
): Promise<{ drafts: Draft[]; nothing: string[] }> {
  const iso = toIso(p.now);
  const drafts: Draft[] = [];
  const nothing: string[] = [];
  const add = (key: string, d: Draft | null) => (d ? drafts.push(d) : nothing.push(key));
  const due = (time: string) =>
    isPast(time, p.now) && minutesOfDay(p.now) - (parseMinutes(time) as number) < (p.within ?? Infinity);

  const closing = p.prefs.wrapUp && isPast(p.prefs.wrapUpTime, p.now);
  if (p.prefs.briefing && due(p.prefs.briefingTime) && !p.done(`briefing:${iso}`)) {
    // Primeiro acesso só no fim do dia: o fechamento já diz tudo.
    add(`briefing:${iso}`, closing ? null : await briefingDraft(db, p));
  }
  if (closing && due(p.prefs.wrapUpTime) && !p.done(`wrapup:${iso}`)) {
    add(`wrapup:${iso}`, wrapUp({ tasks: p.tasks, now: p.now }));
  }
  return { drafts, nothing };
}

/* ------------------------------------------------------------------ */
/* Atividades que o gestor criou para mim                               */
/* ------------------------------------------------------------------ */

/** `sent`: o que já foi avisado. A que já está concluída não é novidade. */
export async function assignedDrafts(
  db: SupabaseClient,
  p: Mine & { today: string; since: number; sent: (key: string) => boolean }
): Promise<Draft[]> {
  let rows: AssignedLite[];
  try {
    rows = await fetchAllPages<AssignedLite>((from, to) =>
      db
        .from("atividades")
        .select("titulo, data, hora, criado_por, criado_em")
        .eq("user_id", p.meId)
        .eq("completed", false)
        // Sem quem criou (as de antes da migração), a comparação não acha a linha.
        .neq("criado_por", p.meId)
        .gt("criado_em", new Date(p.since).toISOString())
        .gte("data", addDaysIso(p.today, -NEWS_DAYS))
        .order("criado_em", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to)
    );
  } catch (err) {
    // Banco sem a migração: ninguém cria na agenda dos outros, então não há o que avisar.
    if ((err as { code?: string } | null)?.code === MISSING_COLUMN) return [];
    throw err;
  }
  const tasks = rows.filter((t) => !p.sent(assignedKey(t)));
  const names = await peopleById(db, [...new Set(tasks.map((t) => t.criado_por))], p.organizationId);
  return assignedAlerts({ tasks, names, today: p.today });
}

/* ------------------------------------------------------------------ */
/* Compartilhamentos, metas e equipe                                    */
/* ------------------------------------------------------------------ */

export async function fetchShares(db: SupabaseClient, meId: string): Promise<ShareLite[]> {
  const { data, error } = await db
    .from("activity_share_requests")
    .select("id, requester_id, target_id, status, responded_at")
    .or(`target_id.eq.${meId},requester_id.eq.${meId}`);
  if (error) throw error;
  return (data as ShareLite[] | null) ?? [];
}

/** `isNew` diz quais assuntos ainda não foram avisados: os nomes só são buscados se sobrar algum. */
export async function shareDrafts(
  db: SupabaseClient,
  p: Mine & { rows: ShareLite[]; since: number; isNew: (drafts: Draft[]) => Draft[] | Promise<Draft[]> }
): Promise<Draft[]> {
  const pick = (rows: ShareLite[], names: Map<string, string | null>) =>
    p.isNew(shareAlerts({ rows, meId: p.meId, names, since: p.since }));
  if ((await pick(p.rows, new Map())).length === 0) return [];

  const other = (r: ShareLite) => (r.requester_id === p.meId ? r.target_id : r.requester_id);
  const names = await peopleById(db, [...new Set(p.rows.map(other))], p.organizationId);
  return pick(p.organizationId ? p.rows.filter((r) => names.has(other(r))) : p.rows, names);
}

export async function goalDrafts(
  db: SupabaseClient,
  p: { meId: string; today: string; since: number }
): Promise<Draft[]> {
  const href = `/user/${p.meId}?ver=metas`;
  const [near, fresh] = await Promise.all([
    db
      .from("okrs")
      .select("id, objective, target_date, completed")
      .eq("user_id", p.meId)
      .gte("target_date", addDaysIso(p.today, -7))
      .lte("target_date", addDaysIso(p.today, 7)),
    // Sem quem criou (metas antigas), a comparação não acha a linha: não é novidade.
    db
      .from("okrs")
      .select("id, objective, created_by, completed")
      .eq("user_id", p.meId)
      .neq("created_by", p.meId)
      .gt("created_at", new Date(p.since).toISOString()),
  ]);
  if (near.error) throw near.error;
  if (fresh.error) throw fresh.error;
  type Row = GoalLite & { completed: boolean | null; created_by: string | null };
  const open = (rows: unknown) => ((rows as Row[] | null) ?? []).filter((g) => !g.completed);
  const news = open(fresh.data);
  const names = await peopleById(db, [...new Set(news.flatMap((g) => (g.created_by ? [g.created_by] : [])))]);
  return [...newGoalAlerts({ goals: news, names, href }), ...goalAlerts(open(near.data), p.today, href)];
}

export async function teamDrafts(db: SupabaseClient, p: Mine & { since: number }): Promise<Draft[]> {
  let q = db
    .from("users")
    .select("id, nome, aprovado, created_at")
    .or(`aprovado.eq.false,created_at.gt."${new Date(p.since).toISOString()}"`);
  // O dono da plataforma enxerga outras empresas; aqui só interessa a dele.
  if (p.organizationId) q = q.eq("organization_id", p.organizationId);
  const { data, error } = await q;
  if (error) throw error;
  return teamAlerts((data as PersonLite[] | null) ?? [], p.meId, p.since);
}
