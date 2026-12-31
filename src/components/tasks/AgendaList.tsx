import type { ReactNode } from "react";
import { AgendaTask } from "@/components/tasks/AgendaTask";
import { useListMotion } from "@/hooks/useListMotion";
import { useSettle } from "@/hooks/useSettle";
import { sortDayTasks, type CalendarTask } from "@/lib/calendarDayTasks";

/** As atividades de um dia: pendentes em cima e concluídas no fim. Cada dia precisa da sua `key`. */
export function AgendaList({
  tasks,
  onToggle,
  actions,
  compact = false,
}: {
  tasks: CalendarTask[];
  onToggle: (taskId: string) => void;
  actions: (task: CalendarTask) => ReactNode;
  compact?: boolean;
}) {
  const { hold, touch, arrange, moved } = useSettle<CalendarTask>();
  const shown = arrange(tasks, sortDayTasks);
  const ref = useListMotion<HTMLUListElement>(shown.map((t) => t.id), moved);

  return (
    <ul ref={ref} onPointerDown={touch} className={`settling-list ${compact ? "space-y-1" : "space-y-1.5"}`}>
      {shown.map((task) => (
        <li key={task.id} className="rounded-md">
          <AgendaTask
            compact={compact}
            task={task}
            onToggle={() => {
              hold(task);
              onToggle(task.id);
            }}
            actions={actions(task)}
          />
        </li>
      ))}
    </ul>
  );
}
