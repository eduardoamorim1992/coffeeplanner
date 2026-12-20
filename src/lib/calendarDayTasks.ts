import type { Dispatch, SetStateAction } from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import { emitTasksChanged } from "@/lib/taskEvents";

export type CalendarTask = {
  id: string;
  title: string;
  time?: string | null;
  completed: boolean;
  priority: "alta" | "media" | "baixa";
  /** Tarefa de quem só compartilhou com você: dá para ver, não para alterar. */
  readOnly?: boolean;
};

export function sortDayTasks(tasks: CalendarTask[]): CalendarTask[] {
  return [...tasks].sort((a, b) => {
    if (!a.time) return 1;
    if (!b.time) return -1;
    return a.time.localeCompare(b.time);
  });
}

export async function toggleCalendarDayTask(
  dayDate: string,
  taskId: string,
  calendarData: Record<string, CalendarTask[]>,
  setCalendarData: Dispatch<SetStateAction<Record<string, CalendarTask[]>>>
): Promise<void> {
  const tasks = calendarData[dayDate] || [];
  const task = tasks.find((t) => t.id === taskId);
  if (!task || task.readOnly) return;

  const newStatus = !task.completed;

  // Sem permissão o banco não dá erro: só não altera nada. Por isso confere
  // se a linha voltou antes de mudar a tela.
  const { data, error } = await supabase
    .from("atividades")
    .update({ completed: newStatus })
    .eq("id", taskId)
    .select("id");

  if (error || !data?.length) {
    if (error) console.error("toggleCalendarDayTask:", error);
    toast.error("Não foi possível atualizar a atividade.");
    return;
  }

  setCalendarData((prev) => ({
    ...prev,
    [dayDate]: sortDayTasks(
      (prev[dayDate] || []).map((t) =>
        t.id === taskId ? { ...t, completed: newStatus } : t
      )
    ),
  }));
  emitTasksChanged();
}
