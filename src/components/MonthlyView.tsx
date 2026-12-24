import { Fragment, useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { PriorityDot } from "@/components/tasks/TaskBits";
import { describeDay, summarizeDay, type CalendarData, type CalendarTask } from "@/lib/calendarDayTasks";
import { getISOWeek } from "@/lib/dates";
import { getHolidayName } from "@/lib/holidays";
import { PRIORITIES, cleanTitle, toIso } from "@/lib/tasks";
import { capitalizeFirst } from "@/lib/utils";

const WEEK_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];
const WEEK_LONG = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const COUNT_COLOR = {
  alta: "text-red-700 dark:text-red-400",
  media: "text-sky-700 dark:text-sky-400",
  baixa: "text-zinc-600 dark:text-zinc-400",
} as const;

interface Props {
  calendarData: CalendarData;
  /** 0 a 11 */
  currentMonth: number;
  currentYear: number;
  today: string;
  /** Dia em foco na lista ao lado (AAAA-MM-DD) */
  selectedDate: string;
  onMonthChange: (offset: number) => void;
  onSelectDate: (date: string) => void;
}

export function MonthlyView({ calendarData, currentMonth, currentYear, today, selectedDate, onMonthChange, onSelectDate }: Props) {
  const [tooltip, setTooltip] = useState<{ date: string; rect: DOMRect } | null>(null);
  const hideRef = useRef<number>();

  const showTooltip = useCallback((date: string, rect: DOMRect) => {
    window.clearTimeout(hideRef.current);
    setTooltip({ date, rect });
  }, []);
  const hideTooltip = useCallback(() => {
    window.clearTimeout(hideRef.current);
    hideRef.current = window.setTimeout(() => setTooltip(null), 100);
  }, []);

  function changeMonth(offset: number) {
    window.clearTimeout(hideRef.current);
    setTooltip(null);
    onMonthChange(offset);
  }

  const startWeekDay = new Date(currentYear, currentMonth, 1).getDay();
  const totalDays = new Date(currentYear, currentMonth + 1, 0).getDate();
  const days: (string | null)[] = [
    ...Array.from({ length: startWeekDay }, () => null),
    ...Array.from({ length: totalDays }, (_, i) => toIso(new Date(currentYear, currentMonth, i + 1))),
  ];
  const navClass =
    "flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-8 sm:w-8";

  return (
    <div className="flex h-full w-full flex-col space-y-2 sm:space-y-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <button type="button" aria-label="Mês anterior" onClick={() => changeMonth(-1)} className={navClass}>
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <h2 className="flex-1 px-1 text-center text-sm font-semibold leading-tight md:text-base" aria-live="polite">
          {capitalizeFirst(
            new Date(currentYear, currentMonth).toLocaleString("pt-BR", { month: "long", year: "numeric" })
          )}
        </h2>
        <button type="button" aria-label="Próximo mês" onClick={() => changeMonth(1)} className={navClass}>
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>

      {/* No celular, o número da semana sai: o espaço é dos dias. */}
      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-muted-foreground sm:grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] sm:gap-1 sm:text-xs" aria-hidden>
        <div title="Número da semana" className="hidden sm:block">#</div>
        {WEEK_LONG.map((day, i) => (
          <div key={day} className="truncate font-medium">
            <span className="sm:hidden">{WEEK_SHORT[i]}</span>
            <span className="hidden sm:inline">{day}</span>
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-7 gap-0.5 sm:grid-cols-[1.75rem_repeat(7,minmax(0,1fr))] md:gap-1">
        {days.map((date, index) => {
          const row = Math.floor(index / 7);
          const weekCell =
            index % 7 === 0 ? (
              <div className="hidden items-center justify-center text-[10px] tabular-nums text-muted-foreground sm:flex" aria-hidden>
                {getISOWeek(new Date(currentYear, currentMonth, 1 - startWeekDay + row * 7 + 4))}
              </div>
            ) : null;
          if (!date) {
            return (
              <Fragment key={index}>
                {weekCell}
                <div className="min-h-[2.875rem] sm:min-h-[3.5rem] md:min-h-[5rem]" />
              </Fragment>
            );
          }

          const tasks = calendarData[date] || [];
          const { total, done, pending, late } = summarizeDay(date, tasks, today);
          const allDone = total > 0 && done === total;
          const isToday = date === today;
          const holiday = getHolidayName(date);
          // Só chama atenção o que precisa dela: dia que passou com pendência.
          const tone =
            late > 0
              ? "border-amber-500/60 bg-amber-500/10"
              : allDone
                ? "border-emerald-500/40 bg-emerald-500/10"
                : `bg-card hover:bg-muted/50 ${holiday ? "border-dashed border-muted-foreground/40" : "border-border"}`;

          return (
            <Fragment key={index}>
              {weekCell}
              <button
                type="button"
                onClick={() => onSelectDate(date)}
                onMouseEnter={(e) => (total > 0 || holiday) && showTooltip(date, e.currentTarget.getBoundingClientRect())}
                onMouseLeave={hideTooltip}
                aria-label={describeDay(date, tasks, today)}
                aria-pressed={selectedDate === date}
                aria-current={isToday ? "date" : undefined}
                className={`relative flex min-h-[2.875rem] cursor-pointer touch-manipulation flex-col justify-start rounded border p-1 text-left transition-colors sm:min-h-[3.5rem] md:min-h-[5rem] md:rounded-md md:p-1.5 ${tone} ${
                  selectedDate === date ? "z-10 ring-2 ring-primary" : ""
                }`}
              >
                <span className="flex flex-col items-start sm:flex-row sm:items-center sm:justify-between">
                  <span
                    className={`flex h-5 items-center text-xs font-semibold tabular-nums ${
                      isToday
                        ? "w-5 justify-center rounded-full bg-primary text-primary-foreground"
                        : "px-0.5 sm:text-sm"
                    }`}
                  >
                    {Number(date.slice(8))}
                  </span>
                  {total > 0 ? (
                    <span
                      className={`flex h-4 items-center gap-0.5 px-0.5 text-[10px] tabular-nums ${
                        late > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"
                      }`}
                    >
                      {allDone ? <Check className="h-3 w-3 text-emerald-700 dark:text-emerald-400" aria-hidden /> : null}
                      <span className={allDone ? "hidden sm:inline" : undefined}>
                        {done}/{total}
                      </span>
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 hidden flex-wrap items-center gap-x-1.5 gap-y-0.5 px-0.5 text-xs tabular-nums sm:flex">
                  {PRIORITIES.map((p) =>
                    pending[p] > 0 ? (
                      <span key={p} className={`flex items-center gap-0.5 ${COUNT_COLOR[p]}`}>
                        <PriorityDot value={p} />
                        {pending[p]}
                      </span>
                    ) : null
                  )}
                </span>
                {late > 0 ? (
                  <span className="mt-0.5 hidden truncate px-0.5 text-[10px] font-medium leading-tight text-amber-700 dark:text-amber-400 md:block">
                    {late} atrasada{late === 1 ? "" : "s"}
                  </span>
                ) : null}
                {holiday ? (
                  <span className="mt-0.5 hidden truncate px-0.5 text-[10px] leading-tight text-muted-foreground sm:block">{holiday}</span>
                ) : null}
              </button>
            </Fragment>
          );
        })}
      </div>

      {/* Fora da grade, para não ser cortado por ela. */}
      {tooltip
        ? createPortal(
            <DayTooltip
              date={tooltip.date}
              rect={tooltip.rect}
              tasks={calendarData[tooltip.date] || []}
              onMouseEnter={() => window.clearTimeout(hideRef.current)}
              onMouseLeave={hideTooltip}
            />,
            document.body
          )
        : null}
    </div>
  );
}

const TOOLTIP_WIDTH = 320;
const TOOLTIP_GAP = 8;

function DayTooltip({
  date,
  rect,
  tasks,
  onMouseEnter,
  onMouseLeave,
}: {
  date: string;
  rect: DOMRect;
  tasks: CalendarTask[];
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const ordered = [...tasks.filter((t) => !t.completed), ...tasks.filter((t) => t.completed)];
  const done = tasks.filter((t) => t.completed).length;
  const holiday = getHolidayName(date);
  const below = window.innerHeight - rect.bottom - TOOLTIP_GAP;
  const above = rect.top - TOOLTIP_GAP;
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - TOOLTIP_WIDTH - 12));

  return (
    <div
      aria-hidden
      className="fixed z-[90] hidden max-h-[250px] w-[320px] animate-fade-in flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-lg md:flex"
      style={
        below < 220 && above >= below
          ? { bottom: window.innerHeight - rect.top + TOOLTIP_GAP, left }
          : { top: rect.bottom + TOOLTIP_GAP, left }
      }
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="shrink-0 border-b border-border px-4 py-2.5 text-xs text-muted-foreground">
        {holiday ? <div className="font-medium text-foreground">Feriado: {holiday}</div> : null}
        {tasks.length > 0 ? `${done} de ${tasks.length} concluída${tasks.length === 1 ? "" : "s"}` : "Nenhuma atividade"}
      </div>
      {ordered.length > 0 ? (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-4 py-2.5">
          {ordered.map((t) => (
            <li key={t.id} className={`break-words text-xs ${t.completed ? "text-muted-foreground line-through" : ""}`}>
              {t.time ? <span className="mr-1.5 font-mono text-muted-foreground">{t.time}</span> : null}
              {cleanTitle(t.title)}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
