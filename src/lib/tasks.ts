/**
 * Regras e operações de atividades usadas pelas telas novas (Início, Tarefas,
 * Equipe) e pela janela "Nova atividade". As funções puras ficam no topo e têm
 * testes em tasks.test.ts. O que o servidor também usa está em api/_lib/tasks.ts.
 */
import {
  MISSING_COLUMN,
  addDaysIso,
  cleanTitle,
  fetchAllPages,
  fetchTasksFrom,
  isWorkday,
  normalizePriority,
  normalizeTime,
  parseIso,
  toIso,
  todayIso,
  type TaskQuery,
} from "../../api/_lib/tasks";
import { supabase } from "@/lib/supabase";
import { emitTasksChanged } from "@/lib/taskEvents";
import type { AtividadeRow, Prioridade, UserRow } from "@/types/db";

export {
  PAGE_SIZE,
  addDaysIso,
  cleanTitle,
  fetchAllPages,
  isWorkday,
  normalizePriority,
  normalizeTime,
  parseIso,
  relativeDayLabel,
  summarizeTasks,
  toIso,
  todayIso,
  type TaskSummary,
} from "../../api/_lib/tasks";

export type TaskRepeat = "none" | "weekdays" | "daily" | "weekly" | "monthly";

export const PRIORITIES: Prioridade[] = ["alta", "media", "baixa"];

export const PRIORITY_LABEL: Record<Prioridade, string> = {
  alta: "Alta",
  media: "Média",
  baixa: "Baixa",
};

export const REPEAT_LABEL: Record<TaskRepeat, string> = {
  none: "Não repetir",
  weekdays: "Dias úteis (4 semanas)",
  daily: "Todo dia (2 semanas)",
  weekly: "Toda semana (8 vezes)",
  monthly: "Todo mês (6 vezes)",
};

/* ------------------------------------------------------------------ */
/* Datas (sempre no fuso local, formato YYYY-MM-DD)                    */
/* ------------------------------------------------------------------ */

/** Segunda-feira da semana da data. */
export function startOfWeekIso(iso: string): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toIso(d);
}

export function startOfMonthIso(iso: string): string {
  const d = parseIso(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth(), 1));
}

export function endOfMonthIso(iso: string): string {
  const d = parseIso(iso);
  return toIso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** Último dia que os campos de data aceitam. */
export const MAX_DATE = "2100-12-31";

/** Data digitada: ano com dois dígitos vira 20xx; fora de 2000 a 2100 não vale (null). */
export function fixDate(iso: string): string | null {
  const m = /^(\d{4})-(\d{2}-\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]) < 100 ? Number(m[1]) + 2000 : Number(m[1]);
  return year >= 2000 && year <= 2100 ? `${year}-${m[2]}` : null;
}

export function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** Ontem, hoje ou amanhã: dias em que o rótulo é uma palavra, sem a data. */
export function isNamedDay(iso: string, today: string = todayIso()): boolean {
  return iso >= addDaysIso(today, -1) && iso <= addDaysIso(today, 1);
}

/* ------------------------------------------------------------------ */
/* Regras                                                              */
/* ------------------------------------------------------------------ */

/** Datas da atividade e das repetições (mesma regra da visão de semana). */
export function buildRecurringDates(startIso: string, repeat: TaskRepeat): string[] {
  if (repeat === "weekdays") {
    return Array.from({ length: 28 }, (_, i) => addDaysIso(startIso, i)).filter(isWorkday);
  }
  const base = parseIso(startIso);
  const out = [startIso];
  const push = (count: number, step: (dt: Date, i: number) => void) => {
    for (let i = 1; i <= count; i++) {
      const dt = new Date(base);
      step(dt, i);
      out.push(toIso(dt));
    }
  };
  if (repeat === "daily") push(13, (dt, i) => dt.setDate(dt.getDate() + i));
  else if (repeat === "weekly") push(7, (dt, i) => dt.setDate(dt.getDate() + 7 * i));
  else if (repeat === "monthly")
    // Dia 31 em mês curto vai para o último dia do mês (não "transborda").
    push(5, (dt, i) => {
      dt.setDate(1);
      dt.setMonth(base.getMonth() + i);
      const last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
      dt.setDate(Math.min(base.getDate(), last));
    });
  return out;
}

