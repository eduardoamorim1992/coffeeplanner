/**
 * Datas, regras e consulta de atividades usadas pelo servidor e pelas telas.
 * As telas importam de src/lib/tasks.ts, que repassa o que está aqui.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getHolidayName } from "./holidays.js";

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

export function daysBetween(fromIso: string, untilIso: string): number {
  return Math.round((parseIso(untilIso).getTime() - parseIso(fromIso).getTime()) / 86_400_000);
}

/* ------------------------------------------------------------------ */
/* Regras                                                              */
/* ------------------------------------------------------------------ */

export function normalizePriority(p: string | null | undefined): "alta" | "media" | "baixa" {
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

/** Texto do título sem o prefixo de importação ("[Outlook] Reunião" → "Reunião"). */
export function cleanTitle(t: string | null | undefined): string {
  return String(t || "").replace(/^\[(Outlook|ICS)\]\s*/, "");
}

/** Segunda a sexta, sem feriado nacional. */
export function isWorkday(iso: string): boolean {
  const day = parseIso(iso).getDay();
  return day !== 0 && day !== 6 && getHolidayName(iso) === null;
}

export type TaskSummary = {
  total: number;
  completed: number;
  pending: number;
  overdue: number;
  /** 0–100; 0 quando não há atividades. */
  rate: number;
};

export function summarizeTasks(
  rows: { data: string; completed: boolean }[],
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

/* ------------------------------------------------------------------ */
/* Consulta                                                            */
/* ------------------------------------------------------------------ */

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

export type TaskRow = {
  id: string;
  user_id: string | null;
  data: string;
  hora: string | null;
  titulo: string;
  completed: boolean;
  prioridade?: string | null;
};

export type TaskQuery = { userIds: string[]; from?: string; to?: string; onlyPending?: boolean };

/** Atividades dos usuários no intervalo (inclusive), em páginas de 1000. */
export async function fetchTasksFrom(db: SupabaseClient, opts: TaskQuery): Promise<TaskRow[]> {
  if (opts.userIds.length === 0) return [];
  return fetchAllPages<TaskRow>((from, to) => {
    let q = db
      .from("atividades")
      .select("id, user_id, data, hora, titulo, completed, prioridade")
      .in("user_id", opts.userIds);
    if (opts.from) q = q.gte("data", opts.from);
    if (opts.to) q = q.lte("data", opts.to);
    if (opts.onlyPending) q = q.eq("completed", false);
    return q.order("data", { ascending: true }).order("id", { ascending: true }).range(from, to);
  });
}
