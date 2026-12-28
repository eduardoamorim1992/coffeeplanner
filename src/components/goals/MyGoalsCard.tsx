import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { GoalBar, GoalDeadline } from "@/components/goals/GoalBits";
import { Card } from "@/components/ui/Card";
import { useAutoReload } from "@/hooks/useAutoReload";
import { fetchGoals, goalAmounts, type Goal } from "@/lib/goals";

/** No Início: as metas mais urgentes da pessoa. Sem metas, não ocupa espaço. */
export function MyGoalsCard({ userId, today }: { userId: string; today: string }) {
  const [goals, setGoals] = useState<Goal[]>([]);
  const reqRef = useRef(0);
  const load = useCallback(async () => {
    const req = ++reqRef.current;
    try {
      const list = await fetchGoals({ userId, onlyOpen: true });
      if (req === reqRef.current) setGoals(list);
    } catch {
      /* O Início já avisa quando está sem conexão; o que estava na tela continua. */
    }
  }, [userId]);
  useEffect(() => {
    void load();
  }, [load]);
  useAutoReload(load);

  if (goals.length === 0) return null;
  const to = `/user/${userId}?ver=metas`;
  return (
    <Card
      title="Minhas metas"
      actions={
        <Link to={to} className="text-[13px] font-medium text-primary hover:underline">
          {goals.length > 3 ? `Ver as ${goals.length}` : "Abrir"}
        </Link>
      }
      bodyClassName="p-0"
    >
      <ul className="divide-y divide-border">
        {goals.slice(0, 3).map((g) => (
          <li key={g.id}>
            <Link to={to} className="block px-4 py-3 transition-colors hover:bg-muted/40">
              <p className="line-clamp-2 break-words text-sm font-medium">{g.title}</p>
              <p className="mb-1.5 mt-0.5 flex flex-wrap gap-x-3 text-xs tabular-nums text-muted-foreground">
                {g.target !== null ? <span>{goalAmounts(g)}</span> : null}
                <GoalDeadline goal={g} today={today} />
              </p>
              <GoalBar goal={g} today={today} />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
