import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Target } from "lucide-react";
import { GoalBar, GoalDeadline } from "@/components/goals/GoalBits";
import { GoalDialog, type GoalDialogState } from "@/components/goals/GoalDialog";
import { ActionButton } from "@/components/ui/ActionButton";
import { Card, EmptyState } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useAutoReload } from "@/hooks/useAutoReload";
import { fetchGoals, goalAmounts, isGoalLate, type Goal } from "@/lib/goals";

const FIRST = 6;

/** Metas em andamento da equipe, da mais urgente para a mais folgada. */
export function TeamGoalsCard({ people, today }: { people: { id: string; nome: string }[]; today: string }) {
  const [all, setAll] = useState<Goal[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [dialog, setDialog] = useState<GoalDialogState>(null);
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    try {
      const list = await fetchGoals({ onlyOpen: true });
      if (req !== reqRef.current) return;
      setAll(list);
      setFailed(false);
    } catch {
      if (req === reqRef.current) setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useAutoReload(load);

  const names = useMemo(() => new Map(people.map((p) => [p.id, p.nome])), [people]);
  const sorted = useMemo(() => [...people].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), [people]);
  const goals = (all ?? []).filter((g) => names.has(g.userId));
  const late = goals.filter((g) => isGoalLate(g, today)).length;

  return (
    <Card
      title="Metas da equipe"
      description={
        goals.length ? `${goals.length} em andamento${late ? ` · ${late} com prazo vencido` : ""}` : undefined
      }
      actions={
        <ActionButton onClick={() => setDialog({ goal: null })} icon={<Plus aria-hidden />}>
          Nova meta
        </ActionButton>
      }
      bodyClassName="p-0"
    >
      {failed ? (
        <div className="p-4">
          <LoadError message="Não foi possível carregar as metas." onRetry={load} />
        </div>
      ) : null}
      {all === null ? (
        failed ? null : <SkeletonRows rows={3} className="p-4" />
      ) : goals.length === 0 ? (
        <EmptyState icon={<Target />} title="Nenhuma meta em andamento" description="Crie uma meta para alguém da equipe e acompanhe por aqui." />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {(showAll ? goals : goals.slice(0, FIRST)).map((g) => (
              <li key={g.id}>
                <Link
                  to={`/user/${g.userId}?ver=metas`}
                  className="grid grid-cols-1 gap-x-6 gap-y-1.5 px-4 py-3 transition-colors hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="line-clamp-2 break-words text-sm font-medium sm:line-clamp-1">{g.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                      <span>{names.get(g.userId)}</span>
                      <GoalDeadline goal={g} today={today} />
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="mb-1 truncate text-xs tabular-nums text-muted-foreground">{goalAmounts(g)}</p>
                    <GoalBar goal={g} today={today} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {goals.length > FIRST ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="w-full border-t border-border px-4 py-2.5 text-left text-[13px] font-medium text-primary hover:underline"
            >
              {showAll ? "Mostrar menos" : `Ver todas as ${goals.length} metas`}
            </button>
          ) : null}
        </>
      )}
      <GoalDialog state={dialog} onClose={() => setDialog(null)} ownerId="" people={sorted} />
    </Card>
  );
}
