/**
 * Montar e copiar rotinas: várias atividades de uma vez, em vários dias.
 * As contas ficam no topo, sem banco, e têm testes em routine.test.ts.
 */
import { supabase } from "@/lib/supabase";
import { getHolidayName } from "@/lib/holidays";
import {
  addDaysIso,
  buildRecurringDates,
  cleanTitle,
  endOfMonthIso,
  fetchTasks,
  getMyProfile,
  insertTasks,
  normalizePriority,
  normalizeTime,
  parseIso,
  toIso,
  todayIso,
} from "@/lib/tasks";
import type { AtividadeRow, Prioridade } from "@/types/db";

export type RoutineItem = { title: string; time: string | null };
export type NewRow = Omit<AtividadeRow, "id" | "user_id">;
type SourceRow = Pick<AtividadeRow, "data" | "hora" | "titulo" | "prioridade">;

export const MAX_ITEMS = 30;

/** Rotinas prontas para o primeiro acesso: a pessoa escolhe e ajusta. */
export const ROUTINE_TEMPLATES: { name: string; text: string }[] = [
  {
    name: "Loja",
    text: "08:30 Abrir a loja e conferir o caixa\n09:00 Organizar a vitrine e repor produtos\n11:00 Responder clientes no WhatsApp\n15:00 Conferir o estoque\n18:00 Fechar o caixa e registrar as vendas",
  },
  {
    name: "Escritório",
    text: "08:30 Ver os e-mails e as prioridades do dia\n09:00 Alinhar o dia com a equipe\n11:00 Retornar clientes e fornecedores\n14:00 Conferir contas a pagar e a receber\n17:00 Atualizar a planilha e planejar o dia seguinte",
  },
  {
    name: "Restaurante",
    text: "09:00 Conferir a entrega dos fornecedores\n10:00 Verificar a limpeza e a temperatura das geladeiras\n10:30 Preparar o almoço\n15:00 Fazer a lista de compras\n22:00 Fechar o caixa e a cozinha",
  },
  {
    name: "Clínica",
    text: "07:30 Preparar as salas e os materiais\n08:00 Conferir a agenda do dia\n11:00 Confirmar as consultas de amanhã\n14:00 Enviar guias e conferir os convênios\n17:30 Fechar o caixa e organizar as fichas",
  },
];

/**
 * Uma atividade por linha; se a linha começa com um horário, ele é usado:
 * "08:30 Abrir o caixa", "8h30 - Abrir o caixa", "9h Reunião".
 */
export function parseRoutine(text: string): RoutineItem[] {
  const seen = new Set<string>();
  const out: RoutineItem[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^[\s\-*•·]+/, "").trim();
    if (!line) continue;
    const m = /^(\d{1,2})(?::(\d{2})|h(\d{2})?(?![a-zà-ú]))\s*(?:[-–—:]\s*)?(.+)$/i.exec(line);
    // "2h de estudo" é duração, não horário.
    const duration = m && !m[2] && /^\s*de\s/i.test(m[4]);
    const time = m && !duration ? normalizeTime(`${m[1]}:${m[2] ?? m[3] ?? "00"}`) : null;
    const title = (time && m ? m[4] : line).trim().slice(0, 300);
    const key = `${time ?? ""}|${title.toLowerCase()}`;
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push({ title, time });
    if (out.length === MAX_ITEMS) break;
  }
  return out;
}

const keyOf = (data: string, hora: string | null | undefined, titulo: string) =>
  `${data}|${normalizeTime(hora) ?? ""}|${titulo.trim()}`;

/** Quantas vezes o dia da semana já apareceu no mês (1ª segunda, 2ª segunda…). */
function occurrence(iso: string): number {
  return Math.ceil(parseIso(iso).getDate() / 7);
}

/** Todas as datas do mês que caem naquele dia da semana. */
function weekdayDates(year: number, month: number, weekday: number): string[] {
  const out: string[] = [];
  for (let d = 1; d <= new Date(year, month + 1, 0).getDate(); d++) {
    const date = new Date(year, month, d);
    if (date.getDay() === weekday) out.push(toIso(date));
  }
  return out;
}

/**
 * Para onde vai cada atividade ao copiar um mês. O que a pessoa faz toda semana
 * vai para todas as semanas; o que aconteceu uma vez vai só para a mesma semana
 * do mês. Feriados, dias que já passaram, o que já existe e o que vem do Outlook
 * (a sincronização traz sozinha) ficam de fora.
 */
export function planMonthCopy(
  source: SourceRow[],
  existing: Pick<AtividadeRow, "data" | "hora" | "titulo">[],
  target: { year: number; month: number },
  today: string = todayIso()
): NewRow[] {
  const taken = new Set(existing.map((t) => keyOf(t.data, t.hora, t.titulo)));
  // Dias com alguma atividade, por dia da semana: diz quantas semanas contam.
  const activeDays = new Map<number, Set<string>>();
  const groups = new Map<string, { row: SourceRow; weekday: number; dates: Set<string> }>();
  for (const row of source) {
    if (row.titulo.startsWith("[Outlook]")) continue;
    const weekday = parseIso(row.data).getDay();
    if (!activeDays.has(weekday)) activeDays.set(weekday, new Set());
    activeDays.get(weekday)!.add(row.data);
    const key = keyOf(String(weekday), row.hora, row.titulo);
    const group = groups.get(key);
    if (group) group.dates.add(row.data);
    else groups.set(key, { row, weekday, dates: new Set([row.data]) });
  }

  const out: NewRow[] = [];
  for (const { row, weekday, dates } of groups.values()) {
    const options = weekdayDates(target.year, target.month, weekday);
    const weekly = dates.size >= 3 || dates.size === activeDays.get(weekday)!.size;
    const picks = weekly
      ? options
      : [...dates].map((d) => options[Math.min(occurrence(d), options.length) - 1]);
    for (const data of picks) {
      const key = keyOf(data, row.hora, row.titulo);
      if (data < today || getHolidayName(data) || taken.has(key)) continue;
      taken.add(key);
      out.push({ data, hora: normalizeTime(row.hora), titulo: row.titulo, prioridade: row.prioridade, completed: false });
    }
  }
  return out.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
}

