import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { UNIT_LABEL, amountText, createGoal, isDecrease, parseAmount, updateGoal, type Goal, type GoalUnit } from "@/lib/goals";
import { MAX_DATE, fixDate } from "@/lib/tasks";
import { confirmDiscard } from "@/lib/uiStore";

export type GoalDialogState = { goal: Goal | null } | null;

type Direction = "none" | "up" | "down";
type Form = { owner: string; title: string; direction: Direction; unit: GoalUnit; current: string; target: string; deadline: string; steps: string };

function formOf(goal: Goal | null, owner: string): Form {
  return {
    owner,
    title: goal?.title ?? "",
    direction: goal ? (goal.target === null ? "none" : isDecrease(goal) ? "down" : "up") : "up",
    unit: goal?.unit ?? "numero",
    current: goal && goal.target !== null ? amountText(goal.current) : "",
    target: goal && goal.target !== null ? amountText(goal.target) : "",
    deadline: goal?.deadline ?? "",
    steps: goal?.steps.join("\n") ?? "",
  };
}

/** Cria ou edita uma meta. Com `people`, dá para escolher de quem ela é. */
export function GoalDialog({
  state,
  onClose,
  ownerId,
  people,
}: {
  state: GoalDialogState;
  onClose: () => void;
  ownerId: string;
  people?: { id: string; nome: string }[];
}) {
  const goal = state?.goal ?? null;
  const [initial, setInitial] = useState<Form>(() => formOf(null, ownerId));
  const [f, setF] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((prev) => ({ ...prev, [k]: v }));

  useEffect(() => {
    if (!state) return;
    const next = formOf(state.goal, ownerId);
    setInitial(next);
    setF(next);
    setError("");
    setBusy(false);
    // Só ao abrir: recarregar a tela por trás não pode apagar o que foi digitado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  if (!state) return null;

  async function requestClose() {
    const dirty = (Object.keys(f) as (keyof Form)[]).some((k) => k !== "owner" && f[k] !== initial[k]);
    if (busy || (dirty && !(await confirmDiscard()))) return;
    onClose();
  }

  async function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    if (!f.owner) return setError("Escolha de quem é a meta.");
    if (!f.title.trim()) return setError("Dê um nome para a meta.");
    const deadline = f.deadline ? fixDate(f.deadline) : null;
    if (f.deadline && !deadline) return setError("Confira o ano do prazo.");

    let numbers = { start: 0, current: 0, target: null as number | null };
    if (f.direction !== "none") {
      const target = parseAmount(f.target);
      const current = f.current.trim() ? parseAmount(f.current) : 0;
      if (target === null) return setError("Diga o número que quer alcançar. Ex.: 50.000");
      if (current === null) return setError("Confira o valor de hoje. Ex.: 32.000");
      if (f.direction === "up") {
        if (target <= 0) return setError("O número a alcançar precisa ser maior que zero.");
        numbers = { start: 0, current, target };
      } else {
        // O ponto de partida fica guardado: é dele que a barra mede quanto já baixou.
        const start = goal && isDecrease(goal) ? goal.start : current;
        if (target >= start) return setError(`Para baixar, o alvo precisa ser menor que ${amountText(start)}.`);
        numbers = { start, current, target };
      }
    }

    setBusy(true);
    setError("");
    try {
      const input = { title: f.title, steps: f.steps.split("\n"), unit: f.unit, deadline, ...numbers };
      if (goal) await updateGoal(goal, input);
      else await createGoal(f.owner, input);
      toast.success(goal ? "Meta salva" : "Meta criada");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar a meta.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => void requestClose()}
      title={goal ? "Editar meta" : "Nova meta"}
      footer={
        <>
          <ActionButton onClick={onClose} disabled={busy}>
            Cancelar
          </ActionButton>
          <ActionButton variant="primary" onClick={() => void onSubmit()} disabled={busy} icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : undefined}>
            {goal ? "Salvar" : "Criar meta"}
          </ActionButton>
        </>
      }
    >
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {people && !goal ? (
          <Field label="De quem é a meta" htmlFor="goal-owner">
            <select id="goal-owner" value={f.owner} onChange={(e) => set("owner", e.target.value)} className={inputClass}>
              <option value="">Escolha a pessoa</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Field>
        ) : null}

        <Field label="Meta" htmlFor="goal-title">
          <input
            id="goal-title"
            data-autofocus={people && !goal ? undefined : true}
            value={f.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Ex.: Vendas do trimestre"
            maxLength={200}
            autoComplete="off"
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tipo" htmlFor="goal-direction">
            <select id="goal-direction" value={f.direction} onChange={(e) => set("direction", e.target.value as Direction)} className={inputClass}>
              <option value="up">Chegar a</option>
              <option value="down">Baixar para</option>
              <option value="none">Sem número</option>
            </select>
          </Field>
          {f.direction !== "none" ? (
            <Field label="Medida" htmlFor="goal-unit">
              <select id="goal-unit" value={f.unit} onChange={(e) => set("unit", e.target.value as GoalUnit)} className={inputClass}>
                {(Object.keys(UNIT_LABEL) as GoalUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABEL[u]}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}
        </div>

        {f.direction !== "none" ? (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor de hoje" htmlFor="goal-current">
              <input
                id="goal-current"
                inputMode="decimal"
                value={f.current}
                onChange={(e) => set("current", e.target.value)}
                placeholder={f.direction === "up" ? "0" : "Ex.: 10"}
                autoComplete="off"
                className={inputClass}
              />
            </Field>
            <Field label={f.direction === "up" ? "Quero chegar a" : "Quero baixar para"} htmlFor="goal-target">
              <input
                id="goal-target"
                inputMode="decimal"
                value={f.target}
                onChange={(e) => set("target", e.target.value)}
                placeholder={f.direction === "up" ? "Ex.: 50.000" : "Ex.: 5"}
                autoComplete="off"
                className={inputClass}
              />
            </Field>
          </div>
        ) : null}

        <Field label="Prazo" htmlFor="goal-deadline" hint="Opcional. O sistema avisa quando estiver perto.">
          <input
            id="goal-deadline"
            type="date"
            max={MAX_DATE}
            value={f.deadline}
            onChange={(e) => set("deadline", e.target.value)}
            className={inputClass}
          />
        </Field>

        <Field label="Como chegar lá" htmlFor="goal-steps" hint="Opcional. Um passo por linha.">
          <textarea
            id="goal-steps"
            rows={3}
            value={f.steps}
            onChange={(e) => set("steps", e.target.value)}
            className={`${inputClass} h-auto resize-y py-2 leading-relaxed`}
          />
        </Field>

        {error ? (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        ) : null}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
