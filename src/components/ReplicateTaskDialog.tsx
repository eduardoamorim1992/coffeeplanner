import { useCallback, useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { CalendarTask } from "@/lib/calendarDayTasks";
import { ActionButton } from "@/components/ui/ActionButton";

function parseLocalDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Ordem Seg → Dom (igual à grade semanal) */
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

const WEEKDAY_LABEL: Record<number, string> = {
  0: "Dom",
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
};

type WeekDayColumn = {
  date: string;
  tasks: unknown[];
};

type Props = {
  task: CalendarTask;
  sourceDate: string;
  /** Colunas da semana atual (para o preset “dias com atividades”) */
  week: WeekDayColumn[];
  onClose: () => void;
  onConfirm: (weekdays: Set<number>) => void;
};

export function ReplicateTaskDialog({
  task,
  sourceDate,
  week,
  onClose,
  onConfirm,
}: Props) {
  const sourceDow = useMemo(
    () => parseLocalDate(sourceDate).getDay(),
    [sourceDate]
  );

  const [selected, setSelected] = useState<Set<number>>(
    () => new Set([sourceDow])
  );

  const monthLabel = useMemo(() => {
    const d = parseLocalDate(sourceDate);
    return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  }, [sourceDate]);

  const busyWeekdays = useMemo(() => {
    const s = new Set<number>();
    for (const col of week) {
      if ((col.tasks?.length ?? 0) > 0) {
        s.add(parseLocalDate(col.date).getDay());
      }
    }
    return s;
  }, [week]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const toggleDay = useCallback((dow: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(dow)) next.delete(dow);
      else next.add(dow);
      return next;
    });
  }, []);

  const applyPreset = useCallback((days: Set<number>) => {
    setSelected(new Set(days));
  }, []);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="presentation"
    >
      <button
        type="button"
        aria-label="Fechar"
        className="absolute inset-0 bg-black/50"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="replicate-task-title"
        className="relative flex max-h-[min(92vh,640px)] w-full flex-col overflow-hidden rounded-t-xl border border-border bg-card text-card-foreground shadow-xl animate-in fade-in duration-150 sm:max-w-md sm:rounded-lg"
      >
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 pb-3 pt-4">
          <div className="min-w-0 space-y-1">
            <p
              id="replicate-task-title"
              className="text-base font-semibold leading-snug text-foreground"
            >
              Replicar atividade
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              No mês de{" "}
              <span className="font-medium text-foreground">
                {monthLabel}
              </span>
              , criar a mesma tarefa em todos os dias que coincidirem com os
              dias da semana marcados abaixo.
            </p>
            <div className="mt-2 rounded-md border border-border bg-muted/40 px-3 py-2">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Tarefa
              </p>
              <p className="mt-0.5 break-words text-sm text-foreground">
                {task.time ? (
                  <span className="mr-1.5 font-mono tabular-nums text-muted-foreground">
                    {task.time}
                  </span>
                ) : null}
                {task.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1.5 shrink-0 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Fechar diálogo"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Atalhos
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPreset(busyWeekdays)}
                disabled={busyWeekdays.size === 0}
                className="h-7 rounded-md border border-primary/40 bg-primary/10 px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary/15 disabled:pointer-events-none disabled:opacity-40"
              >
                Dias com atividades (esta semana)
              </button>
              <button
                type="button"
                onClick={() => applyPreset(new Set([1, 2, 3, 4, 5]))}
                className="h-7 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                Segunda a sexta
              </button>
              <button
                type="button"
                onClick={() => applyPreset(new Set([0, 1, 2, 3, 4, 5, 6]))}
                className="h-7 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                Toda a semana
              </button>
              <button
                type="button"
                onClick={() => applyPreset(new Set([sourceDow]))}
                className="h-7 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                Só o mesmo dia da semana
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Dias da semana
            </p>
            <div className="grid grid-cols-7 gap-2">
              {WEEKDAY_ORDER.map((dow) => {
                const on = selected.has(dow);
                const isSource = dow === sourceDow;
                return (
                  <button
                    key={dow}
                    type="button"
                    onClick={() => toggleDay(dow)}
                    className={`relative h-10 rounded-md text-xs font-medium transition-colors ${
                      on
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                    aria-pressed={on}
                    aria-label={`${WEEKDAY_LABEL[dow]}${on ? ", selecionado" : ""}`}
                  >
                    {WEEKDAY_LABEL[dow]}
                    {isSource ? (
                      <span
                        className="absolute -right-1 -top-1.5 rounded bg-amber-500 px-1 text-[8px] font-semibold uppercase leading-[14px] text-zinc-950"
                        title="Dia da semana desta tarefa"
                      >
                        base
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              O dia de origem não será duplicado. Combinações que já existirem
              (mesma data, hora e título) são ignoradas.
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
          <ActionButton onClick={onClose} variant="secondary" className="flex-1 sm:flex-none">
            Cancelar
          </ActionButton>
          <ActionButton
            disabled={selected.size === 0}
            onClick={() => onConfirm(selected)}
            variant="primary"
            className="flex-1 sm:flex-none"
          >
            Replicar
          </ActionButton>
        </div>
      </div>
    </div>
  );
}
