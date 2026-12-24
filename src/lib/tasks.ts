/**
 * Regras e operações de atividades usadas pelas telas novas (Início, Tarefas,
 * Equipe) e pela janela "Nova atividade". As funções puras ficam no topo e têm
 * testes em tasks.test.ts.
 */
import { supabase } from "@/lib/supabase";
import { emitTasksChanged } from "@/lib/taskEvents";
import { getHolidayName } from "@/lib/holidays";
import type { AtividadeRow, Prioridade, UserRow } from "@/types/db";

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

export function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayIso(now: Date = new Date()): string {
  return toIso(now);
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIso(iso);
  d.setDate(d.getDate() + days);
  return toIso(d);
}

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

export function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** "Hoje", "Amanhã", "Ontem" ou "seg., 21 de dez." */
export function relativeDayLabel(iso: string, today: string = todayIso()): string {
  if (iso === today) return "Hoje";
  if (iso === addDaysIso(today, 1)) return "Amanhã";
  if (iso === addDaysIso(today, -1)) return "Ontem";
  // Longe de hoje e em outro ano, a data precisa do ano para não confundir.
  const far = iso.slice(0, 4) !== today.slice(0, 4) && Math.abs(Date.parse(iso) - Date.parse(today)) > 60 * 86_400_000;
  return parseIso(iso).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(far ? { year: "numeric" } : {}),
  });
}

/** Ontem, hoje ou amanhã: dias em que o rótulo é uma palavra, sem a data. */
export function isNamedDay(iso: string, today: string = todayIso()): boolean {
  return iso >= addDaysIso(today, -1) && iso <= addDaysIso(today, 1);
}

/* ------------------------------------------------------------------ */
/* Regras                                                              */
/* ------------------------------------------------------------------ */

export function normalizePriority(p: string | null | undefined): Prioridade {
  const v = String(p || "").toLowerCase();
  if (v.includes("alta")) return "alta";
  if (v.includes("baixa")) return "baixa";
  return "media";
}

