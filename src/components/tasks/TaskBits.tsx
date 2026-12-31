import { Check } from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, normalizePriority, type TaskStatus } from "@/lib/tasks";

const PRIORITY_STYLE = {
  alta: "bg-danger/10 text-danger-ink ring-danger/25",
  media: "bg-info/10 text-info-ink ring-info/25",
  baixa: "bg-quiet/10 text-quiet-ink ring-quiet/25",
} as const;

const PRIORITY_DOT = {
  alta: "bg-danger",
  media: "bg-info",
  baixa: "bg-quiet",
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
  baixa: "rounded-full border-[1.5px] border-quiet !bg-transparent",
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
  concluida: "bg-success/10 text-success-ink ring-success/25",
  pendente: "bg-muted text-muted-foreground ring-border",
  atrasada: "bg-warning/10 text-warning-ink ring-warning/30",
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
          ? "border-success bg-success text-success-foreground"
          : "border-muted-foreground/80 hover:border-primary"
      }`}
    >
      {checked ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : null}
    </button>
  );
}
