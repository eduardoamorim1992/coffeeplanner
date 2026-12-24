import { useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { ActionButton } from "@/components/ui/ActionButton";
import { useToday } from "@/hooks/useToday";
import { repeatDates, repeatWindow } from "@/lib/routine";
import { cleanTitle, formatDateBR, parseIso } from "@/lib/tasks";
import type { CalendarTask } from "@/lib/calendarDayTasks";

/** Segunda a domingo, como na visão da semana. */
const WEEKDAYS = [
  [1, "Seg", "Segunda-feira"],
  [2, "Ter", "Terça-feira"],
  [3, "Qua", "Quarta-feira"],
  [4, "Qui", "Quinta-feira"],
  [5, "Sex", "Sexta-feira"],
  [6, "Sáb", "Sábado"],
  [0, "Dom", "Domingo"],
] as const;

type Props = {
  task: CalendarTask;
  sourceDate: string;
  /** Semana aberta, para o atalho "dias com atividades". */
  week: { date: string; tasks: unknown[] }[];
  onClose: () => void;
  onConfirm: (dates: string[]) => void;
};

/** Repete uma atividade nos dias da semana escolhidos. */
export function ReplicateTaskDialog({ task, sourceDate, week, onClose, onConfirm }: Props) {
  const today = useToday();
  const sourceDay = parseIso(sourceDate).getDay();
  const [selected, setSelected] = useState<Set<number>>(() => new Set([sourceDay]));

  const busyDays = useMemo(
    () => new Set(week.filter((d) => d.tasks.length > 0).map((d) => parseIso(d.date).getDay())),
    [week]
  );
  const range = repeatWindow(sourceDate, today);
  const dates = useMemo(() => repeatDates(sourceDate, selected, today), [sourceDate, selected, today]);

  const presets: { label: string; days: number[] }[] = [
    { label: "Segunda a sexta", days: [1, 2, 3, 4, 5] },
    { label: "Todos os dias", days: [0, 1, 2, 3, 4, 5, 6] },
    { label: "Dias com atividades nesta semana", days: [...busyDays] },
  ];

  function toggle(day: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(day)) next.add(day);
      return next;
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Repetir atividade"
      description={`${task.time ? `${task.time} ` : ""}${cleanTitle(task.title)}`}
      footer={
        <>
          <ActionButton onClick={onClose}>Cancelar</ActionButton>
          <ActionButton variant="primary" disabled={dates.length === 0} onClick={() => onConfirm(dates)}>
            {dates.length === 0 ? "Escolha os dias" : `Criar ${dates.length} atividade${dates.length === 1 ? "" : "s"}`}
          </ActionButton>
        </>
      }
    >
      <div className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-[13px] font-medium">Em quais dias?</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map(([day, short, long]) => {
              const on = selected.has(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={on}
                  aria-label={long}
                  onClick={() => toggle(day)}
                  className={`h-10 rounded-md border text-xs font-medium transition-colors ${
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {short}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <ActionButton key={p.label} disabled={p.days.length === 0} onClick={() => setSelected(new Set(p.days))}>
              {p.label}
            </ActionButton>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          De {formatDateBR(range.from)} a {formatDateBR(range.to)}. Feriados nacionais e dias que já têm esta atividade ficam de fora.
        </p>
      </div>
    </Modal>
  );
}
