import { CalendarDays } from "lucide-react";
import { goalProgress, isGoalLate, type Goal } from "@/lib/goals";
import { formatDateBR } from "@/lib/tasks";

const barColor = (g: Goal, today: string) =>
  g.completed ? "bg-emerald-500" : isGoalLate(g, today) ? "bg-amber-500" : "bg-primary";

/** Barra com a porcentagem; meta sem número não tem barra. */
export function GoalBar({ goal, today, className = "" }: { goal: Goal; today: string; className?: string }) {
  if (goal.target === null) return null;
  const pct = goalProgress(goal);
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div
        role="progressbar"
        aria-label={`Andamento de "${goal.title}"`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div className={`h-full rounded-full transition-[width] ${barColor(goal, today)}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums">{pct}%</span>
    </div>
  );
}

export function GoalDeadline({ goal, today }: { goal: Goal; today: string }) {
  if (!goal.deadline) return null;
  const late = isGoalLate(goal, today);
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${late ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
      <CalendarDays className="h-3 w-3" aria-hidden />
      {late ? "Venceu em " : "Até "}
      {formatDateBR(goal.deadline)}
    </span>
  );
}