export function isOverdue(row: Pick<AtividadeRow, "data" | "completed">, today: string = todayIso()): boolean {
  return !row.completed && row.data < today;
}

export type TaskStatus = "concluida" | "pendente" | "atrasada";

export function taskStatus(row: Pick<AtividadeRow, "data" | "completed">, today: string = todayIso()): TaskStatus {
  if (row.completed) return "concluida";
  return row.data < today ? "atrasada" : "pendente";
}

export const STATUS_LABEL: Record<TaskStatus, string> = {
  concluida: "Concluída",
  pendente: "Pendente",
  atrasada: "Atrasada",
};

export type DayBar = { iso: string; total: number; done: number; pct: number };

/**
 * Barras da semana (7 dias a partir de `weekStart`). Cada dia é medido pelas
 * suas próprias atividades: tudo concluído = barra cheia, mesmo num dia com
 * poucas atividades.
 */
export function weekDayBars(rows: Pick<AtividadeRow, "data" | "completed">[], weekStart: string): DayBar[] {
  return Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysIso(weekStart, i);
    const doDia = rows.filter((r) => r.data === iso);
    const done = doDia.filter((r) => r.completed).length;
    const total = doDia.length;
    return { iso, total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  });
}

/** Ordena por data e hora (sem hora vai para o fim do dia). */
export function compareByDateTime(
  a: Pick<AtividadeRow, "data" | "hora">,
  b: Pick<AtividadeRow, "data" | "hora">
): number {
  if (a.data !== b.data) return a.data < b.data ? -1 : 1;
  const ha = normalizeTime(a.hora);
  const hb = normalizeTime(b.hora);
  if (ha === hb) return 0;
  if (!ha) return 1;
  if (!hb) return -1;
  return ha < hb ? -1 : 1;
}

export type TaskFilters = {
  status: "todas" | "pendentes" | "concluidas" | "atrasadas";
  prioridade: "todas" | Prioridade;
  q: string;
};

export function normalizeText(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function filterTasks<T extends Pick<AtividadeRow, "data" | "completed" | "titulo" | "prioridade">>(
  rows: T[],
  f: TaskFilters,
  today: string = todayIso()
): T[] {
  // Cada palavra da busca precisa aparecer no título (em qualquer ordem).
  const terms = normalizeText(f.q.trim()).split(/\s+/).filter(Boolean);
  return rows.filter((r) => {
    if (f.status === "pendentes" && r.completed) return false;
    if (f.status === "concluidas" && !r.completed) return false;
    if (f.status === "atrasadas" && !isOverdue(r, today)) return false;
    if (f.prioridade !== "todas" && normalizePriority(r.prioridade) !== f.prioridade) return false;
    if (terms.length) {
      const title = normalizeText(r.titulo || "");
      if (!terms.every((t) => title.includes(t))) return false;
    }
    return true;
  });
}

const MAX_MATCHES = 8;

/**
 * Atividades que combinam com a busca rápida: uma linha por título (a rotina se
 * repete todo dia), na data mais próxima de hoje; em empate, a que ainda vem.
 */
export function matchTasks(rows: AtividadeRow[], query: string, today: string = todayIso()): AtividadeRow[] {
  if (query.trim().length < 2) return [];
  const distance = (r: AtividadeRow) => Math.abs(Date.parse(r.data) - Date.parse(today));
  const best = new Map<string, AtividadeRow>();
  for (const r of filterTasks(rows, { status: "todas", prioridade: "todas", q: query }, today)) {
    const key = normalizeText(cleanTitle(r.titulo).trim());
    const cur = best.get(key);
    const d = cur ? distance(r) - distance(cur) : -1;
    if (!cur || d < 0 || (d === 0 && r.data > cur.data)) best.set(key, r);
  }
  return [...best.values()]
    .sort((a, b) => distance(a) - distance(b) || (a.data > b.data ? -1 : 1))
    .slice(0, MAX_MATCHES);
}

/* ------------------------------------------------------------------ */
/* Exportação CSV (abre direto no Excel em português)                  */
/* ------------------------------------------------------------------ */

export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(esc).join(";")).join("\r\n");
}

