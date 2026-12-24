import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { PriorityDot } from "@/components/tasks/TaskBits";
import { useToday } from "@/hooks/useToday";
import { cleanTitle, compareByDateTime, normalizePriority, relativeDayLabel } from "@/lib/tasks";
import type { GlobalCalendarData } from "@/types/db";

const FIRST = 6;

/** Atividades de prioridade alta que ainda não foram concluídas, da mais antiga para a mais nova. */
export function AlertsPanel({ globalCalendarData }: { globalCalendarData: GlobalCalendarData }) {
  const today = useToday();
  const [all, setAll] = useState(false);
  const alerts = useMemo(
    () =>
      Object.values(globalCalendarData)
        .flatMap((byDay) => Object.values(byDay).flat())
        .filter((t) => !t.completed && normalizePriority(t.priority ?? t.prioridade) === "alta")
        .sort(compareByDateTime),
    [globalCalendarData]
  );
  const shown = all ? alerts : alerts.slice(0, FIRST);

  return (
    <Card
      title={`Prioridade alta em aberto${alerts.length > 0 ? ` (${alerts.length})` : ""}`}
      bodyClassName={alerts.length > 0 ? "p-0" : "p-4"}
    >
      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma atividade de prioridade alta pendente no período.</p>
      ) : (
        <>
          <ul className="divide-y divide-border">
            {shown.map((t) => (
              <li key={t.id}>
                <Link to={`/user/${t.user_id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50">
                  <PriorityDot value="alta" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{cleanTitle(t.titulo)}</span>
                    <span className="block truncate text-xs text-muted-foreground">{t.userName || "Colaborador"}</span>
                  </span>
                  <span className={`shrink-0 text-xs ${t.data < today ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
                    {relativeDayLabel(t.data, today)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {alerts.length > FIRST ? (
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              className="w-full border-t border-border px-4 py-2.5 text-left text-[13px] font-medium text-primary hover:underline"
            >
              {all ? "Mostrar menos" : `Mostrar todas (${alerts.length})`}
            </button>
          ) : null}
        </>
      )}
    </Card>
  );
}
