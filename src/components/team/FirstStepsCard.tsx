import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Circle, X } from "lucide-react";
import { toast } from "sonner";
import { GoalDialog, type GoalDialogState } from "@/components/goals/GoalDialog";
import { ActionButton } from "@/components/ui/ActionButton";
import { useAutoReload } from "@/hooks/useAutoReload";
import { rpcErrorMessage } from "@/lib/organization";
import { supabase } from "@/lib/supabase";
import { assignableTeam, requestDirectoryRefresh, useDirectory } from "@/lib/teamDirectory";
import { openNewTask } from "@/lib/uiStore";

const KEY = "primeiros-passos:dispensado";

/** Teste grátis: o caminho até o dono ver a equipe usando. Some quando termina. */
export function FirstStepsCard({ hasRoutine, today }: { hasRoutine: boolean; today: string }) {
  const navigate = useNavigate();
  const dir = useDirectory();
  const { me, people, isAdmin } = dir;
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });
  const [done, setDone] = useState<{ task: boolean; goal: boolean } | null>(null);
  const [goal, setGoal] = useState<GoalDialogState>(null);
  const [busy, setBusy] = useState(false);
  const meId = me?.id;
  const on = isAdmin && !hidden && Boolean(meId);

  const load = useCallback(async () => {
    if (!meId) return;
    const [task, goals] = await Promise.all([
      supabase.from("atividades").select("id").eq("criado_por", meId).neq("user_id", meId).limit(1),
      supabase.from("okrs").select("id").eq("created_by", meId).limit(1),
    ]);
    // Sem conexão, a tela já avisa: o cartão espera a próxima busca.
    if (task.error || goals.error) return;
    setDone({ task: Boolean(task.data?.length), goal: Boolean(goals.data?.length) });
  }, [meId]);
  useEffect(() => {
    if (on) void load();
  }, [load, on]);
  useAutoReload(load, on);

  if (!on || !done) return null;

  const others = people.filter((p) => !p.pending && p.id !== meId);
  const team = assignableTeam(dir);

  async function followAll() {
    setBusy(true);
    const { error } = await supabase.from("user_managers").insert(others.map((p) => ({ manager_id: meId, user_id: p.id })));
    setBusy(false);
    if (error) {
      toast.error(rpcErrorMessage(error, "Não foi possível mudar. Tente de novo."));
      return;
    }
    toast.success("Pronto: agora você já pode passar atividades");
    requestDirectoryRefresh();
  }

  function dismiss() {
    setHidden(true);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* sem armazenamento: volta na próxima visita */
    }
  }

  const steps: { title: string; text: string; done: boolean; action: ReactNode }[] = [
    {
      title: "Monte a sua rotina",
      text: "Comece por um modelo pronto, logo abaixo, e ajuste do seu jeito.",
      done: hasRoutine,
      action: null,
    },
    others.length > 0 && team.length === 0
      ? {
          title: "Escolha quem você acompanha",
          text: "Você passa atividades para quem acompanha e vê essas pessoas no menu.",
          done: false,
          action: (
            <>
              <ActionButton variant="primary" disabled={busy} onClick={() => void followAll()}>
                {others.length === 1 ? `Acompanhar ${others[0].nome}` : `Acompanhar as ${others.length} pessoas`}
              </ActionButton>
              <ActionButton onClick={() => navigate("/equipe")}>Escolher</ActionButton>
            </>
          ),
        }
      : {
          title: "Traga a sua equipe",
          text: "Mande um link pelo WhatsApp ou cadastre cada pessoa.",
          done: team.length > 0,
          action: (
            <>
              <ActionButton variant="primary" onClick={() => navigate("/configuracoes?aba=empresa")}>
                Convidar por link
              </ActionButton>
              <ActionButton onClick={() => navigate("/equipe?novo=1")}>Cadastrar</ActionButton>
            </>
          ),
        },
    {
      title: "Passe a primeira atividade",
      text: "A pessoa recebe um aviso, e você vê quando ela conclui.",
      done: done.task,
      action:
        team.length > 0 ? (
          <ActionButton variant="primary" onClick={() => openNewTask(today, { id: team[0].id, nome: team[0].nome })}>
            Passar atividade
          </ActionButton>
        ) : null,
    },
    {
      title: "Crie uma meta",
      text: "Diga o alvo e o prazo, e acompanhe quanto falta.",
      done: done.goal,
      action: (
        <ActionButton variant={team.length > 0 && done.task ? "primary" : "secondary"} onClick={() => setGoal({ goal: null })}>
          Criar meta
        </ActionButton>
      ),
    },
  ];
  const count = steps.filter((s) => s.done).length;
  if (count === steps.length) return null;
  const next = steps.findIndex((s) => !s.done);

  return (
    <section aria-label="Primeiros passos" className="panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Primeiros passos</h2>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {count} de {steps.length} prontos
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dispensar os primeiros passos"
          title="Não mostrar mais"
          className="-mr-1.5 -mt-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground sm:h-8 sm:w-8"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ol className="mt-3 divide-y divide-border">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 py-2.5">
            {s.done ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-ink" aria-hidden />
            ) : (
              <Circle className={`mt-0.5 h-4 w-4 shrink-0 ${i === next ? "text-primary" : "text-muted-foreground"}`} aria-hidden />
            )}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-56">
                <h3 className={`text-sm font-medium ${s.done ? "text-muted-foreground line-through" : ""}`}>
                  {s.title}
                  {s.done ? <span className="sr-only"> (pronto)</span> : null}
                </h3>
                {s.done ? null : <p className="mt-0.5 text-[13px] text-muted-foreground">{s.text}</p>}
              </div>
              {!s.done && s.action ? <div className="flex flex-wrap gap-2">{s.action}</div> : null}
            </div>
          </li>
        ))}
      </ol>
      <GoalDialog
        state={goal}
        onClose={() => setGoal(null)}
        ownerId={meId ?? ""}
        people={me && team.length > 0 ? [me, ...team] : undefined}
      />
    </section>
  );
}
