import type { ReactNode } from "react";
import { CheckCircle2, Circle } from "lucide-react";
import { CreatedBy } from "@/components/tasks/CreatedBy";
import { cleanTitle } from "@/lib/tasks";
import type { CalendarTask } from "@/lib/calendarDayTasks";

const PRIORITY_ICON = {
  alta: "text-red-700 dark:text-red-400",
  media: "text-sky-700 dark:text-sky-400",
  baixa: "text-zinc-600 dark:text-zinc-400",
} as const;

const PRIORITY_ROW = {
  alta: "bg-red-500/10",
  media: "bg-sky-500/10",
  baixa: "bg-zinc-500/10",
} as const;

/** Atividade no calendário: clicar no texto conclui ou reabre; as ações ficam ao lado. */
export function AgendaTask({
  task,
  onToggle,
  actions,
  compact = false,
}: {
  task: CalendarTask;
  onToggle: () => void;
  actions?: ReactNode;
  /** Colunas da semana: letra e ícone menores. */
  compact?: boolean;
}) {
  const icon = `mt-0.5 shrink-0 ${compact ? "h-3.5 w-3.5" : "h-4 w-4"}`;
  const inner = `flex min-w-0 flex-1 items-start gap-1.5 text-left leading-snug ${
    // No celular a linha acompanha a altura dos botões ao lado.
    compact ? "px-1.5 py-2.5 text-xs sm:py-1.5 lg:py-1" : "px-2 py-2.5 text-[13px] sm:py-1.5"
  }`;
  const content = (
    <>
      {task.completed ? (
        <CheckCircle2 className={`${icon} text-emerald-700 dark:text-emerald-400`} aria-hidden />
      ) : (
        <Circle className={`${icon} ${PRIORITY_ICON[task.priority]}`} aria-hidden />
      )}
      <span className="min-w-0 break-words">
        <span className={task.completed ? "text-muted-foreground line-through" : ""}>
          {task.time ? (
            // Com o espaço de verdade, uma palavra comprida desce inteira para a outra linha.
            <>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{task.time}</span>{" "}
            </>
          ) : null}
          {cleanTitle(task.title)}
        </span>
        <CreatedBy task={task} className="block text-[11px] text-muted-foreground" />
      </span>
      {task.priority === "alta" && !task.completed ? <span className="sr-only">(prioridade alta)</span> : null}
    </>
  );
  return (
    <div className={`group relative flex items-start rounded-md ${task.completed ? "bg-emerald-500/10" : PRIORITY_ROW[task.priority]}`}>
      {/* Compartilhada com você: só para ver. */}
      {task.readOnly ? (
        <div className={inner}>{content}</div>
      ) : (
        <button
          type="button"
          onClick={onToggle}
          aria-pressed={task.completed}
          title={task.completed ? "Reabrir" : "Concluir"}
          className={`${inner} rounded-md`}
        >
          {content}
        </button>
      )}
      {task.readOnly ? null : actions}
    </div>
  );
}
