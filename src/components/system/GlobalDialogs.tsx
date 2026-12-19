import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Modal, Field, inputClass } from "@/components/ui/Modal";
import { ActionButton } from "@/components/ui/ActionButton";
import {
  closeTaskDialog,
  confirmAction,
  setShortcutsOpen,
  settleConfirm,
  useUiState,
} from "@/lib/uiStore";
import {
  PRIORITIES,
  PRIORITY_LABEL,
  REPEAT_LABEL,
  buildRecurringDates,
  createTasks,
  deleteTasks,
  normalizePriority,
  normalizeTime,
  todayIso,
  updateTask,
  type TaskRepeat,
} from "@/lib/tasks";
import type { Prioridade } from "@/types/db";

const PRIORITY_DOT: Record<Prioridade, string> = {
  alta: "bg-red-500",
  media: "bg-sky-500",
  baixa: "bg-zinc-400",
};

/** Janela única de criar/editar atividade, aberta de qualquer tela. */
function TaskDialog() {
  const { task } = useUiState();
  const editing = task.open && task.mode === "edit" ? task.task : null;

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState("");
  const [priority, setPriority] = useState<Prioridade>("media");
  const [repeat, setRepeat] = useState<TaskRepeat>("none");
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Preenche os campos sempre que a janela abre.
  useEffect(() => {
    if (!task.open) return;
    setError("");
    setBusy(false);
    if (task.mode === "edit") {
      setTitle(task.task.titulo || "");
      setDate(task.task.data);
      setTime(normalizeTime(task.task.hora) || "");
      setPriority(normalizePriority(task.task.prioridade));
      setCompleted(Boolean(task.task.completed));
      setRepeat("none");
    } else {
      setTitle("");
      setDate(task.date || todayIso());
      setTime("");
      setPriority("media");
      setRepeat("none");
      setCompleted(false);
    }
  }, [task]);

  if (!task.open) return null;

  const count = editing ? 1 : buildRecurringDates(date || todayIso(), repeat).length;

  async function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    if (busy) return;
    if (!title.trim()) {
      setError("Dê um nome para a atividade.");
      return;
    }
    if (!date) {
      setError("Escolha a data.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (editing) {
        await updateTask(editing.id, {
          titulo: title,
          data: date,
          hora: time || null,
          prioridade: priority,
          completed,
        });
        toast.success("Alterações salvas");
      } else {
        const rows = await createTasks({ title, date, time, priority, repeat });
        toast.success(rows.length > 1 ? `${rows.length} atividades criadas` : "Atividade criada");
      }
      closeTaskDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!editing) return;
    const ok = await confirmAction({
      title: "Excluir atividade?",
      description: `"${editing.titulo}" será removida. Não dá para desfazer.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteTasks([editing.id]);
      toast.success("Atividade excluída");
      closeTaskDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => !busy && closeTaskDialog()}
      title={editing ? "Editar atividade" : "Nova atividade"}
      description={editing ? undefined : "Ela entra na sua agenda. Use Ctrl+Enter para salvar."}
      footer={
        <>
          {editing ? (
            <button
              type="button"
              onClick={() => void onDelete()}
              disabled={busy}
              className="mr-auto inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-red-600 transition-colors hover:bg-red-500/10 disabled:opacity-50 dark:text-red-400"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
              Excluir
            </button>
          ) : null}
          <ActionButton onClick={() => closeTaskDialog()} disabled={busy}>
            Cancelar
          </ActionButton>
          <ActionButton
            variant="primary"
            onClick={() => void onSubmit()}
            disabled={busy}
            icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : undefined}
          >
            {editing ? "Salvar" : count > 1 ? `Criar ${count} atividades` : "Criar atividade"}
          </ActionButton>
        </>
      }
    >
      <form
        onSubmit={(e) => void onSubmit(e)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void onSubmit();
          }
        }}
        className="space-y-4"
      >
        <Field label="Atividade" htmlFor="task-title">
          <input
            id="task-title"
            data-autofocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Reunião com fornecedor"
            maxLength={300}
            className={inputClass}
            autoComplete="off"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Data" htmlFor="task-date">
            <input
              id="task-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Horário" htmlFor="task-time" hint="Opcional">
            <input
              id="task-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>

        <Field label="Prioridade">
          <div role="radiogroup" aria-label="Prioridade" className="grid grid-cols-3 gap-2">
            {PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={priority === p}
                onClick={() => setPriority(p)}
                className={`inline-flex h-9 items-center justify-center gap-2 rounded-md border text-sm transition-colors ${
                  priority === p
                    ? "border-primary/60 bg-primary/10 font-medium text-foreground"
                    : "border-input text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${PRIORITY_DOT[p]}`} aria-hidden />
                {PRIORITY_LABEL[p]}
              </button>
            ))}
          </div>
        </Field>

        {editing ? (
          <label className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={completed}
              onChange={(e) => setCompleted(e.target.checked)}
              className="h-4 w-4 rounded border-input accent-[hsl(var(--primary))]"
            />
            Marcar como concluída
          </label>
        ) : (
          <Field label="Repetir" htmlFor="task-repeat">
            <select
              id="task-repeat"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as TaskRepeat)}
              className={inputClass}
            >
              {(Object.keys(REPEAT_LABEL) as TaskRepeat[]).map((r) => (
                <option key={r} value={r}>
                  {REPEAT_LABEL[r]}
                </option>
              ))}
            </select>
          </Field>
        )}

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

