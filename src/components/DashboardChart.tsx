import { useMemo, useState } from "react";
import { ChartTable } from "@/components/ChartTable";
import { todayIso } from "@/lib/tasks";
import { Skeleton } from "@/components/ui/Skeleton";
import { chartMotion } from "@/lib/chartMotion";
import { kpiCompletedColor, kpiPendingColor, kpiRateColor, rateBarColor } from "@/lib/utils";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  BarChart,
  Bar,
} from "recharts";

interface Task {
  completed: boolean;
}

interface DashboardChartProps {
  calendarData: Record<string, Task[]>;
  loading?: boolean;
}

const MONTH_LABELS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

export function DashboardChart({ calendarData, loading = false }: DashboardChartProps) {
  const now = new Date();
  const today = todayIso();
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());

  const { dailySeries, monthlySeries, totals } = useMemo(() => {
    // Todos os dias do mês e todos os meses do ano (zeros incluídos),
    // para o gráfico não "pular" dias sem atividade.
    const daysInMonth = new Date(selectedYear, selectedMonth, 0).getDate();
    const daily = Array.from({ length: daysInMonth }, (_, i) => ({
      day: String(i + 1).padStart(2, "0"),
      completed: 0,
      pending: 0,
    }));
    // O que ainda vai acontecer aparece no gráfico, mas não conta como pendência.
    let ahead = 0;
    const monthly = MONTH_LABELS.map((month) => ({ month, completed: 0, pending: 0 }));

    Object.entries(calendarData).forEach(([date, tasks]) => {
      const [year, month, day] = date.split("-").map(Number);
      if (year !== selectedYear || !monthly[month - 1]) return;
      tasks.forEach((task) => {
        const key = task.completed ? "completed" : "pending";
        monthly[month - 1][key] += 1;
        if (month === selectedMonth && daily[day - 1]) {
          daily[day - 1][key] += 1;
          if (!task.completed && date > today) ahead += 1;
        }
      });
    });

    const completedTotal = daily.reduce((acc, i) => acc + i.completed, 0);
    const pendingTotal = daily.reduce((acc, i) => acc + i.pending, 0) - ahead;
    const due = completedTotal + pendingTotal;

    return {
      dailySeries: daily,
      monthlySeries: monthly,
      totals: {
        total: due + ahead,
        ahead,
        due,
        completed: completedTotal,
        pending: pendingTotal,
        rate: due > 0 ? Math.round((completedTotal / due) * 100) : 0,
      },
    };
  }, [calendarData, selectedMonth, selectedYear, today]);

  const years = useMemo(() => {
    // O ano atual entra sempre: é o que abre escolhido.
    const yearSet = new Set<number>([Number(today.slice(0, 4))]);

    Object.keys(calendarData).forEach((date) => {
      const [year] = date.split("-").map(Number);
      if (!Number.isNaN(year)) yearSet.add(year);
    });

    return Array.from(yearSet).sort((a, b) => b - a);
  }, [calendarData, today]);

  const selectedPeriodLabel = `${MONTH_LABELS[selectedMonth - 1]}/${selectedYear}`;

  const chartTick = { fontSize: 11, fill: "hsl(var(--muted-foreground))" };
  const tooltipStyle = {
    contentStyle: {
      background: "hsl(var(--popover))",
      border: "1px solid hsl(var(--border))",
      borderRadius: 6,
      fontSize: 12,
      color: "hsl(var(--popover-foreground))",
      boxShadow: "0 4px 16px rgb(0 0 0 / 0.12)",
    },
    labelStyle: { color: "hsl(var(--muted-foreground))", marginBottom: 2 },
    cursor: { fill: "hsl(var(--muted) / 0.5)" },
  };
  const DONE = "#10b981";
  const PENDING = "#64748b";
  const selectCls =
    "h-8 rounded-md border border-input bg-background px-2 text-[13px] text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 [color-scheme:light] dark:[color-scheme:dark]";

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Carregando o gráfico">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[92px]" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Período do gráfico</span>
        <select aria-label="Mês" value={selectedMonth} onChange={(e) => setSelectedMonth(Number(e.target.value))} className={selectCls}>
          {MONTH_LABELS.map((month, i) => (
            <option key={month} value={i + 1}>
              {month}
            </option>
          ))}
        </select>
        <select aria-label="Ano" value={selectedYear} onChange={(e) => setSelectedYear(Number(e.target.value))} className={selectCls}>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Total · {selectedPeriodLabel}</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{totals.total}</p>
          {totals.ahead > 0 ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {totals.ahead} ainda por vir
            </p>
          ) : null}
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Concluídas</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${kpiCompletedColor(totals.completed)}`}>{totals.completed}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Pendentes</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${kpiPendingColor(totals.pending)}`}>{totals.pending}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">Conclusão</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${kpiRateColor(totals.rate, totals.due)}`}>{totals.due > 0 ? `${totals.rate}%` : "—"}</p>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted">
            <div className={`h-full rounded-full ${rateBarColor(totals.rate, totals.due)}`} style={{ width: `${totals.rate}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Atividades por dia</h3>
            <span className="text-xs text-muted-foreground">{selectedPeriodLabel}</span>
          </div>
          <ChartTable
            caption={`Atividades por dia em ${selectedPeriodLabel}`}
            rows={dailySeries.map((d) => ({ label: `Dia ${d.day}`, done: d.completed, pending: d.pending }))}
          />
          <div className="relative h-60 w-full min-w-0 p-3 sm:h-72" aria-hidden={totals.total > 0}>
            {totals.total === 0 && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center px-6 text-center">
                <p className="rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                  Nenhuma atividade neste mês.
                </p>
              </div>
            )}
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="fillDone" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={DONE} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={DONE} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="fillPending" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PENDING} stopOpacity={0.25} />
                    <stop offset="100%" stopColor={PENDING} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={chartTick} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                <YAxis width={32} tick={chartTick} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip {...tooltipStyle} cursor={{ stroke: "hsl(var(--border))" }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: "12px", paddingTop: 4 }} />
                <Area type="monotone" dataKey="completed" stackId="day" stroke={DONE} strokeWidth={2} fill="url(#fillDone)" name="Concluídas" {...chartMotion()} />
                <Area type="monotone" dataKey="pending" stackId="day" stroke={PENDING} strokeWidth={2} fill="url(#fillPending)" name="Pendentes" {...chartMotion()} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold">Atividades por mês</h3>
            <span className="text-xs text-muted-foreground">{selectedYear}</span>
          </div>
          <ChartTable
            caption={`Atividades por mês em ${selectedYear}`}
            rows={monthlySeries.map((m) => ({ label: m.month, done: m.completed, pending: m.pending }))}
          />
          <div className="h-60 w-full min-w-0 p-3 sm:h-72" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="month" tick={chartTick} tickLine={false} axisLine={false} />
                <YAxis width={32} tick={chartTick} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip {...tooltipStyle} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: "12px", paddingTop: 4 }} />
                <Bar dataKey="completed" stackId="a" fill={DONE} name="Concluídas" maxBarSize={22} {...chartMotion()} />
                <Bar dataKey="pending" stackId="a" fill={PENDING} name="Pendentes" radius={[3, 3, 0, 0]} maxBarSize={22} {...chartMotion()} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