export function downloadCsv(filename: string, csv: string): void {
  // BOM para o Excel reconhecer acentos.
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ------------------------------------------------------------------ */
/* Aviso de mudança (as telas abertas recarregam)                      */
/* ------------------------------------------------------------------ */

export { emitTasksChanged, onTasksChanged } from "@/lib/taskEvents";

/* ------------------------------------------------------------------ */
/* Banco                                                               */
/* ------------------------------------------------------------------ */

let profilePromise: Promise<UserRow | null> | null = null;

/** Perfil (tabela users) de quem está logado. Guardado até a sessão mudar. */
export function getMyProfile(): Promise<UserRow | null> {
  if (!profilePromise) {
    profilePromise = (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      // Mesmo critério do menu lateral (e-mail); cai para o id da conta.
      if (user.email) {
        const { data } = await supabase.from("users").select("*").eq("email", user.email).maybeSingle();
        if (data) return data as UserRow;
      }
      const { data: byId } = await supabase.from("users").select("*").eq("id", user.id).maybeSingle();
      return (byId as UserRow | null) ?? null;
    })();
    // Sem perfil ou com erro de rede: tenta de novo na próxima chamada.
    profilePromise.then(
      (p) => {
        if (!p) profilePromise = null;
      },
      () => {
        profilePromise = null;
      }
    );
  }
  return profilePromise;
}

supabase.auth.onAuthStateChange((event) => {
  if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
    profilePromise = null;
  }
});

/** O banco já guarda quem criou? */
let hasCreator = true;

/** Atividades dos usuários no intervalo (inclusive), em páginas de 1000. */
export async function fetchTasks(opts: TaskQuery): Promise<AtividadeRow[]> {
  if (hasCreator) {
    try {
      return await fetchTasksFrom(supabase, opts, ", criado_por");
    } catch (err) {
      if ((err as { code?: string } | null)?.code !== MISSING_COLUMN) throw err;
      // Sem saber quem criou, as atividades continuam aparecendo.
      hasCreator = false;
    }
  }
  return fetchTasksFrom(supabase, opts);
}

/** Para quem vai a atividade: a minha agenda (`self`) e as de pessoas da minha equipe. */
export type Assignees = { self: boolean; ids: string[] };

export type NewTaskInput = {
  title: string;
  date: string;
  time?: string | null;
  priority: Prioridade;
  repeat: TaskRepeat;
  /** Sem isto, só a minha agenda. */
  who?: Assignees;
};

export async function createTasks(input: NewTaskInput): Promise<AtividadeRow[]> {
  const me = await getMyProfile();
  if (!me) throw new Error("Não foi possível identificar sua conta. Entre novamente.");
  const title = input.title.trim();
  if (!title) throw new Error("Dê um nome para a atividade.");
  const hora = normalizeTime(input.time);
  const dates = buildRecurringDates(input.date, input.repeat);
  const { self, ids } = input.who ?? { self: true, ids: [] };
  const owners = [...new Set([...(self ? [me.id] : []), ...ids])];
  return insertTasks(
    owners.map((user_id) =>
      dates.map((data) => ({ user_id, data, hora, titulo: title, prioridade: input.priority, completed: false }))
    ),
    me.id,
    "Não foi possível salvar a atividade."
  );
}

const ROWS_PER_INSERT = 500;

/**
 * Grava as atividades, um grupo por pessoa. As de uma pessoa vão juntas sempre
 * que cabem: criadas na mesma hora, viram um aviso só para ela.
 */