function ConfirmDialog() {
  const { confirm } = useUiState();
  if (!confirm.open) return null;
  return (
    <Modal
      open
      role="alertdialog"
      size="sm"
      onClose={() => settleConfirm(false)}
      title={confirm.title}
      description={confirm.description}
      footer={
        <>
          <ActionButton
            onClick={() => settleConfirm(false)}
            {...(confirm.tone === "danger" ? { "data-autofocus": true } : {})}
          >
            Cancelar
          </ActionButton>
          <ActionButton
            variant="primary"
            {...(confirm.tone === "danger" ? {} : { "data-autofocus": true })}
            onClick={() => settleConfirm(true)}
            className={confirm.tone === "danger" ? "bg-red-600 text-white shadow-none hover:bg-red-600/90" : ""}
          >
            {confirm.confirmLabel || "Confirmar"}
          </ActionButton>
        </>
      }
    />
  );
}

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "K"], label: "Buscar pessoa, página ou ação" },
  { keys: ["N"], label: "Nova atividade" },
  { keys: ["Alt", "Shift", "I"], label: "Anotação rápida" },
  { keys: ["?"], label: "Mostrar atalhos" },
  { keys: ["G", "I"], label: "Ir para Início" },
  { keys: ["G", "A"], label: "Ir para Minha agenda" },
  { keys: ["G", "T"], label: "Ir para Tarefas" },
  { keys: ["G", "D"], label: "Ir para Dashboard" },
  { keys: ["G", "E"], label: "Ir para Equipe" },
  { keys: ["G", "C"], label: "Ir para Configurações" },
];

function ShortcutsDialog() {
  const { shortcuts } = useUiState();
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  if (!shortcuts) return null;
  return (
    <Modal open size="sm" onClose={() => setShortcutsOpen(false)} title="Atalhos de teclado">
      <ul className="divide-y divide-border">
        {SHORTCUTS.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>{s.label}</span>
            <span className="flex shrink-0 items-center gap-1">
              {s.keys.map((k, i) => (
                <kbd
                  key={`${k}-${i}`}
                  className="min-w-[1.5rem] rounded border border-border bg-muted px-1.5 py-0.5 text-center font-sans text-[11px] text-muted-foreground"
                >
                  {k === "Ctrl" && isMac ? "⌘" : k}
                </kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        Os atalhos de uma letra não funcionam enquanto você digita num campo. "G I" significa apertar G e depois I.
      </p>
    </Modal>
  );
}

/** Monta as janelas globais (uma vez, na barra do topo). */
export function GlobalDialogs() {
  return (
    <>
      <TaskDialog />
      <ConfirmDialog />
      <ShortcutsDialog />
    </>
  );
}
