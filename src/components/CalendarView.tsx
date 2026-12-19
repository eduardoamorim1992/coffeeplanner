import { MonthlyView } from "@/components/MonthlyView";
import { WeeklyView } from "@/components/WeeklyView";
import { MiniDayTaskList } from "@/components/MiniDayTaskList";
import { ActionButton } from "@/components/ui/ActionButton";
import {
  CalendarDays,
  CalendarRange,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import { getPreferences } from "@/lib/preferences";
import type { Dispatch, SetStateAction, ReactNode } from "react";

interface Task {
  id: string;
  title: string;
  time?: string;
  completed: boolean;
  priority: "alta" | "media" | "baixa";
}

interface CalendarViewProps {
  calendarData: Record<string, Task[]>;
  setCalendarData: Dispatch<SetStateAction<Record<string, Task[]>>>;
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
  loadingReplicate: boolean;
  /** Mês de origem (0–11) = mês visível no calendário; réplicas vão para o mês seguinte. */
  onReplicateMonth: (sourceYear: number, sourceMonthIndex: number) => void;
  canReplicate: boolean;
  /** Ações extras na barra do calendário (ex.: conectar/sincronizar Outlook). */
  actionSlot?: ReactNode;
}

const today = new Date();

export function CalendarView({
  calendarData,
  setCalendarData,
  selectedDate,
  setSelectedDate,
  loadingReplicate,
  onReplicateMonth,
  canReplicate,
  actionSlot,
}: CalendarViewProps) {
  // Começa na visualização escolhida em Configurações.
  const [calendarMode, setCalendarMode] = useState<"month" | "week">(() => getPreferences().calendarView);
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [viewYear, setViewYear] = useState(today.getFullYear());

  const changeMonth = (offset: number) => {
    const newDate = new Date(viewYear, viewMonth + offset, 1);
    setViewMonth(newDate.getMonth());
    setViewYear(newDate.getFullYear());
  };

  return (
    <div className="space-y-2 transition-all duration-300 sm:space-y-3 md:space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <div
          role="tablist"
          aria-label="Visualização do calendário"
          className="inline-flex w-full rounded-md border border-border bg-muted/40 p-0.5 sm:w-auto"
        >
          {(
            [
              ["month", "Mês", CalendarDays],
              ["week", "Semana", CalendarRange],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={calendarMode === mode}
              onClick={() => setCalendarMode(mode)}
              className={`flex h-8 flex-1 items-center justify-center gap-1.5 rounded px-3 text-[13px] font-medium transition-colors sm:flex-none ${
                calendarMode === mode
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto sm:justify-end [&>*]:flex-1 sm:[&>*]:flex-none">
          {canReplicate && (
            <ActionButton
              onClick={() => onReplicateMonth(viewYear, viewMonth)}
              disabled={loadingReplicate}
              variant="secondary"
              className="w-full sm:w-auto"
              icon={
                loadingReplicate ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden />
                )
              }
            >
              {loadingReplicate ? (
                "Copiando..."
              ) : (
                <>
                  <span className="sm:hidden">Próximo mês</span>
                  <span className="hidden sm:inline">Replicar para o próximo mês</span>
                </>
              )}
            </ActionButton>
          )}
          {actionSlot}
        </div>
      </div>

      {calendarMode === "month" ? (
        <div className="flex w-full min-w-0 flex-col gap-2 sm:gap-3 lg:flex-row lg:gap-5 lg:items-start">
          <div className="w-full max-w-4xl shrink-0">
            <MonthlyView
              calendarData={calendarData}
              currentMonth={viewMonth}
              currentYear={viewYear}
              selectedDate={selectedDate}
              onMonthChange={changeMonth}
              onSelectDate={(date) => {
                setSelectedDate(date);
              }}
            />
          </div>
          <div className="w-full lg:flex-1 lg:min-w-0 lg:max-w-md xl:max-w-lg">
            <MiniDayTaskList
              isoDate={selectedDate}
              calendarData={calendarData}
              setCalendarData={setCalendarData}
              onOpenWeek={() => setCalendarMode("week")}
            />
          </div>
        </div>
      ) : (
        <div className="w-full min-w-0">
          <WeeklyView
            calendarData={calendarData}
            setCalendarData={setCalendarData}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
          />
        </div>
      )}
    </div>
  );
}