export async function insertTasks(
  groups: Omit<AtividadeRow, "id">[][],
  meId: string,
  message: string
): Promise<AtividadeRow[]> {
  const parts: Omit<AtividadeRow, "id">[][] = [];
  for (const group of groups) {
    for (let i = 0; i < group.length; i += ROWS_PER_INSERT) {
      const rows = group.slice(i, i + ROWS_PER_INSERT);
      const last = parts[parts.length - 1];
      if (last && last.length + rows.length <= ROWS_PER_INSERT) last.push(...rows);
      else parts.push(rows);
    }
  }
  const created: AtividadeRow[] = [];
  for (const rows of parts) {
    const { data, error } = await supabase.from("atividades").insert(rows).select();
    if (error) {
      // Não deixa uma cópia pela metade.
      if (created.length > 0) await deleteTasks(created.map((r) => r.id)).catch(() => undefined);
      const forOthers = rows.some((r) => r.user_id !== meId);
      throw new Error(error.code === "42501" && forOthers ? await refusedMessage() : message);
    }
    created.push(...((data as AtividadeRow[] | null) ?? []));
  }
  emitTasksChanged();
  return created;
}

/** O banco recusou criar para outra pessoa: ou ela saiu da equipe, ou a migração não rodou. */
async function refusedMessage(): Promise<string> {
  const { error } = await supabase.from("atividades").select("criado_por").limit(1);
  return error?.code === MISSING_COLUMN
    ? "Ainda não dá para criar na agenda da equipe: falta atualizar o banco de dados do sistema."
    : "Só o gestor cria na agenda da pessoa. Atualize a página e confira quem está na sua equipe.";
}

export async function updateTask(
  id: string,
  patch: Partial<Pick<AtividadeRow, "titulo" | "data" | "hora" | "prioridade" | "completed">>
): Promise<void> {
  const clean = { ...patch };
  if ("hora" in clean) clean.hora = normalizeTime(clean.hora);
  if (typeof clean.titulo === "string") {
    clean.titulo = clean.titulo.trim();
    if (!clean.titulo) throw new Error("Dê um nome para a atividade.");
  }
  const { data, error } = await supabase.from("atividades").update(clean).eq("id", id).select("id");
  if (error) throw new Error("Não foi possível salvar as alterações.");
  emitTasksChanged();
  if (!data?.length) throw new Error(GONE);
}

/** O banco não acusa erro quando nenhuma linha muda: sem conferir, a tela diria que salvou. */
const GONE = "Nada mudou: a atividade foi excluída ou você não tem mais acesso a ela.";

/** Os códigos vão no endereço da consulta, que tem limite de tamanho. */
const IDS_PER_REQUEST = 100;

/** Devolve quantas mudaram: as que o banco recusa ficam de fora sem dar erro. */
async function forIds(
  ids: string[],
  message: string,
  run: (part: string[]) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
  gone = GONE
): Promise<number> {
  if (ids.length === 0) return 0;
  let failed = false;
  let changed = 0;
  for (let i = 0; i < ids.length && !failed; i += IDS_PER_REQUEST) {
    const { data, error } = await run(ids.slice(i, i + IDS_PER_REQUEST));
    failed = Boolean(error);
    changed += data?.length ?? 0;
  }
  // Mesmo com erro no meio, as telas precisam mostrar o que já mudou.
  emitTasksChanged();
  if (failed) throw new Error(message);
  if (changed === 0) throw new Error(gone);
  return changed;
}

export async function setTasksCompleted(ids: string[], completed: boolean): Promise<void> {
  await forIds(ids, "Não foi possível atualizar as atividades.", (part) =>
    supabase.from("atividades").update({ completed }).in("id", part).select("id")
  );
}

export async function rescheduleTasks(ids: string[], date: string): Promise<void> {
  await forIds(ids, "Não foi possível reagendar as atividades.", (part) =>
    supabase.from("atividades").update({ data: date }).in("id", part).select("id")
  );
}

/** Devolve cada atividade à data que tinha (para o "Desfazer"). */
export async function restoreDates(rows: Pick<AtividadeRow, "id" | "data">[]): Promise<void> {
  const byDate = new Map<string, string[]>();
  for (const r of rows) byDate.set(r.data, [...(byDate.get(r.data) ?? []), r.id]);
  for (const [date, ids] of byDate) await rescheduleTasks(ids, date);
}