/** "08:30:00" → "08:30"; vazio → null. */
export function normalizeTime(t: string | null | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

/** Segunda a sexta, sem feriado nacional. */
export function isWorkday(iso: string): boolean {
  const day = parseIso(iso).getDay();
  return day !== 0 && day !== 6 && getHolidayName(iso) === null;
}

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

export type TaskSummary = {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  /** 0–100; 0 quando não há atividades. */
  rate: number;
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

export function summarizeTasks(
  rows: Pick<AtividadeRow, "data" | "completed">[],
  today: string = todayIso()
): TaskSummary {
  let completed = 0;
  let overdue = 0;
  for (const r of rows) {
    if (r.completed) completed++;
    else if (r.data < today) overdue++;
  }
  const total = rows.length;
  return {
    total,
    completed,
    pending: total - completed,
    overdue,
    rate: total ? Math.round((completed / total) * 100) : 0,
  };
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

function normalizeText(s: string): string {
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

/** Texto do título sem o prefixo de importação ("[Outlook] Reunião" → "Reunião"). */
export function cleanTitle(t: string | null | undefined): string {
  return String(t || "").replace(/^\[(Outlook|ICS)\]\s*/, "");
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

/** O banco devolve no máximo 1000 linhas por consulta. */
export const PAGE_SIZE = 1000;

/**
 * Junta todas as páginas de uma consulta. `page` recebe o intervalo de linhas
 * para o `.range()` e precisa ter uma ordem fixa, senão as páginas se misturam.
 */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const out: T[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await page(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < PAGE_SIZE) return out;
  }
}

/** Atividades dos usuários no intervalo (inclusive), em páginas de 1000. */
export async function fetchTasks(opts: {
  userIds: string[];
  from?: string;
  to?: string;
  onlyPending?: boolean;
}): Promise<AtividadeRow[]> {
  if (opts.userIds.length === 0) return [];
  return fetchAllPages<AtividadeRow>((from, to) => {
    let q = supabase
      .from("atividades")
      .select("id, user_id, data, hora, titulo, completed, prioridade")
      .in("user_id", opts.userIds);
    if (opts.from) q = q.gte("data", opts.from);
    if (opts.to) q = q.lte("data", opts.to);
    if (opts.onlyPending) q = q.eq("completed", false);
    return q.order("data", { ascending: true }).order("id", { ascending: true }).range(from, to);
  });
}

export type NewTaskInput = {
  title: string;
  date: string;
  time?: string | null;
  priority: Prioridade;
  repeat: TaskRepeat;
};

export async function createTasks(input: NewTaskInput): Promise<AtividadeRow[]> {
  const me = await getMyProfile();
  if (!me) throw new Error("Não foi possível identificar sua conta. Entre novamente.");
  const title = input.title.trim();
  if (!title) throw new Error("Dê um nome para a atividade.");
  const hora = normalizeTime(input.time);
  const rows = buildRecurringDates(input.date, input.repeat).map((data) => ({
    user_id: me.id,
    data,
    hora,
    titulo: title,
    prioridade: input.priority,
    completed: false,
  }));
  const { data, error } = await supabase.from("atividades").insert(rows).select();
  if (error) throw new Error("Não foi possível salvar a atividade.");
  emitTasksChanged();
  return (data as AtividadeRow[]) || [];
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
  const { error } = await supabase.from("atividades").update(clean).eq("id", id);
  if (error) throw new Error("Não foi possível salvar as alterações.");
  emitTasksChanged();
}

/** Os códigos vão no endereço da consulta, que tem limite de tamanho. */
const IDS_PER_REQUEST = 100;

async function forIds(
  ids: string[],
  message: string,
  run: (part: string[]) => PromiseLike<{ error: unknown }>
): Promise<void> {
  if (ids.length === 0) return;
  let failed = false;
  for (let i = 0; i < ids.length && !failed; i += IDS_PER_REQUEST) {
    failed = Boolean((await run(ids.slice(i, i + IDS_PER_REQUEST))).error);
  }
  // Mesmo com erro no meio, as telas precisam mostrar o que já mudou.
  emitTasksChanged();
  if (failed) throw new Error(message);
}

export function setTasksCompleted(ids: string[], completed: boolean): Promise<void> {
  return forIds(ids, "Não foi possível atualizar as atividades.", (part) =>
    supabase.from("atividades").update({ completed }).in("id", part)
  );
}

export function rescheduleTasks(ids: string[], date: string): Promise<void> {
  return forIds(ids, "Não foi possível reagendar as atividades.", (part) =>
    supabase.from("atividades").update({ data: date }).in("id", part)
  );
}

/** Devolve cada atividade à data que tinha (para o "Desfazer"). */
export async function restoreDates(rows: Pick<AtividadeRow, "id" | "data">[]): Promise<void> {
  const byDate = new Map<string, string[]>();
  for (const r of rows) byDate.set(r.data, [...(byDate.get(r.data) ?? []), r.id]);
  for (const [date, ids] of byDate) await rescheduleTasks(ids, date);
}

export function deleteTasks(ids: string[]): Promise<void> {
  return forIds(ids, "Não foi possível excluir as atividades.", (part) =>
    supabase.from("atividades").delete().in("id", part)
  );
}

/** Muda nome, horário ou prioridade de várias atividades de uma vez. */
export function updateTasks(ids: string[], patch: Pick<AtividadeRow, "titulo" | "hora" | "prioridade">): Promise<void> {
  const clean = { ...patch, titulo: patch.titulo.trim(), hora: normalizeTime(patch.hora) };
  return forIds(ids, "Não foi possível salvar as próximas atividades.", (part) =>
    supabase.from("atividades").update(clean).in("id", part)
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
  atrasadas: "Atrasadas",
  personalizado: "Personalizado",
};

/** Intervalo de datas (inclusive) do período. Atrasadas = até ontem, no último ano. */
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
      return { from: addDaysIso(today, -365), to: addDaysIso(today, -1), onlyPending: true };
    case "personalizado": {
      const from = custom?.from || today;
      const to = custom?.to && custom.to >= from ? custom.to : from;
      return { from, to, onlyPending: false };
    }
  }
}
