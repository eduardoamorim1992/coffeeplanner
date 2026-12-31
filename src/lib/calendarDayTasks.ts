import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { emitTasksChanged } from "@/lib/taskEvents";
import { getHolidayName } from "@/lib/holidays";
import { compareTasks } from "@/lib/taskOrder";
import type { AtividadeRow, TaskOrigin } from "@/types/db";

/** `user_id` e `criado_por` só vêm quando foi outra pessoa que criou. */
export type CalendarTask = TaskOrigin & {
  id: string;
  title: string;
  time?: string | null;
  completed: boolean;
  priority: "alta" | "media" | "baixa";
  /** Tarefa de quem só compartilhou com você: dá para ver, não para alterar. */
  readOnly?: boolean;
};

export type CalendarData = Record<string, CalendarTask[]>;

/** A ordem de um dia: pendentes em cima, concluídas no fim, cada grupo por horário. */
export function sortDayTasks(tasks: CalendarTask[]): CalendarTask[] {
  const placed = (t: CalendarTask) => ({ completed: t.completed, hora: t.time });
  return [...tasks].sort((a, b) => compareTasks(placed(a), placed(b)));
}

export function toCalendarTask(row: AtividadeRow, readOnly = false): CalendarTask {
  return {
    id: row.id,
    title: row.titulo,
    time: row.hora ? row.hora.slice(0, 5) : null,
    completed: row.completed,
    priority: (row.prioridade || "media") as CalendarTask["priority"],
    ...(readOnly ? { readOnly } : {}),
    ...(row.criado_por && row.criado_por !== row.user_id ? { user_id: row.user_id, criado_por: row.criado_por } : {}),
  };
}

export function groupByDay(rows: AtividadeRow[], readOnly = false): CalendarData {
  const out: CalendarData = {};
  for (const r of rows) (out[r.data] ??= []).push(toCalendarTask(r, readOnly));
  return out;
}

export type DaySummary = {
  total: number;
  done: number;
  pending: Record<CalendarTask["priority"], number>;
  /** Pendentes de um dia que já passou. */
  late: number;
};

export function summarizeDay(iso: string, tasks: CalendarTask[], today: string): DaySummary {
  const pending = { alta: 0, media: 0, baixa: 0 };
  let done = 0;
  for (const t of tasks) {
    if (t.completed) done++;
    else pending[t.priority]++;
  }
  return { total: tasks.length, done, pending, late: iso < today ? tasks.length - done : 0 };
}

/** O dia do calendário dito por extenso, para quem usa leitor de tela. */
export function describeDay(iso: string, tasks: CalendarTask[], today: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const s = summarizeDay(iso, tasks, today);
  const holiday = getHolidayName(iso);
  return [
    iso === today ? `Hoje, ${date}` : date,
    holiday ? `feriado, ${holiday}` : "",
    s.total === 0 ? "nenhuma atividade" : `${s.done} de ${s.total} concluída${s.total === 1 ? "" : "s"}`,
    s.late > 0 ? `${s.late} atrasada${s.late === 1 ? "" : "s"}` : "",
    s.pending.alta > 0 ? `${s.pending.alta} pendente${s.pending.alta === 1 ? "" : "s"} de prioridade alta` : "",
  ]
    .filter(Boolean)
    .join(", ");
}

/** Mudanças ainda a caminho do banco: um segundo clique espera a primeira. */
const inFlight = new Set<string>();

export async function toggleCalendarDayTask(
  dayDate: string,
  taskId: string,
  calendarData: CalendarData,
  setCalendarData: Dispatch<SetStateAction<CalendarData>>
): Promise<void> {
  const task = (calendarData[dayDate] || []).find((t) => t.id === taskId);
  if (!task || task.readOnly || inFlight.has(taskId)) return;

  const next = !task.completed;
  const show = (completed: boolean) =>
    setCalendarData((prev) => ({
      ...prev,
      [dayDate]: (prev[dayDate] || []).map((t) => (t.id === taskId ? { ...t, completed } : t)),
    }));

  // Muda na hora e volta atrás se o banco recusar.
  inFlight.add(taskId);
  show(next);
  // Sem permissão o banco não dá erro: só não altera nada. Por isso confere
  // se a linha voltou.
  const { data, error } = await supabase
    .from("atividades")
    .update({ completed: next })
    .eq("id", taskId)
    .select("id");
  inFlight.delete(taskId);

  if (error || !data?.length) {
    if (error) console.error("toggleCalendarDayTask:", error);
    show(!next);
    toast.error("Não foi possível atualizar a atividade.");
    return;
  }
  emitTasksChanged();
}
