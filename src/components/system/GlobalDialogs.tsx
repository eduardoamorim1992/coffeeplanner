import { useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { Modal, Field, inputClass } from "@/components/ui/Modal";
import { ActionButton } from "@/components/ui/ActionButton";
import { TutorialModal } from "@/components/TutorialHelp";
import { AssigneeField } from "@/components/tasks/AssigneeField";
import { useCreatorName } from "@/lib/creatorNames";
import { assignableTeam, canDeleteTask, describeAssignees, useDirectory } from "@/lib/teamDirectory";
import { toastUndo } from "@/lib/undoToast";
import {
  closeTaskDialog,
  confirmAction,
  confirmDiscard,
  setHelpOpen,
  setShortcutsOpen,
  settleConfirm,
  useUiState,
} from "@/lib/uiStore";
import {
  MAX_DATE,
  PRIORITIES,
  PRIORITY_LABEL,
  REPEAT_LABEL,
  buildRecurringDates,
  createTasks,
  deleteTasks,
  fetchNextSame,
  fixDate,
  normalizePriority,
  normalizeTime,
  todayIso,
  updateTask,
  updateTasks,
  type Assignees,
  type TaskRepeat,
} from "@/lib/tasks";
import type { Prioridade } from "@/types/db";

const PRIORITY_DOT: Record<Prioridade, string> = {
  alta: "bg-red-500",
  media: "bg-sky-500",
  baixa: "bg-zinc-400",
};

const PRIORITY_ON: Record<Prioridade, string> = {
  alta: "border-red-500/60 bg-red-500/10",
  media: "border-sky-500/60 bg-sky-500/10",
  baixa: "border-zinc-500/60 bg-zinc-500/10",
};

/** Janela única de criar/editar atividade, aberta de qualquer tela. */
function TaskDialog() {
  const { task } = useUiState();
  const dir = useDirectory();
  const editing = task.open && task.mode === "edit" ? task.task : null;
  const creator = useCreatorName(editing ?? {});

  const [title, setTitle] = useState("");
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState("");
  const [priority, setPriority] = useState<Prioridade>("media");
  const [repeat, setRepeat] = useState<TaskRepeat>("none");
  const [who, setWho] = useState<Assignees>({ self: true, ids: [] });
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Próximas atividades iguais (rotina repetida): dá para mudar ou excluir todas.
  const [nextIds, setNextIds] = useState<string[]>([]);
  const [applyNext, setApplyNext] = useState(false);

  const editingId = editing?.id ?? null;
  useEffect(() => {
    setNextIds([]);
    setApplyNext(false);
    if (!editingId) return;
    let alive = true;
    fetchNextSame(editingId)
      .then((ids) => {
        if (alive) setNextIds(ids);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [editingId]);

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
      setWho({ self: !task.person, ids: task.person ? [task.person.id] : [] });
      setCompleted(false);
    }
  }, [task]);

  if (!task.open) return null;

  // A equipe de quem é gestor; vindo da agenda de alguém, a pessoa entra mesmo antes de a lista carregar.
  const asked = task.mode === "create" ? task.person : undefined;
  const members = assignableTeam(dir);
  const team = asked && !members.some((p) => p.id === asked.id) ? [asked, ...members] : members;
  const chosen = team.filter((p) => who.ids.includes(p.id));
  const assignees = { self: who.self || chosen.length === 0, ids: chosen.map((p) => p.id) };
  const where = describeAssignees(assignees.self, chosen);

  const count = editing ? 1 : buildRecurringDates(date || todayIso(), repeat).length * (chosen.length + Number(assignees.self));
  const canDelete = editing !== null && canDeleteTask(editing, dir);
  const description = editing
    ? [creator ? `Criada por ${creator}.` : "", canDelete ? "" : "Só o gestor exclui as atividades que ele criou."].filter(Boolean).join(" ")
    : `Ela entra ${where}. ${chosen.length > 0 ? "Quem recebe vê um aviso." : "Use Ctrl+Enter para salvar."}`;
  const others = applyNext ? nextIds : [];
  const dirty = editing
    ? title !== (editing.titulo || "") ||
      date !== editing.data ||
      time !== (normalizeTime(editing.hora) || "") ||
      priority !== normalizePriority(editing.prioridade) ||
      completed !== Boolean(editing.completed)
    : title.trim() !== "";

  async function requestClose() {
    if (busy || (dirty && !(await confirmDiscard()))) return;
    closeTaskDialog();
  }

  /** Setas trocam a prioridade, como em qualquer grupo de opções. */
  function onPriorityKey(e: KeyboardEvent<HTMLButtonElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = PRIORITIES[(PRIORITIES.indexOf(priority) + step + PRIORITIES.length) % PRIORITIES.length];
    setPriority(next);
    e.currentTarget.parentElement?.querySelector<HTMLElement>(`[data-value="${next}"]`)?.focus();
  }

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
    const day = fixDate(date);
    if (!day) {
      setError("Confira o ano da data.");
      return;
    }
    setDate(day);
    setBusy(true);
    setError("");
    try {
      if (editing) {
        await updateTask(editing.id, {
          titulo: title,
          data: day,
          hora: time || null,
          prioridade: priority,
          completed,
        });
        await updateTasks(others, { titulo: title, hora: time || null, prioridade: priority });
        toast.success(others.length > 0 ? `Alterações salvas em ${others.length + 1} atividades` : "Alterações salvas");
      } else {
        const rows = await createTasks({ title, date: day, time, priority, repeat, who: assignees });
        const done = rows.length > 1 ? `${rows.length} atividades criadas` : "Atividade criada";
        // Na agenda dos outros, um engano dá mais trabalho para desfazer.
        if (chosen.length > 0) toastUndo(`${done} ${where}`, () => deleteTasks(rows.map((r) => r.id)));
        else toast.success(done);
      }
      closeTaskDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!editing) return;
    const total = others.length + 1;
    const ok = await confirmAction({
      title: total > 1 ? `Excluir ${total} atividades?` : "Excluir atividade?",
      description:
        total > 1
          ? `"${editing.titulo}" será removida deste dia e dos próximos ${others.length} em que aparece. Não dá para desfazer.`
          : `"${editing.titulo}" será removida. Não dá para desfazer.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      const gone = await deleteTasks([editing.id, ...others]);
      toast.success(gone > 1 ? `${gone} atividades excluídas` : "Atividade excluída", {
        description: gone < total ? "As que o gestor criou continuam na agenda." : undefined,
      });
      closeTaskDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível excluir.");
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => void requestClose()}
      title={editing ? "Editar atividade" : "Nova atividade"}
      description={description}
      footer={
        <>
          {canDelete ? (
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

        {!editing && team.length > 0 ? <AssigneeField team={team} value={assignees} onChange={setWho} /> : null}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Data" htmlFor="task-date">
            <input
              id="task-date"
              type="date"
              value={date}
              max={MAX_DATE}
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
                tabIndex={priority === p ? 0 : -1}
                data-value={p}
                onKeyDown={onPriorityKey}
                onClick={() => setPriority(p)}
                className={`inline-flex h-9 items-center justify-center gap-2 rounded-md border text-sm transition-colors ${
                  priority === p
                    ? `${PRIORITY_ON[p]} font-medium text-foreground`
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
          <div className="space-y-3">
            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={completed}
                onChange={(e) => setCompleted(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-[hsl(var(--primary))]"
              />
              Marcar como concluída
            </label>
            {nextIds.length > 0 ? (
              <label className="flex items-start gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={applyNext}
                  onChange={(e) => setApplyNext(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-input accent-[hsl(var(--primary))]"
                />
                <span>
                  {nextIds.length === 1 ? "Aplicar também à próxima igual" : `Aplicar também às próximas ${nextIds.length} iguais`}
                  <span className="block text-xs text-muted-foreground">
                    Vale para nome, horário e prioridade{canDelete ? ", e para excluir" : ""}.
                  </span>
                </span>
              </label>
            ) : null}
          </div>
        ) : (
          <Field
            label="Repetir"
            htmlFor="task-repeat"
            hint={repeat === "weekdays" ? "Pula fins de semana e feriados nacionais." : undefined}
          >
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
  { keys: ["Ctrl", "K"], label: "Buscar atividade, pessoa ou página" },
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
  const { help } = useUiState();
  return (
    <>
      <TaskDialog />
      <ConfirmDialog />
      <ShortcutsDialog />
      {help ? <TutorialModal onClose={() => setHelpOpen(false)} /> : null}
    </>
  );
}