/** Muda todas de dia ou nenhuma: se falhar no meio, as que já mudaram voltam para a data delas. */
export async function moveTasks(rows: Pick<AtividadeRow, "id" | "data">[], date: string): Promise<void> {
  try {
    await rescheduleTasks(rows.map((r) => r.id), date);
  } catch (err) {
    if (rows.length > IDS_PER_REQUEST) await restoreDates(rows).catch(() => undefined);
    throw err;
  }
}

/** Devolve quantas saíram da agenda: as que o gestor criou ficam, se quem pede não é ele. */
export function deleteTasks(ids: string[]): Promise<number> {
  return forIds(
    ids,
    "Não foi possível excluir as atividades.",
    (part) => supabase.from("atividades").delete().in("id", part).select("id"),
    "Nada foi excluído: a atividade já não existe, ou foi o gestor que criou e só ele exclui."
  );
}

/** Muda nome, horário ou prioridade de várias atividades de uma vez. */
export async function updateTasks(ids: string[], patch: Pick<AtividadeRow, "titulo" | "hora" | "prioridade">): Promise<void> {
  const clean = { ...patch, titulo: patch.titulo.trim(), hora: normalizeTime(patch.hora) };
  await forIds(ids, "Não foi possível salvar as próximas atividades.", (part) =>
    supabase.from("atividades").update(clean).in("id", part).select("id")
  );
}

/**
 * Próximas atividades iguais a esta (mesmo dono, nome e horário), pendentes e em
 * datas seguintes: é assim que uma rotina repetida fica no banco.
 */
export async function fetchNextSame(id: string): Promise<string[]> {
  const { data: row, error } = await supabase
    .from("atividades")
    .select("user_id, titulo, hora, data")
    .eq("id", id)
    .maybeSingle();
  if (error || !row) return [];
  const rows = await fetchAllPages<{ id: string }>((from, to) => {
    let q = supabase
      .from("atividades")
      .select("id")
      .eq("user_id", row.user_id)
      .eq("titulo", row.titulo)
      .eq("completed", false)
      .gt("data", row.data);
    q = row.hora ? q.eq("hora", row.hora) : q.is("hora", null);
    return q.order("data", { ascending: true }).order("id", { ascending: true }).range(from, to);
  });
  return rows.map((r) => r.id);
}

/* ------------------------------------------------------------------ */
/* Períodos da lista de tarefas                                        */
/* ------------------------------------------------------------------ */

export type PeriodKey =
  | "hoje"
  | "semana"
  | "mes"
  | "proximos30"
  | "ultimos30"
  | "atrasadas"
  | "personalizado";

export const PERIOD_LABEL: Record<PeriodKey, string> = {
  hoje: "Hoje",
  semana: "Esta semana",
  mes: "Este mês",
  proximos30: "Próximos 30 dias",
  ultimos30: "Últimos 30 dias",
  atrasadas: "Atrasadas (90 dias)",
  personalizado: "Personalizado",
};

/** Intervalo de datas (inclusive) do período. Atrasadas = até ontem, nos últimos 90 dias (como no Início, no menu e nos avisos). */
export function periodRange(
  period: PeriodKey,
  today: string = todayIso(),
  custom?: { from?: string; to?: string }
): { from: string; to: string; onlyPending: boolean } {
  switch (period) {
    case "hoje":
      return { from: today, to: today, onlyPending: false };
    case "semana": {
      const from = startOfWeekIso(today);
      return { from, to: addDaysIso(from, 6), onlyPending: false };
    }
    case "mes":
      return { from: startOfMonthIso(today), to: endOfMonthIso(today), onlyPending: false };
    case "proximos30":
      return { from: today, to: addDaysIso(today, 30), onlyPending: false };
    case "ultimos30":
      return { from: addDaysIso(today, -30), to: today, onlyPending: false };
    case "atrasadas":
      return { from: addDaysIso(today, -90), to: addDaysIso(today, -1), onlyPending: true };
    case "personalizado": {
      const from = fixDate(custom?.from || "") ?? today;
      const end = fixDate(custom?.to || "");
      const to = end && end >= from ? end : from;
      return { from, to, onlyPending: false };
    }
  }
}
