import type { GlobalCalendarData } from "@/types/db";

interface Props {
  globalCalendarData: GlobalCalendarData;
}

export function AlertsPanel({ globalCalendarData }: Props) {
  const alerts: string[] = [];

  Object.entries(globalCalendarData).forEach(
    ([, calendar]) => {
      Object.entries(calendar).forEach(
        ([date, tasks]) => {
          tasks.forEach((task) => {
            if (
              (task.priority ?? task.prioridade) === "alta" &&
              !task.completed
            ) {
              const who = task.userName || "Colaborador";
              alerts.push(
                `${who}: alta prioridade pendente (${date})`
              );
            }
          });
        }
      );
    }
  );

  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <span className={`h-2 w-2 rounded-full ${alerts.length > 0 ? "bg-red-500" : "bg-emerald-500"}`} aria-hidden />
        Alertas
        {alerts.length > 0 ? (
          <span className="rounded bg-red-500/15 px-1.5 text-[11px] font-medium text-red-600 dark:text-red-400">{alerts.length}</span>
        ) : null}
      </h3>

      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum alerta no momento.
        </p>
      ) : (
        <div className="space-y-2 text-sm text-foreground/90">
          {alerts.slice(0, 5).map((alert, i) => (
            <div key={i}>• {alert}</div>
          ))}
        </div>
      )}
    </div>
  );
}