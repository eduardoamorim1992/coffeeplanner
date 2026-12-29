import { useState, type Dispatch, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { WeekCard } from "./WeekCard";
import { ReplicateTaskDialog } from "./ReplicateTaskDialog";
import { ActionButton } from "@/components/ui/ActionButton";
import { getISOWeek } from "@/lib/dates";
import { sortDayTasks, toCalendarTask, toggleCalendarDayTask, type CalendarData, type CalendarTask } from "@/lib/calendarDayTasks";
import { addDaysIso, cleanTitle, createTasks, deleteTasks, formatDateBR, parseIso, startOfWeekIso } from "@/lib/tasks";
import { repeatTask } from "@/lib/routine";
import { toastUndo } from "@/lib/undoToast";
import { confirmAction, openEditTask, type TaskPerson } from "@/lib/uiStore";
import { getPreferences } from "@/lib/preferences";

interface Props {
  calendarData: CalendarData;
  setCalendarData: Dispatch<SetStateAction<CalendarData>>;
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
  today: string;
  /** Dá para criar e repetir: na própria agenda e, para o gestor, na da equipe. */
  canAdd: boolean;
  /** A agenda é desta pessoa da equipe. */
  person?: TaskPerson;
}

export function WeeklyView({ calendarData, setCalendarData, selectedDate, setSelectedDate, today, canAdd, person }: Props) {
  const [repeating, setRepeating] = useState<{ task: CalendarTask; sourceDate: string } | null>(null);

  const monday = startOfWeekIso(selectedDate);
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(monday, i);
    return {
      date,
      displayDate: formatDateBR(date),
      dayName: parseIso(date).toLocaleDateString("pt-BR", { weekday: "long" }),
      tasks: sortDayTasks(calendarData[date] || []),
    };
  });

  async function addTask(date: string, title: string): Promise<boolean> {
    try {
      const who = person && { self: false, ids: [person.id] };
      const rows = await createTasks({ title, date, time: null, priority: "media", repeat: "none", who });
      // Aparece na hora; a agenda recarrega em seguida.
      setCalendarData((prev) => {
        const next = { ...prev };
        for (const r of rows) {
          next[r.data] = [...(next[r.data] || []).filter((t) => t.id !== r.id), toCalendarTask(r)];
        }
        return next;
      });
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar a atividade.");
      return false;
    }
  }

  function editTask(date: string, task: CalendarTask) {
    if (task.readOnly) return;
    openEditTask({
      id: task.id,
      titulo: task.title,
      data: date,
      hora: task.time ?? null,
      prioridade: task.priority,
      completed: task.completed,
      user_id: task.user_id,
      criado_por: task.criado_por,
    });
  }

  async function deleteTask(date: string, taskId: string) {
    const task = (calendarData[date] || []).find((t) => t.id === taskId);
    if (!task || task.readOnly) return;
    // A confirmação pode ser desligada em Configurações → Preferências.
    if (getPreferences().confirmDelete) {
      const ok = await confirmAction({
        title: "Excluir atividade?",
        description: `"${cleanTitle(task.title)}" será removida. Não dá para desfazer.`,
        confirmLabel: "Excluir",
        tone: "danger",
      });
      if (!ok) return;
    }
    try {
      await deleteTasks([taskId]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível excluir.");
      return;
    }
    toast.success("Atividade excluída");
    setCalendarData((prev) => ({ ...prev, [date]: (prev[date] || []).filter((t) => t.id !== taskId) }));
  }

  async function repeat(task: CalendarTask, dates: string[]) {
    try {
      const rows = await repeatTask(task, dates, person?.id);
      if (rows.length === 0) {
        toast.info("Os dias escolhidos já têm esta atividade.");
        return;
      }
      toastUndo(`${rows.length} atividade${rows.length === 1 ? "" : "s"} criada${rows.length === 1 ? "" : "s"}`, () =>
        deleteTasks(rows.map((r) => r.id))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível repetir a atividade.");
    }
  }

  return (
    <div className="w-full min-w-0">
      {repeating ? (
        <ReplicateTaskDialog
          task={repeating.task}
          sourceDate={repeating.sourceDate}
          week={week}
          onClose={() => setRepeating(null)}
          onConfirm={(dates) => {
            setRepeating(null);
            void repeat(repeating.task, dates);
          }}
        />
      ) : null}

      <div className="mb-3 flex items-center justify-between gap-2">
        <ActionButton aria-label="Semana anterior" onClick={() => setSelectedDate(addDaysIso(selectedDate, -7))} className="w-9 px-0 sm:w-8">
          <ChevronLeft aria-hidden />
        </ActionButton>
        <h2 className="min-w-0 flex-1 text-center text-sm font-semibold" aria-live="polite">
          <span className="font-normal text-muted-foreground">Semana {getISOWeek(parseIso(monday))}: </span>
          <span className="tabular-nums">
            {week[0].displayDate.slice(0, 5)} a {week[6].displayDate}
          </span>
        </h2>
        <ActionButton aria-label="Próxima semana" onClick={() => setSelectedDate(addDaysIso(selectedDate, 7))} className="w-9 px-0 sm:w-8">
          <ChevronRight aria-hidden />
        </ActionButton>
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        {week.map((day) => (
          <WeekCard
            key={day.date}
            day={day}
            isToday={day.date === today}
            canAdd={canAdd}
            person={person}
            onToggleTask={(id) => void toggleCalendarDayTask(day.date, id, calendarData, setCalendarData)}
            onDeleteTask={(id) => void deleteTask(day.date, id)}
            onAddTask={(title) => addTask(day.date, title)}
            onReplicateTask={(task) => setRepeating({ task, sourceDate: day.date })}
            onEditTask={(task) => editTask(day.date, task)}
          />
        ))}
      </div>
    </div>
  );
}
