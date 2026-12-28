import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Pencil, Plus, RotateCcw, Target, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GoalBar, GoalDeadline } from "@/components/goals/GoalBits";
import { GoalDialog, type GoalDialogState } from "@/components/goals/GoalDialog";
import { ActionButton } from "@/components/ui/ActionButton";
import { EmptyState } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";
import { inputClass } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAutoReload } from "@/hooks/useAutoReload";
import {
  amountText,
  canManageGoal,
  deleteGoal,
  fetchCreators,
  fetchGoals,
  goalAmounts,
  isGoalLate,
  parseAmount,
  reached,
  setGoalCompleted,
  updateProgress,
  type Goal,
} from "@/lib/goals";
import { confirmAction } from "@/lib/uiStore";

/** Metas de uma pessoa, na agenda dela. */
export function GoalsPanel({
  ownerId,
  ownerName,
  own,
  readOnly,
  today,
}: {
  ownerId: string;
  ownerName: string;
  own: boolean;
  /** Só tem a agenda compartilhada: as metas não entram no compartilhamento. */
  readOnly: boolean;
  today: string;
}) {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [creators, setCreators] = useState<Map<string, string>>(new Map());
  const [failed, setFailed] = useState(false);
  const [dialog, setDialog] = useState<GoalDialogState>(null);
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    try {
      const list = await fetchGoals({ userId: ownerId });
      const names = await fetchCreators(list);
      if (req !== reqRef.current) return;
      setCreators(names);
      setGoals(list);
      setFailed(false);
    } catch {
      if (req === reqRef.current) setFailed(true);
    }
  }, [ownerId]);

  useEffect(() => {
    if (!readOnly) void load();
  }, [load, readOnly]);
  useAutoReload(load, !readOnly);

  if (readOnly) {
    return (
      <EmptyState
        icon={<Target />}
        title={`${ownerName} compartilhou só as atividades`}
        description="As metas aparecem para a própria pessoa, o gestor dela e o administrador."
        className="py-14"
      />
    );
  }

  const newButton = (
    <ActionButton variant="primary" onClick={() => setDialog({ goal: null })} icon={<Plus aria-hidden />}>
      Nova meta
    </ActionButton>
  );
  const open = goals?.filter((g) => !g.completed).length ?? 0;

  return (
    <div className="space-y-3">
      {failed ? <LoadError message="Não foi possível carregar as metas." onRetry={load} /> : null}

      {goals === null ? (
        failed ? null : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <Skeleton className="h-40" />
            <Skeleton className="hidden h-40 lg:block" />
          </div>
        )
      ) : goals.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border">
          <EmptyState
            icon={<Target />}
            title="Nenhuma meta ainda"
            description={
              own
                ? "Diga aonde quer chegar e até quando. Depois, é só atualizar o número."
                : `Crie uma meta para ${ownerName}. A pessoa recebe um aviso e atualiza o andamento.`
            }
            action={newButton}
            className="py-14"
          />
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {open} em andamento · {goals.length - open} concluída{goals.length - open === 1 ? "" : "s"}
            </p>
            {newButton}
          </div>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {goals.map((g) => (
              <GoalCard
                key={g.id}
                goal={g}
                today={today}
                creator={g.createdBy && g.createdBy !== g.userId ? creators.get(g.createdBy) : undefined}
                canManage={!own || canManageGoal(g, ownerId, creators.has(g.createdBy ?? ""))}
                onEdit={() => setDialog({ goal: g })}
              />
            ))}
          </ul>
        </>
      )}

      <GoalDialog state={dialog} onClose={() => setDialog(null)} ownerId={ownerId} />
    </div>
  );
}

function GoalCard({
  goal,
  today,
  creator,
  canManage,
  onEdit,
}: {
  goal: Goal;
  today: string;
  creator?: string;
  canManage: boolean;
  onEdit: () => void;
}) {
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const numeric = goal.target !== null;

  async function run(action: () => Promise<void>, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    try {
      await action();
      toast.success(done);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar a meta.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveValue(e: FormEvent) {
    e.preventDefault();
    const n = parseAmount(value ?? "");
    if (n === null) {
      toast.error("Digite só o número. Ex.: 32.000");
      return;
    }
    const hit = !goal.completed && reached({ ...goal, current: n });
    if (await run(() => updateProgress(goal, n), hit ? "Meta batida. Parabéns!" : "Andamento atualizado")) setValue(null);
  }

  async function remove() {
    const ok = await confirmAction({
      title: "Excluir meta?",
      description: `"${goal.title}" será removida. Não dá para desfazer.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (ok) await run(() => deleteGoal(goal.id), "Meta excluída");
  }

  const iconButton =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-8 sm:w-8";

  return (
    <li
      className={`flex flex-col rounded-lg border bg-card p-4 ${
        goal.completed ? "border-emerald-500/40" : isGoalLate(goal, today) ? "border-amber-500/40" : "border-border"
      }`}
    >
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <h3 className={`break-words text-sm font-semibold leading-snug ${goal.completed ? "text-muted-foreground" : ""}`}>{goal.title}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {goal.completed ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3 w-3" aria-hidden /> Concluída
              </span>
            ) : null}
            <GoalDeadline goal={goal} today={today} />
            {creator ? <span>Definida por {creator}</span> : null}
          </div>
        </div>
        {canManage ? (
          <div className="-mr-1.5 -mt-1.5 flex">
            <button type="button" onClick={onEdit} aria-label={`Editar a meta "${goal.title}"`} title="Editar" className={iconButton}>
              <Pencil className="h-3.5 w-3.5" aria-hidden />
            </button>
            <button type="button" onClick={() => void remove()} aria-label={`Excluir a meta "${goal.title}"`} title="Excluir" className={iconButton}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        ) : null}
      </div>

      {numeric ? (
        <div className="mt-3">
          <p className="mb-1.5 text-sm tabular-nums">{goalAmounts(goal)}</p>
          <GoalBar goal={goal} today={today} />
        </div>
      ) : null}

      {goal.steps.length > 0 ? (
        <ul className="mt-3 list-disc space-y-1 pl-4 text-[13px] text-muted-foreground">
          {goal.steps.map((s, i) => (
            <li key={i} className="break-words">
              {s}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-auto pt-4">
        {numeric && value !== null ? (
          <form onSubmit={(e) => void saveValue(e)} className="flex items-center gap-2">
            <input
              autoFocus
              inputMode="decimal"
              value={value}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setValue(null)}
              aria-label={`Valor de agora de "${goal.title}"`}
              autoComplete="off"
              className={`${inputClass} min-w-0 flex-1`}
            />
            <ActionButton type="submit" variant="primary" disabled={busy}>
              Salvar
            </ActionButton>
            <ActionButton onClick={() => setValue(null)} disabled={busy}>
              Cancelar
            </ActionButton>
          </form>
        ) : numeric ? (
          <ActionButton onClick={() => setValue(amountText(goal.current))}>Atualizar andamento</ActionButton>
        ) : (
          <ActionButton
            disabled={busy}
            onClick={() => void run(() => setGoalCompleted(goal.id, !goal.completed), goal.completed ? "Meta reaberta" : "Meta concluída")}
            icon={goal.completed ? <RotateCcw aria-hidden /> : <CheckCircle2 aria-hidden />}
          >
            {goal.completed ? "Reabrir" : "Concluir"}
          </ActionButton>
        )}
      </div>
    </li>
  );
}
