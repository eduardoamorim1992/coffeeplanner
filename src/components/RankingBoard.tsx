import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { kpiRateColor, rateBarColor } from "@/lib/utils";
import type { GlobalCalendarData } from "@/types/db";

const FIRST = 8;

/** Percentual concluído de cada pessoa no período. */
export function RankingBoard({ globalCalendarData }: { globalCalendarData: GlobalCalendarData }) {
  const [all, setAll] = useState(false);
  const ranking = useMemo(() => {
    // Por id: homônimos não se misturam.
    const people = new Map<string, { id: string; name: string; total: number; done: number }>();
    for (const t of Object.values(globalCalendarData).flatMap((byDay) => Object.values(byDay).flat())) {
      const id = String(t.user_id ?? "");
      const p = people.get(id) ?? { id, name: t.userName || "Sem usuário", total: 0, done: 0 };
      p.total++;
      if (t.completed) p.done++;
      people.set(id, p);
    }
    return [...people.values()]
      .map((p) => ({ ...p, rate: Math.round((p.done / p.total) * 100) }))
      // Mesmo percentual: quem concluiu mais vem antes.
      .sort((a, b) => b.rate - a.rate || b.done - a.done || a.name.localeCompare(b.name, "pt-BR"));
  }, [globalCalendarData]);

  return (
    <Card title="Conclusão por pessoa" bodyClassName={ranking.length > 0 ? "p-0" : "p-4"}>
      {ranking.length === 0 ? (
        <p className="text-sm text-muted-foreground">Ainda não há atividades no período.</p>
      ) : (
        <>
          <ol className="divide-y divide-border">
            {(all ? ranking : ranking.slice(0, FIRST)).map((p, i) => (
              <li key={p.id}>
                <Link to={`/user/${p.id}`} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50">
                  <span className="w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm">{p.name}</span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {p.done} de {p.total}
                      </span>
                    </span>
                    <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className={`block h-full rounded-full ${rateBarColor(p.rate, p.total)}`} style={{ width: `${p.rate}%` }} />
                    </span>
                  </span>
                  <span className={`w-10 shrink-0 text-right text-sm font-semibold tabular-nums ${kpiRateColor(p.rate, p.total)}`}>{p.rate}%</span>
                </Link>
              </li>
            ))}
          </ol>
          {ranking.length > FIRST ? (
            <button
              type="button"
              onClick={() => setAll((v) => !v)}
              className="w-full border-t border-border px-4 py-2.5 text-left text-[13px] font-medium text-primary hover:underline"
            >
              {all ? "Mostrar menos" : `Mostrar todos (${ranking.length})`}
            </button>
          ) : null}
        </>
      )}
    </Card>
  );
}
