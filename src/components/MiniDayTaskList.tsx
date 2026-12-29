import type { Dispatch, SetStateAction } from "react";
import { CalendarRange, Pencil, Plus } from "lucide-react";
import { ActionButton } from "@/components/ui/ActionButton";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { AgendaTask } from "@/components/tasks/AgendaTask";
import { getHolidayName } from "@/lib/holidays";
import { cleanTitle, parseIso } from "@/lib/tasks";
import { sortDayTasks, toggleCalendarDayTask, type CalendarData, type CalendarTask } from "@/lib/calendarDayTasks";
import { openEditTask, openNewTask, type TaskPerson } from "@/lib/uiStore";
import { capitalizeFirst } from "@/lib/utils";

interface Props {
  isoDate: string;
  today: string;
  calendarData: CalendarData;
  setCalendarData: Dispatch<SetStateAction<CalendarData>>;
  onOpenWeek: () => void;
  /** Dá para criar: na própria agenda e, para o gestor, na da equipe. */
  canAdd?: boolean;
  /** A agenda é desta pessoa da equipe. */
  person?: TaskPerson;
  loading?: boolean;
}

/** Atividades do dia escolhido, ao lado do calendário do mês. */
export function MiniDayTaskList({ isoDate, today, calendarData, setCalendarData, onOpenWeek, canAdd = true, person, loading = false }: Props) {
  const label = parseIso(isoDate).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const tasks = sortDayTasks(calendarData[isoDate] || []);
  const done = tasks.filter((t) => t.completed).length;
  const holiday = getHolidayName(isoDate);

  const edit = (task: CalendarTask) =>
    openEditTask({
      id: task.id,
      titulo: task.title,
      data: isoDate,
      hora: task.time ?? null,
      prioridade: task.priority,
      completed: task.completed,
      user_id: task.user_id,
      criado_por: task.criado_por,
    });

  return (
    <section
      aria-label={`Atividades de ${label}`}
      className="flex max-h-[min(65vh,520px)] min-h-[160px] flex-col rounded-lg border border-border bg-card lg:sticky lg:top-4"
    >
      <header className="flex shrink-0 items-start justify-between gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0">
          {/* Sem o "-feira", o dia cabe inteiro ao lado do botão. */}
          <h3 className="text-sm font-semibold">{capitalizeFirst(label.replace("-feira", ""))}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isoDate === today ? <span className="font-medium text-primary">Hoje · </span> : null}
            {holiday ? `Feriado: ${holiday}. ` : ""}
            {loading ? "Carregando…" : tasks.length > 0 ? `${done} de ${tasks.length} concluída${tasks.length === 1 ? "" : "s"}` : "Nenhuma atividade"}
          </p>
        </div>
        {canAdd ? (
          <ActionButton onClick={() => openNewTask(isoDate, person)} icon={<Plus aria-hidden />}>
            Adicionar
          </ActionButton>
        ) : null}
      </header>

      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-3 py-2.5">
        {loading ? (
          <SkeletonRows rows={3} />
        ) : tasks.length === 0 ? (
          <p className="px-1 py-2 text-[13px] text-muted-foreground">
            {canAdd ? "Dia livre. Adicione uma atividade ou escolha outro dia." : "Escolha outro dia no calendário."}
          </p>
        ) : (
          tasks.map((task) => (
            <AgendaTask
              key={task.id}
              task={task}
              onToggle={() => void toggleCalendarDayTask(isoDate, task.id, calendarData, setCalendarData)}
              actions={
                <button
                  type="button"
                  onClick={() => edit(task)}
                  title="Editar atividade"
                  aria-label={`Editar "${cleanTitle(task.title)}"`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground sm:h-8 sm:w-8"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                </button>
              }
            />
          ))
        )}
      </div>

      <footer className="shrink-0 border-t border-border p-2">
        <ActionButton onClick={onOpenWeek} icon={<CalendarRange aria-hidden />} className="w-full">
          Ver a semana
        </ActionButton>
      </footer>
    </section>
  );
}
