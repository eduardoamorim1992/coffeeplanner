import { RankingBoard } from "@/components/RankingBoard";
import { kpiCompletedColor, kpiPendingColor, kpiRateColor } from "@/lib/utils";
import { AlertsPanel } from "@/components/AlertsPanel";
import { ChartTable } from "@/components/ChartTable";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { MotivationalBar } from "@/components/MotivationalBar";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { LoadError } from "@/components/ui/LoadError";
import { chartMotion } from "@/lib/chartMotion";
import { supabase } from "@/lib/supabase";
import { fetchApprovedShareTargetIds } from "@/lib/activityShares";
import { addDaysIso, fetchAllPages, formatDateBR, getMyProfile } from "@/lib/tasks";
import { MANAGER_ROLES } from "@/lib/teamDirectory";
import { useAutoReload } from "@/hooks/useAutoReload";
import { useToday } from "@/hooks/useToday";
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

const DAYS = { "7": 7, "30": 30, "365": 365 } as const;
type Range = keyof typeof DAYS;

/** Cada dia entre as duas datas, inclusive. */
function everyDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDaysIso(d, 1)) out.push(d);
  return out;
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
  const [range, setRange] = useState<Range>("7");
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  /** De qual período são os números na tela. */
  const [loadedKey, setLoadedKey] = useState("");
  const [scopeTitle, setScopeTitle] = useState("");
  const [scopeDetail, setScopeDetail] = useState("");
  const [teamSize, setTeamSize] = useState<number | null>(null);

  const today = useToday();
  const rangeStart = addDaysIso(today, -(DAYS[range] - 1));
  const rangeEnd = today;

  // Só a resposta da busca mais recente vale.
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    const stale = () => req !== reqRef.current;
    try {
      const meData = await getMyProfile();
      if (!meData) throw new Error("Conta não identificada.");

      const role = String(meData.role || "").toLowerCase().trim();

      let allowedUserIds: string[] | null = null;
      let title = "Toda a empresa";
      let detail = "Indicadores de toda a empresa.";

      if (role !== "admin") {
        const isLead = MANAGER_ROLES.includes(role);
        const [team, sharedIds] = await Promise.all([
          isLead ? supabase.from("user_managers").select("user_id").eq("manager_id", meData.id) : null,
          fetchApprovedShareTargetIds(meData.id),
        ]);
        if (team?.error) throw team.error;
        const members = (team?.data ?? []).map((r) => r.user_id as string);
        allowedUserIds = [...new Set([meData.id, ...members, ...sharedIds])];
        title = isLead ? "Você e sua equipe" : "Suas atividades";
        detail = !isLead
          ? "Indicadores das suas atividades."
          : members.length === 0
            ? "Ainda não há ninguém na sua equipe: os números são só seus. Cadastre alguém em Equipe ou peça ao administrador para vincular."
            : `Indicadores seus e de ${members.length} pessoa${members.length === 1 ? "" : "s"} da sua equipe.`;
        if (sharedIds.length > 0) detail += " Inclui quem compartilhou a agenda com você.";
      }

      // Em páginas: numa consulta só o banco para em 1000 atividades.
      const idsVisiveis = allowedUserIds;
      const data = await fetchAllPages<AtividadeRow>((from, to) => {
        let query = supabase
          .from("atividades")
          .select("*")
          .gte("data", rangeStart)
          .lte("data", rangeEnd);
        if (idsVisiveis !== null) query = query.in("user_id", idsVisiveis);
        return query.order("data", { ascending: true }).order("id", { ascending: true }).range(from, to);
      });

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

      const chart = everyDay(rangeStart, rangeEnd).map((date) => {
        const val = daily[date] || { c: 0, p: 0 };
        const [, m, d] = date.split("-");
        return {
          date,
          day: `${d}/${m}`,
          concluido: val.c,
          pendente: val.p,
        };
      });

      if (stale()) return;
      setScopeTitle(title);
      setScopeDetail(detail);
      setTeamSize(allowedUserIds?.length ?? null);
      setChartData(chart);
      setStats({ total, completed, pending });
      setGlobalCalendarData(globalData);
      setLoadedKey(`${rangeStart}|${rangeEnd}`);
      setFailed(false);
    } catch (error) {
      console.error("dashboard:", error);
      // Sem os números certos, melhor dizer isso do que mostrar zero.
      if (!stale()) setFailed(true);
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [rangeStart, rangeEnd]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);
  useAutoReload(load);

  const rate =
    stats.total > 0
      ? Math.round((stats.completed / stats.total) * 100)
      : 0;

  const rateColorClass = kpiRateColor(rate, stats.total);

  const chartTickInterval =
    range === "7" ? 0 : range === "30" ? 4 : 29;

  const tiles = [
    { label: "Total", value: stats.total, Icon: ListTodo, color: "" },
    { label: "Concluídas", value: stats.completed, Icon: CheckCircle2, color: kpiCompletedColor(stats.completed) },
    { label: "Pendentes", value: stats.pending, Icon: Clock, color: kpiPendingColor(stats.pending) },
    { label: "Conclusão", value: `${rate}%`, Icon: TrendingUp, color: rateColorClass },
  ];

  return (
    <AppShell crumbs={[{ label: "Principal", to: "/inicio" }, "Dashboard"]}>
          <PageHeader
            title="Dashboard"
            description={
              <>
                {scopeDetail} Período:{" "}
                <span className="font-medium text-foreground">
                  {formatDateBR(rangeStart)} a {formatDateBR(rangeEnd)}
                </span>
                .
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
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-[92px]" />
                ))}
              </div>
              <Skeleton className="h-72" />
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Skeleton className="h-64" />
                <Skeleton className="h-64" />
              </div>
            </div>
          ) : failed && loadedKey !== `${rangeStart}|${rangeEnd}` ? (
            <LoadError message="Não foi possível carregar os indicadores." onRetry={load} />
          ) : (
            <>
          {failed ? <LoadError message="Não foi possível atualizar os indicadores." onRetry={load} /> : null}
          <div className={`grid grid-cols-2 gap-3 ${teamSize != null ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
            {teamSize != null ? (
              <div className="col-span-2 rounded-lg border border-border bg-card p-4 lg:col-span-1">
                <div className="flex items-center justify-between text-[13px] text-muted-foreground">
                  Pessoas <Users className="h-4 w-4" aria-hidden />
                </div>
                <div className="mt-1.5 text-2xl font-semibold tabular-nums">{teamSize}</div>
                <div className="text-xs text-muted-foreground">{scopeTitle}</div>
              </div>
            ) : null}
            {tiles.map(({ label, value, Icon, color }) => (
              <div key={label} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between text-[13px] text-muted-foreground">
                  {label} <Icon className={`h-4 w-4 ${color}`} aria-hidden />
                </div>
                <div className={`mt-1.5 text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
              </div>
            ))}
          </div>

          {/* GRÁFICO */}
          <Card title="Atividades por dia">
            <ChartTable
              caption="Atividades por dia no período"
              rows={chartData.map((d) => ({ label: formatDateBR(d.date), done: d.concluido, pending: d.pendente }))}
            />
            <div className="relative h-56 w-full min-w-0 sm:h-64 md:h-72" aria-hidden={stats.total > 0}>
              {stats.total === 0 && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center">
                <p className="rounded-lg bg-card/90 px-3 py-2 text-xs text-muted-foreground sm:text-sm">
                  Nenhuma atividade neste período. A evolução aparece aqui assim que houver.
                </p>
              </div>
            )}
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={chartData}
                  margin={{ top: 8, right: 24, left: -8, bottom: range === "365" ? 8 : 4 }}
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
                            <span className="h-2 w-2 rounded-full bg-slate-500" aria-hidden />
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
                    {...chartMotion()}
                  />

                  <Line
                    type="monotone"
                    dataKey="pendente"
                    stroke="#64748b"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    name="Pendentes"
                    {...chartMotion()}
                  />

                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2 [&>*]:min-w-0">
            <RankingBoard globalCalendarData={globalCalendarData} />
            <AlertsPanel globalCalendarData={globalCalendarData} />
          </div>
            </>
          )}
    </AppShell>
  );
}