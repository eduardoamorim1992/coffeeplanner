import type { DayBar } from "@/lib/tasks";

export type WeekBar = DayBar & { label: string };

/** "Sua semana": cada barra é a parte concluída das atividades daquele dia. */
export function WeekBarsChart({ bars, today, ariaLabel }: { bars: WeekBar[]; today: string; ariaLabel: string }) {
  return (
    <div className="flex items-end justify-between gap-2" role="img" aria-label={ariaLabel}>
      {bars.map((b) => (
        <div
          key={b.iso}
          className="flex flex-1 flex-col items-center gap-1"
          title={b.total ? `${b.done} de ${b.total} concluídas (${b.pct}%)` : "Sem atividades"}
        >
          <div
            className={`relative flex h-20 w-full max-w-[28px] items-end overflow-hidden rounded-sm ${
              b.total ? "bg-muted-foreground/20" : "bg-muted"
            }`}
          >
            <div className="w-full bg-emerald-500 transition-[height] duration-300" style={{ height: `${b.pct}%` }} />
          </div>
          <span className={`mt-0.5 text-[10px] uppercase ${b.iso === today ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
            {b.label}
          </span>
          <span
            className={`text-[10px] tabular-nums ${
              b.total && b.done === b.total ? "font-medium text-foreground" : "text-muted-foreground"
            }`}
          >
            {b.total ? `${b.done}/${b.total}` : "–"}
          </span>
        </div>
      ))}
    </div>
  );
}
