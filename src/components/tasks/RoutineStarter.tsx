import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ListPlus, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { ActionButton } from "@/components/ui/ActionButton";
import { inputClass } from "@/components/ui/Modal";
import { useToday } from "@/hooks/useToday";
import { MAX_ITEMS, ROUTINE_TEMPLATES, createRoutine, parseRoutine } from "@/lib/routine";
import { buildRecurringDates, deleteTasks } from "@/lib/tasks";
import { toastUndo } from "@/lib/undoToast";

const EXAMPLE = "08:00 Abrir o caixa\n09:30 Responder clientes\nConferir o estoque";

/** Primeiro acesso: escrever a rotina de uma vez, em vez de criar uma por uma. */
export function RoutineStarter({ canInvite }: { canInvite: boolean }) {
  const today = useToday();
  const [text, setText] = useState("");
  const [workdays, setWorkdays] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const items = useMemo(() => parseRoutine(text), [text]);
  const days = useMemo(() => (workdays ? buildRecurringDates(today, "weekdays").length : 1), [workdays, today]);

  /** O que a pessoa já escreveu fica: o modelo só troca outro modelo ou o campo vazio. */
  function applyModel(model: string) {
    const replace = !text.trim() || ROUTINE_TEMPLATES.some((t) => t.text === text);
    setText(replace ? model : `${text.trimEnd()}\n${model}`);
    setError("");
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (items.length === 0) {
      setError("Escreva pelo menos uma atividade.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const rows = await createRoutine(items, workdays, today);
      toastUndo(`Rotina criada: ${rows.length} atividade${rows.length === 1 ? "" : "s"}`, () =>
        deleteTasks(rows.map((r) => r.id))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a rotina.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Monte sua rotina">
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div>
          <label htmlFor="routine-text" className="mb-1.5 block text-sm">
            O que você faz no dia a dia? Escreva uma atividade por linha. O horário é opcional.
          </label>
          <div role="group" aria-label="Modelos de rotina" className="mb-2 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-muted-foreground">Usar um modelo:</span>
            {ROUTINE_TEMPLATES.map((t) => (
              <ActionButton key={t.name} aria-pressed={text === t.text} onClick={() => applyModel(t.text)}>
                {t.name}
              </ActionButton>
            ))}
          </div>
          <textarea
            id="routine-text"
            rows={6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE}
            className={`${inputClass} h-auto resize-y py-2 leading-relaxed`}
          />
        </div>

        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={workdays}
            onChange={(e) => setWorkdays(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-input accent-[hsl(var(--primary))]"
          />
          <span>
            Repetir nos dias úteis
            <span className="block text-xs text-muted-foreground">
              Pelas próximas 4 semanas, sem fins de semana e feriados nacionais.
            </span>
          </span>
        </label>

        {error ? (
          <p role="alert" className="text-sm text-danger-ink">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <ActionButton
            type="submit"
            variant="primary"
            size="md"
            disabled={busy}
            icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : <ListPlus aria-hidden />}
          >
            {busy ? "Criando…" : "Criar minha rotina"}
          </ActionButton>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {items.length === 0
              ? "Dá para mudar tudo depois."
              : `${items.length} atividade${items.length === 1 ? "" : "s"}${workdays ? ` em ${days} dias` : " para hoje"}${
                  items.length === MAX_ITEMS ? `. O limite é ${MAX_ITEMS} por vez` : ""
                }.`}
          </p>
        </div>
      </form>

      {canInvite ? (
        <p className="mt-4 border-t border-border pt-3 text-[13px] text-muted-foreground">
          Vai usar com a equipe?{" "}
          <Link to="/equipe?novo=1" className="font-medium text-primary hover:underline">
            Cadastrar colaborador
          </Link>
        </p>
      ) : null}
    </Card>
  );
}
