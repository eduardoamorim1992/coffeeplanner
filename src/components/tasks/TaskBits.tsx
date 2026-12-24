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

// Forma diferente por prioridade: não depende só da cor.
const PRIORITY_SHAPE = {
  alta: "rotate-45 rounded-[1px]",
  media: "rounded-full",
  baixa: "rounded-full border-[1.5px] border-zinc-400 !bg-transparent dark:border-zinc-500",
} as const;

export function PriorityDot({ value }: { value: string | null | undefined }) {
  const p = normalizePriority(value);
  const label = `Prioridade ${PRIORITY_LABEL[p].toLowerCase()}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-block h-2 w-2 shrink-0 ${PRIORITY_DOT[p]} ${PRIORITY_SHAPE[p]}`}
    />
  );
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
      // A área de toque é maior que o desenho.
      className={`relative flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border transition-colors before:absolute before:-inset-3 before:content-[''] disabled:opacity-50 ${
        checked
          ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500"
          : "border-muted-foreground/80 hover:border-primary"
      }`}
    >
      {checked ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : null}
    </button>
  );
}
