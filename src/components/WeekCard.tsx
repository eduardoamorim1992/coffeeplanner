import { useState } from "react";
import { capitalizeFirst } from "@/lib/utils";
import {
  CheckCircle2,
  Circle,
  Trash2,
  Repeat,
  Pencil,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { openNewTask } from "@/lib/uiStore";
import { getHolidayName } from "@/lib/holidays";
import type { CalendarTask } from "@/lib/calendarDayTasks";

interface WeekCardProps {
  day: {
    date: string;
    displayDate: string;
    dayName: string;
    tasks: CalendarTask[];
  };
  isToday: boolean;
  index: number;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onAddTask: (
    title: string,
    priority: "alta" | "media" | "baixa",
    time: string,
    repeat: "none" | "daily" | "weekly" | "monthly"
  ) => void;
  onReplicateTask: (task: CalendarTask) => void;
  onEditTask: (task: CalendarTask) => void;
}

export function WeekCard({
  day,
  isToday,
  index,
  onToggleTask,
  onDeleteTask,
  onAddTask,
  onReplicateTask,
  onEditTask,
}: WeekCardProps) {

  const [newTask, setNewTask] = useState("");

  function quickAdd() {
    const title = newTask.trim();
    if (!title) return;
    onAddTask(title, "media", "", "none");
    setNewTask("");
  }

  const holiday = getHolidayName(day.date);

  const completedCount = day.tasks.filter(
    (t) => t.completed
  ).length;

  const totalCount = day.tasks.length;

  const progress =
    totalCount > 0
      ? (completedCount / totalCount) * 100
      : 0;

  const priorityColors = {
    alta: "text-red-700 dark:text-red-500",
    media: "text-sky-700 dark:text-blue-500",
    baixa: "text-slate-500 dark:text-gray-400",
  };

  const priorityBackground = {
    alta: "bg-red-100/80 dark:bg-red-500/10",
    media: "bg-sky-100/75 dark:bg-blue-500/10",
    baixa: "bg-slate-100/90 dark:bg-gray-500/10",
  };

  return (
    <div
      className={`flex w-full min-w-0 flex-1 flex-col rounded-lg border bg-card ${
        isToday
          ? "border-primary/60 ring-1 ring-primary/30"
          : holiday
            ? "border-amber-500/50"
            : "border-border"
      }`}
      data-index={index}
    >

      {/* HEADER */}
      <div className="flex items-center justify-between border-b border-border/50 px-2.5 py-1.5 sm:px-4 sm:py-2">
        <div className="min-w-0">
          <p
            className={`flex items-center gap-1.5 text-xs font-semibold ${
              holiday ? "text-amber-600 dark:text-amber-400" : ""
            }`}
          >
            {capitalizeFirst(day.dayName)}
            {isToday ? (
              <span className="rounded bg-primary/15 px-1.5 text-[10px] font-medium text-primary">Hoje</span>
            ) : null}
          </p>

          <p className="text-[10px] text-muted-foreground font-mono">
            {day.displayDate}
          </p>

          {holiday && (
            <p
              className="mt-0.5 truncate text-[10px] font-semibold text-amber-600 dark:text-amber-400"
              title={holiday}
            >
              {holiday}
            </p>
          )}
        </div>

        {totalCount > 0 && (
          <div className="text-[10px] font-mono text-muted-foreground">
            {Math.round(progress)}%
          </div>
        )}
      </div>

      {/* BARRA PROGRESSO */}
      {totalCount > 0 && (
        <div className="px-2.5 pt-0.5 sm:px-4 sm:pt-1">
          <div className="w-full h-1 bg-muted/40 rounded overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-500 dark:bg-green-500"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* TASKS */}
      <div className="flex-1 space-y-1 px-2.5 py-1.5 sm:space-y-[6px] sm:px-4 sm:py-2">

        {day.tasks.map((task) => (

          <div
            key={task.id}
            className={`flex items-start justify-between group rounded px-2 py-0.5 transition
            ${
              task.completed
                ? "bg-emerald-100/85 dark:bg-green-500/20"
                : priorityBackground[task.priority]
            }`}
          >

            <div className="flex items-start gap-1 text-[11px] flex-1">

              {(() => {
                const content = (
                  <>
                    {task.completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 text-emerald-700 dark:text-green-500 mt-[1px]" />
                    ) : (
                      <Circle
                        className={`w-3.5 h-3.5 flex-shrink-0 mt-[1px] ${priorityColors[task.priority]}`}
                      />
                    )}

                    <span
                      className={`leading-tight ${
                        task.completed
                          ? "line-through text-muted-foreground"
                          : ""
                      }`}
                    >

                      {task.time && (
                        <span className="text-[9px] text-muted-foreground mr-1">
                          {task.time}
                        </span>
                      )}

                      {task.title}

                    </span>
                  </>
                );
                // Compartilhada com você: só para ver.
                return task.readOnly ? (
                  <div className="flex items-start gap-1">{content}</div>
                ) : (
                  <button
                    onClick={() =>
                      onToggleTask(task.id)
                    }
                    className="flex items-start gap-1 text-left"
                  >
                    {content}
                  </button>
                );
              })()}

            </div>

            {/* AÇÕES */}
            {task.readOnly ? null : (
            <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition">

              <button
                onClick={() =>
                  onEditTask(task)
                }
                title="Editar atividade"
              >
                <Pencil className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
              </button>

              <button
                onClick={() =>
                  onReplicateTask(task)
                }
                title="Replicar nos dias da semana escolhidos"
              >
                <Repeat className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
              </button>

              <button
                onClick={() =>
                  onDeleteTask(task.id)
                }
                title="Excluir atividade"
              >
                <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-red-500" />
              </button>

            </div>
            )}

          </div>

        ))}

        {/* ADICIONAR — Enter cria com prioridade média; o botão ao lado abre todas as opções */}
        <div className="flex items-center gap-1 pt-1">
          <div className="relative min-w-0 flex-1">
            <Plus className="pointer-events-none absolute left-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="text"
              value={newTask}
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  quickAdd();
                }
              }}
              placeholder="Adicionar atividade"
              aria-label={`Adicionar atividade em ${day.displayDate}`}
              className="h-8 w-full rounded-md border border-transparent bg-transparent pl-6 pr-2 text-[12px] outline-none transition-colors placeholder:text-muted-foreground hover:bg-muted/50 focus:border-input focus:bg-background"
            />
          </div>
          <button
            type="button"
            onClick={() => openNewTask(day.date)}
            title="Mais opções (horário, prioridade, repetição)"
            aria-label="Nova atividade com mais opções"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>

      </div>

      {/* FOOTER */}
      {totalCount > 0 && (
        <div className="border-t border-border/30 px-2.5 py-1 sm:px-4">
          <p className="text-[9px] text-muted-foreground font-mono">
            {completedCount}/{totalCount} concluídas
          </p>
        </div>
      )}

    </div>
  );
}