import { Check } from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, normalizePriority, type TaskStatus } from "@/lib/tasks";

const PRIORITY_STYLE = {
  alta: "bg-red-500/10 text-red-700 ring-red-500/25 dark:text-red-400",
  media: "bg-sky-500/10 text-sky-700 ring-sky-500/25 dark:text-sky-400",
  baixa: "bg-zinc-500/10 text-zinc-600 ring-zinc-500/25 dark:text-zinc-400",
} as const;

const PRIORITY_DOT = {
  alta: "bg-red-500",
  media: "bg-sky-500",
  baixa: "bg-zinc-400",
} as const;

export function PriorityBadge({ value }: { value: string | null | undefined }) {
  const p = normalizePriority(value);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${PRIORITY_STYLE[p]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_DOT[p]}`} aria-hidden />
      {PRIORITY_LABEL[p]}
    </span>
  );
}

export function PriorityDot({ value }: { value: string | null | undefined }) {
  const p = normalizePriority(value);
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[p]}`} title={`Prioridade ${PRIORITY_LABEL[p].toLowerCase()}`} />;
}

const STATUS_STYLE: Record<TaskStatus, string> = {
  concluida: "bg-emerald-500/10 text-emerald-700 ring-emerald-500/25 dark:text-emerald-400",
  pendente: "bg-muted text-muted-foreground ring-border",
  atrasada: "bg-amber-500/10 text-amber-700 ring-amber-500/30 dark:text-amber-400",
};

export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span className={`inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Caixa redonda de concluir atividade. */
export function TaskCheck({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
        checked
          ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500"
          : "border-muted-foreground/50 hover:border-primary"
      }`}
    >
      {checked ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : null}
    </button>
  );
}
