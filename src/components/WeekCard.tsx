import { useState, type FormEvent } from "react";
import { Check, Pencil, Plus, Repeat, SlidersHorizontal, Trash2 } from "lucide-react";
import { AgendaTask } from "@/components/tasks/AgendaTask";
import { getHolidayName } from "@/lib/holidays";
import { cleanTitle } from "@/lib/tasks";
import { canDeleteTask, useDirectory } from "@/lib/teamDirectory";
import { openNewTask, type TaskPerson } from "@/lib/uiStore";
import { capitalizeFirst } from "@/lib/utils";
import type { CalendarTask } from "@/lib/calendarDayTasks";

interface WeekCardProps {
  day: {
    date: string;
    displayDate: string;
    dayName: string;
    tasks: CalendarTask[];
  };
  isToday: boolean;
  /** Dá para criar e repetir: na própria agenda e, para o gestor, na da equipe. */
  canAdd?: boolean;
  /** A agenda é desta pessoa da equipe. */
  person?: TaskPerson;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  /** Devolve se salvou: o texto só some do campo quando deu certo. */
  onAddTask: (title: string) => Promise<boolean>;
  onReplicateTask: (task: CalendarTask) => void;
  onEditTask: (task: CalendarTask) => void;
}

const actionClass =
  "flex h-9 w-9 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-7 sm:w-7";

export function WeekCard({ day, isToday, canAdd = true, person, onToggleTask, onDeleteTask, onAddTask, onReplicateTask, onEditTask }: WeekCardProps) {
  const [newTask, setNewTask] = useState("");
  const [saving, setSaving] = useState(false);
  const dir = useDirectory();

  async function quickAdd(e: FormEvent) {
    e.preventDefault();
    const title = newTask.trim();
    if (!title || saving) return;
    setSaving(true);
    const saved = await onAddTask(title);
    setSaving(false);
    if (saved) setNewTask("");
  }

  const holiday = getHolidayName(day.date);
  const total = day.tasks.length;
  const done = day.tasks.filter((t) => t.completed).length;
  const dayLabel = capitalizeFirst(day.dayName);

  return (
    <section
      aria-label={`${dayLabel}, ${day.displayDate}`}
      className={`flex w-full min-w-0 flex-col rounded-lg border bg-card ${
        isToday ? "border-primary/60 ring-1 ring-primary/30" : holiday ? "border-dashed border-muted-foreground/40" : "border-border"
      }`}
    >
      <header className="border-b border-border/60 px-2.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
            {/* Na coluna estreita, "Quarta" cabe ao lado do "Hoje". */}
            <span className="truncate">{dayLabel.replace("-feira", "")}</span>
            {isToday ? <span className="shrink-0 rounded bg-primary/15 px-1.5 text-[11px] font-medium text-primary">Hoje</span> : null}
          </h3>
          {total > 0 ? (
            <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
              {done}/{total}
              <span className="sr-only"> concluídas</span>
            </span>
          ) : null}
        </div>
        <p className="truncate text-[11px] text-muted-foreground">
          <span className="tabular-nums">{day.displayDate.slice(0, 5)}</span>
          {holiday ? ` · ${holiday}` : ""}
        </p>
        {total > 0 ? (
          <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${(done / total) * 100}%` }}
            />
          </div>
        ) : null}
      </header>

      <div className="flex-1 space-y-1 p-1.5">
        {day.tasks.map((task) => {
          const title = cleanTitle(task.title);
          return (
            <AgendaTask
              key={task.id}
              compact
              task={task}
              onToggle={() => onToggleTask(task.id)}
              actions={
                <div className="agenda-actions flex shrink-0 items-center">
                  <button type="button" onClick={() => onEditTask(task)} title="Editar atividade" aria-label={`Editar "${title}"`} className={actionClass}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                  </button>
                  {canAdd ? (
                    <button
                      type="button"
                      onClick={() => onReplicateTask(task)}
                      title="Repetir em outros dias"
                      aria-label={`Repetir "${title}" em outros dias`}
                      className={actionClass}
                    >
                      <Repeat className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null}
                  {canDeleteTask(task, dir) ? (
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      title="Excluir atividade"
                      aria-label={`Excluir "${title}"`}
                      className={`${actionClass} hover:!text-red-700 dark:hover:!text-red-400`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : null}
                </div>
              }
            />
          );
        })}

        {canAdd ? (
          // Enter cria com prioridade média; o botão ao lado abre todas as opções.
          <form onSubmit={(e) => void quickAdd(e)} className="flex items-center">
            <div className="relative min-w-0 flex-1">
              <Plus className="pointer-events-none absolute left-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="text"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                readOnly={saving}
                maxLength={300}
                placeholder="Adicionar"
                aria-label={`Adicionar atividade em ${day.dayName}, ${day.displayDate}`}
                className="h-9 w-full rounded-md border border-transparent bg-transparent pl-6 pr-1 text-xs outline-none transition-colors placeholder:text-muted-foreground hover:bg-muted/50 focus:border-input focus:bg-background sm:h-8"
              />
            </div>
            {newTask.trim() ? (
              <button type="submit" disabled={saving} title="Salvar (Enter)" aria-label="Salvar atividade" className={`${actionClass} text-primary disabled:opacity-50`}>
                <Check className="h-4 w-4" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openNewTask(day.date, person)}
                title="Mais opções (horário, prioridade, repetição)"
                aria-label={`Nova atividade em ${day.dayName}, com mais opções`}
                className={actionClass}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
              </button>
            )}
          </form>
        ) : total === 0 ? (
          <p className="px-1 py-1.5 text-xs text-muted-foreground">Nada marcado</p>
        ) : null}
      </div>
    </section>
  );
}
