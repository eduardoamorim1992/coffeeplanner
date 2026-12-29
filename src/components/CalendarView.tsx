import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { CalendarDays, CalendarRange, CopyPlus, Loader2 } from "lucide-react";
import { MonthlyView } from "@/components/MonthlyView";
import { WeeklyView } from "@/components/WeeklyView";
import { MiniDayTaskList } from "@/components/MiniDayTaskList";
import { ActionButton } from "@/components/ui/ActionButton";
import type { CalendarData } from "@/lib/calendarDayTasks";
import { getPreferences } from "@/lib/preferences";
import { toIso } from "@/lib/tasks";
import type { TaskPerson } from "@/lib/uiStore";

interface CalendarViewProps {
  calendarData: CalendarData;
  setCalendarData: Dispatch<SetStateAction<CalendarData>>;
  /** O dia escolhido manda no mês e na semana que aparecem. */
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
  today: string;
  loading: boolean;
  /** Agenda da própria pessoa: dá para criar, repetir e copiar o mês. */
  own: boolean;
  /** Agenda de alguém da equipe de quem é gestor: dá para criar e repetir. */
  person?: TaskPerson;
  copying: boolean;
  onCopyMonth: () => void;
  /** Ações extras na barra do calendário (ex.: conectar/sincronizar Outlook). */
  actionSlot?: ReactNode;
}

const MODES = [
  ["month", "Mês", CalendarDays],
  ["week", "Semana", CalendarRange],
] as const;

export function CalendarView({
  calendarData,
  setCalendarData,
  selectedDate,
  setSelectedDate,
  today,
  loading,
  own,
  person,
  copying,
  onCopyMonth,
  actionSlot,
}: CalendarViewProps) {
  // Começa na visualização escolhida em Configurações.
  const [mode, setMode] = useState<"month" | "week">(() => getPreferences().calendarView);
  const [year, month] = selectedDate.split("-").map(Number);
  const canAdd = own || person !== undefined;
  const monthName = (offset: number) => new Date(year, month - 1 + offset, 1).toLocaleDateString("pt-BR", { month: "long" });

  /** Muda de mês e leva o dia escolhido junto: hoje, se for o mês atual, ou o dia 1. */
  function changeMonth(offset: number) {
    const first = toIso(new Date(year, month - 1 + offset, 1));
    setSelectedDate(first.slice(0, 7) === today.slice(0, 7) ? today : first);
  }

  return (
    <div className="space-y-3 md:space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div role="tablist" aria-label="Visualização do calendário" className="inline-flex w-full rounded-md border border-border bg-muted/40 p-0.5 sm:w-auto">
          {MODES.map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded px-3 text-[13px] font-medium transition-colors sm:flex-none ${
                mode === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
          {selectedDate !== today ? <ActionButton onClick={() => setSelectedDate(today)}>Hoje</ActionButton> : null}
          {own ? (
            <ActionButton
              onClick={onCopyMonth}
              disabled={copying}
              title="Copia sua rotina deste mês para o mês seguinte"
              icon={copying ? <Loader2 className="animate-spin" aria-hidden /> : <CopyPlus aria-hidden />}
            >
              {copying ? "Copiando…" : `Copiar ${monthName(0)} para ${monthName(1)}`}
            </ActionButton>
          ) : null}
          {actionSlot}
        </div>
      </div>

      {mode === "month" ? (
        <div className="flex w-full min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:gap-5">
          <div className="w-full min-w-0 lg:max-w-4xl lg:flex-[2]" aria-busy={loading}>
            <MonthlyView
              calendarData={calendarData}
              currentMonth={month - 1}
              currentYear={year}
              today={today}
              selectedDate={selectedDate}
              onMonthChange={changeMonth}
              onSelectDate={setSelectedDate}
            />
          </div>
          <div className="w-full lg:min-w-[260px] lg:max-w-lg lg:flex-1">
            <MiniDayTaskList
              isoDate={selectedDate}
              today={today}
              calendarData={calendarData}
              setCalendarData={setCalendarData}
              onOpenWeek={() => setMode("week")}
              canAdd={canAdd}
              person={person}
              loading={loading}
            />
          </div>
        </div>
      ) : (
        <div aria-busy={loading}>
          <WeeklyView
            calendarData={calendarData}
            setCalendarData={setCalendarData}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            today={today}
            canAdd={canAdd}
            person={person}
          />
        </div>
      )}
    </div>
  );
}