/** Período ao repetir uma atividade: até o fim do mês ou por 4 semanas, o que for maior. */
export function repeatWindow(sourceDate: string, today: string = todayIso()): { from: string; to: string } {
  const from = sourceDate > today ? sourceDate : today;
  const fourWeeks = addDaysIso(from, 27);
  const monthEnd = endOfMonthIso(from);
  return { from, to: fourWeeks > monthEnd ? fourWeeks : monthEnd };
}

/** Datas dos dias da semana escolhidos dentro do período, sem feriados nem o dia de origem. */
export function repeatDates(sourceDate: string, weekdays: Set<number>, today: string = todayIso()): string[] {
  const { from, to } = repeatWindow(sourceDate, today);
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysIso(d, 1)) {
    if (d !== sourceDate && weekdays.has(parseIso(d).getDay()) && !getHolidayName(d)) out.push(d);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Banco                                                               */
/* ------------------------------------------------------------------ */

/** Cria as atividades na agenda de quem está logado, ou na de alguém da equipe, e devolve as linhas criadas. */
export async function insertRows(rows: NewRow[], ownerId?: string): Promise<AtividadeRow[]> {
  if (rows.length === 0) return [];
  const me = await getMyProfile();
  if (!me) throw new Error("Não foi possível identificar sua conta. Entre novamente.");
  return insertTasks(
    [rows.map((r) => ({ ...r, user_id: ownerId ?? me.id }))],
    me.id,
    "Não foi possível criar as atividades. Tente de novo."
  );
}

/** Cria a rotina a partir de hoje: só hoje ou nos dias úteis das próximas 4 semanas. */
export function createRoutine(items: RoutineItem[], everyWorkday: boolean, today: string = todayIso()): Promise<AtividadeRow[]> {
  const dates = everyWorkday ? buildRecurringDates(today, "weekdays") : [today];
  return insertRows(
    dates.flatMap((data) =>
      items.map((it) => ({ data, hora: it.time, titulo: it.title, prioridade: "media" as Prioridade, completed: false }))
    )
  );
}

/** Repete a atividade nas datas escolhidas, sem as que já existem. `ownerId`: a agenda de alguém da equipe. */
export async function repeatTask(
  task: { title: string; time?: string | null; priority: Prioridade },
  dates: string[],
  ownerId?: string
): Promise<AtividadeRow[]> {
  if (dates.length === 0) return [];
  const me = await getMyProfile();
  if (!me) throw new Error("Não foi possível identificar sua conta. Entre novamente.");
  const existing = await fetchTasks({ userIds: [ownerId ?? me.id], from: dates[0], to: dates[dates.length - 1] });
  const taken = new Set(existing.map((t) => keyOf(t.data, t.hora, t.titulo)));
  return insertRows(
    dates
      .filter((data) => !taken.has(keyOf(data, task.time, task.title)))
      .map((data) => ({
        data,
        hora: normalizeTime(task.time),
        titulo: task.title,
        prioridade: task.priority,
        completed: false,
      })),
    ownerId
  );
}

/** As atividades do último dia (antes de hoje) em que a pessoa teve alguma. */
export async function lastActiveDay(userId: string, today: string = todayIso()): Promise<AtividadeRow[]> {
  const { data, error } = await supabase
    .from("atividades")
    .select("data")
    .eq("user_id", userId)
    .lt("data", today)
    // As do Outlook chegam sozinhas pela sincronização: copiar duplicaria.
    .not("titulo", "like", "[Outlook]%")
    .order("data", { ascending: false })
    .limit(1);
  if (error) throw error;
  const day = (data as { data: string }[] | null)?.[0]?.data;
  if (!day) return [];
  const rows = await fetchTasks({ userIds: [userId], from: day, to: day });
  return rows.filter((r) => !r.titulo.startsWith("[Outlook]"));
}

/** Copia as atividades para outro dia, sem as que já existem nele. */
export async function copyToDay(rows: AtividadeRow[], day: string, existing: AtividadeRow[] = []): Promise<AtividadeRow[]> {
  const taken = new Set(existing.map((t) => keyOf(day, t.hora, t.titulo)));
  return insertRows(
    rows
      .filter((r) => !taken.has(keyOf(day, r.hora, r.titulo)))
      .map((r) => ({
        data: day,
        hora: normalizeTime(r.hora),
        titulo: cleanTitle(r.titulo),
        prioridade: normalizePriority(r.prioridade),
        completed: false,
      }))
  );
}
