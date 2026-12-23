import { RankingBoard } from "@/components/RankingBoard";
import { kpiCompletedColor, kpiPendingColor, kpiRateColor } from "@/lib/utils";
import { AlertsPanel } from "@/components/AlertsPanel";
import AppSidebar from "@/components/AppSidebar";
import { AppHeader } from "@/components/AppHeader";
import { PageHeader } from "@/components/layout/PageHeader";
import { MotivationalBar } from "@/components/MotivationalBar";
import { QuickInsightCapture } from "@/components/QuickInsightCapture";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { supabase } from "@/lib/supabase";
import { fetchApprovedShareTargetIds } from "@/lib/activityShares";
import { fetchAllPages } from "@/lib/tasks";
import type { AtividadeRow, GlobalCalendarData, UserRow } from "@/types/db";

import {
  LineChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";

import {
  CheckCircle2,
  Clock,
  ListTodo,
  TrendingUp,
  Users,
} from "lucide-react";

const MANAGER_ROLES = [
  "diretor",
  "coordenador",
  "supervisor",
  "gerente",
] as const;

/** YYYY-MM-DD no fuso local */
function formatDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Últimos `dayCount` dias corridos incluindo hoje */
function getPeriodBounds(dayCount: number): { start: string; end: string } {
  const end = new Date();
  end.setHours(12, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - (dayCount - 1));
  return { start: formatDateLocal(start), end: formatDateLocal(end) };
}

/** Lista cada dia entre start e end (inclusive), em ordem */
function enumerateDatesInclusive(startIso: string, endIso: string): string[] {
  const [sy, sm, sd] = startIso.split("-").map(Number);
  const [ey, em, ed] = endIso.split("-").map(Number);
  const out: string[] = [];
  const cur = new Date(sy, sm - 1, sd, 12, 0, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0, 0);
  while (cur <= end) {
    out.push(formatDateLocal(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function formatDateBR(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export default function Dashboard() {
  const [globalCalendarData, setGlobalCalendarData] =
    useState<GlobalCalendarData>({});

  const [stats, setStats] = useState({
    total: 0,
    completed: 0,
    pending: 0,
  });

  const [chartData, setChartData] = useState<
    { date: string; day: string; concluido: number; pendente: number }[]
  >([]);
  const [range, setRange] = useState<"7" | "30" | "365">("7");
  const [loading, setLoading] = useState(true);
  const [scopeTitle, setScopeTitle] = useState("");
  const [scopeDetail, setScopeDetail] = useState("");
  const [teamSize, setTeamSize] = useState<number | null>(null);
  const [periodHint, setPeriodHint] = useState("");

  useEffect(() => {
    async function loadData() {
      setLoading(true);

      const dayCount = range === "7" ? 7 : range === "30" ? 30 : 365;
      const { start: rangeStart, end: rangeEnd } = getPeriodBounds(dayCount);
      setPeriodHint(`${formatDateBR(rangeStart)} – ${formatDateBR(rangeEnd)}`);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user?.email) {
        setLoading(false);
        return;
      }

      const { data: meData, error: meError } = await supabase
        .from("users")
        .select("id, nome, role")
        .eq("email", user.email)
        .single();

      if (meError || !meData) {
        console.error("Usuário não encontrado na tabela users:", meError);
        setLoading(false);
        return;
      }

      const role = String(meData.role || "").toLowerCase().trim();

      let allowedUserIds: string[] | null = null;

      if (role === "admin") {
        allowedUserIds = null;
        setScopeTitle("Visão executiva");
        setScopeDetail("Dados de toda a organização.");
        setTeamSize(null);
      } else if (MANAGER_ROLES.includes(role as (typeof MANAGER_ROLES)[number])) {
        const { data: relations } = await supabase
          .from("user_managers")
          .select("user_id")
          .eq("manager_id", meData.id);

        const subordinates = relations?.map((r) => r.user_id) || [];
        allowedUserIds = [meData.id, ...subordinates];
        setScopeTitle("Dashboard da sua equipe");
        setScopeDetail(
          subordinates.length === 0
            ? `Olá, ${meData.nome}. Ainda não há colaboradores vinculados a você como gestor — exibindo apenas suas atividades. Peça ao admin para associar sua equipe em "Gerenciar Usuários".`
            : `Olá, ${meData.nome}. Indicadores seus e de ${subordinates.length} colaborador${subordinates.length === 1 ? "" : "es"} da sua equipe.`
        );
      } else {
        allowedUserIds = [meData.id];
        setScopeTitle("Seu desempenho");
        setScopeDetail(`Dados apenas das suas atividades, ${meData.nome}.`);
      }

      if (allowedUserIds !== null) {
        const sharedIds = await fetchApprovedShareTargetIds(meData.id);
        allowedUserIds = [...new Set([...allowedUserIds, ...sharedIds])];
        if (sharedIds.length > 0) {
          setScopeDetail((prev) =>
            prev.includes("compartilh")
              ? prev
              : `${prev} Inclui atividades de colaboradores que autorizaram você a visualizar.`
          );
        }
        setTeamSize(allowedUserIds.length);
      }

      // Em páginas: numa consulta só o banco para em 1000 atividades.
      const idsVisiveis = allowedUserIds;
      let data: AtividadeRow[];
      try {
        data = await fetchAllPages<AtividadeRow>((from, to) => {
          let query = supabase
            .from("atividades")
            .select("*")
            .gte("data", rangeStart)
            .lte("data", rangeEnd);
          if (idsVisiveis !== null) query = query.in("user_id", idsVisiveis);
          return query.order("data", { ascending: true }).order("id", { ascending: true }).range(from, to);
        });
      } catch (error) {
        console.error("Erro ao buscar dados:", error);
        setLoading(false);
        return;
      }

      const rows = data.filter(
        (t) =>
          t.data &&
          typeof t.data === "string" &&
          t.data >= rangeStart &&
          t.data <= rangeEnd
      );

      const userIds = [
        ...new Set(rows.map((t) => t.user_id).filter(Boolean)),
      ] as string[];

      let idToName: Record<string, string> = {};
      if (userIds.length > 0) {
        const { data: usersRows } = await supabase
          .from("users")
          .select("id, nome")
          .in("id", userIds);

        idToName = Object.fromEntries(
          (usersRows || []).map((u: Pick<UserRow, "id" | "nome">) => [u.id, u.nome])
        );
      }

      const globalData: GlobalCalendarData = {};

      let total = 0;
      let completed = 0;
      let pending = 0;

      const daily: Record<string, { c: number; p: number }> = {};

      rows.forEach((task) => {
        total++;

        const date = task.data;
        const divisionId = task.division_id || "equipe";

        const userName =
          idToName[task.user_id] ||
          (task.user_id ? `Usuário…${String(task.user_id).slice(0, 8)}` : "Sem usuário");

        const enriched = { ...task, userName };

        if (!globalData[divisionId]) {
          globalData[divisionId] = {};
        }

        if (!globalData[divisionId][date]) {
          globalData[divisionId][date] = [];
        }

        globalData[divisionId][date].push(enriched);

        if (!daily[date]) {
          daily[date] = { c: 0, p: 0 };
        }

        if (task.completed) {
          completed++;
          daily[date].c++;
        } else {
          pending++;
          daily[date].p++;
        }
      });

      const dateSeries = enumerateDatesInclusive(rangeStart, rangeEnd);

      const chart = dateSeries.map((date) => {
        const val = daily[date] || { c: 0, p: 0 };
        const [, m, d] = date.split("-");
        return {
          date,
          day: `${d}/${m}`,
          concluido: val.c,
          pendente: val.p,
        };
      });

      setChartData(chart);
      setStats({ total, completed, pending });
      setGlobalCalendarData(globalData);
      setLoading(false);
    }

    loadData();
  }, [range]);

  const rate =
    stats.total > 0
      ? Math.round((stats.completed / stats.total) * 100)
      : 0;

  const rateColorClass = kpiRateColor(rate, stats.total);

  const chartTickInterval =
    range === "7" ? 0 : range === "30" ? 4 : 29;

  return (
    <div className="flex h-[100dvh] min-h-0 bg-background overflow-hidden">
      <AppSidebar />

      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <AppHeader crumbs={["Principal", "Dashboard"]} />

        <main className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 pb-8 pt-4 sm:px-4 md:px-6 md:pt-5">
          <div className="mx-auto w-full max-w-[1400px] space-y-5">
          <PageHeader
            title="Dashboard"
            description={
              <>
                {scopeDetail} Período: <span className="font-medium text-foreground">{periodHint}</span>.
              </>
            }
            actions={
              <div role="tablist" aria-label="Período" className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
                {(["7", "30", "365"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="tab"
                    aria-selected={range === r}
                    onClick={() => setRange(r)}
                    className={`h-8 rounded px-3 text-[13px] font-medium transition-colors ${
                      range === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {r === "7" ? "7 dias" : r === "30" ? "30 dias" : "1 ano"}
                  </button>
                ))}
              </div>
            }
          />

          <MotivationalBar />

          {loading ? (
            <div className="space-y-4" role="status" aria-label="Carregando indicadores">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className={`h-[92px] ${i === 0 ? "col-span-2 lg:col-span-1" : ""}`} />
                ))}
              </div>
              <Skeleton className="h-72" />
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Skeleton className="h-64" />
                <Skeleton className="h-64" />
              </div>
            </div>
          ) : (
            <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {teamSize != null ? (
              <div className="col-span-2 rounded-lg border border-border bg-card p-4 lg:col-span-1">
                <div className="flex items-center justify-between text-[13px] text-muted-foreground">
                  Pessoas no escopo <Users className="h-4 w-4" aria-hidden />
                </div>
                <div className="mt-1.5 text-2xl font-semibold tabular-nums">{teamSize}</div>
                <div className="text-xs text-muted-foreground">{scopeTitle}</div>
              </div>
            ) : null}
            {[
              { label: "Total", value: stats.total, Icon: ListTodo, color: "" },
              { label: "Concluídas", value: stats.completed, Icon: CheckCircle2, color: kpiCompletedColor(stats.completed) },
              { label: "Pendentes", value: stats.pending, Icon: Clock, color: kpiPendingColor(stats.pending) },
              { label: "Performance", value: `${rate}%`, Icon: TrendingUp, color: rateColorClass },
            ].map(({ label, value, Icon, color }) => (
              <div key={label} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between text-[13px] text-muted-foreground">
                  {label} <Icon className={`h-4 w-4 ${color}`} aria-hidden />
                </div>
                <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
              </div>
            ))}
          </div>

          {/* GRÁFICO */}
          <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
            <h3 className="text-sm font-semibold">Performance operacional</h3>
            <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
              Eixo X: cada ponto é um dia do calendário; dias sem tarefas aparecem como 0.
            </p>

            <div className="relative h-56 sm:h-64 md:h-72 w-full min-w-0">
              {stats.total === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center">
                <p className="rounded-lg bg-card/90 px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                  Nenhuma atividade neste período. Assim que a equipe registrar tarefas, a evolução aparece aqui.
                </p>
              </div>
            )}
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -8, bottom: range === "365" ? 8 : 4 }}
                >
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />

                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    tickLine={false}
                    axisLine={false}
                    interval={chartTickInterval}
                    angle={range === "365" ? -35 : 0}
                    textAnchor={range === "365" ? "end" : "middle"}
                    height={range === "365" ? 48 : 28}
                  />
                  <YAxis
                    width={36}
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />

                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const row = payload[0].payload as {
                        date?: string;
                        concluido: number;
                        pendente: number;
                      };
                      return (
                        <div className="rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg">
                          <p className="mb-1 text-muted-foreground">{row.date ? formatDateBR(row.date) : "—"}</p>
                          <p className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                            Concluídas: <span className="font-medium tabular-nums">{row.concluido}</span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-slate-400" aria-hidden />
                            Pendentes: <span className="font-medium tabular-nums">{row.pendente}</span>
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: "12px", paddingTop: 4 }} />

                  <Line
                    type="monotone"
                    dataKey="concluido"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    name="Concluídas"
                  />

                  <Line
                    type="monotone"
                    dataKey="pendente"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    name="Pendentes"
                  />

                </LineChart>
              </ResponsiveContainer>
            </div>

          </div>

          {/* ANÁLISE */}
          <div>
            <h3 className="mb-3 text-sm font-semibold">Análise operacional</h3>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="min-w-0">
                <RankingBoard globalCalendarData={globalCalendarData} />
              </div>

              <div className="min-w-0">
                <AlertsPanel globalCalendarData={globalCalendarData} />
              </div>
            </div>
          </div>
            </>
          )}
          </div>
        </main>
      </div>

      <QuickInsightCapture contextLabel="Dashboard executivo" />
    </div>
  );
}