import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BarChart3, CalendarDays, CalendarX2, Target } from "lucide-react";
import { toast } from "sonner";
import { StreakCard } from "@/components/StreakCard";
import { AppHeader, type Crumb } from "@/components/AppHeader";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTabs } from "@/components/layout/PageTabs";
import { QuickInsightCapture } from "@/components/QuickInsightCapture";
import AppSidebar from "@/components/AppSidebar";
import { CalendarView } from "@/components/CalendarView";
import { OutlookSyncButton } from "@/components/OutlookSyncButton";
import { DashboardChart } from "@/components/DashboardChart";
import { GoalsPanel } from "@/components/goals/GoalsPanel";
import { ActionButton } from "@/components/ui/ActionButton";
import { EmptyState } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";
import { useAutoReload } from "@/hooks/useAutoReload";
import { useToday } from "@/hooks/useToday";
import { supabase } from "@/lib/supabase";
import { fetchApprovedShareTargetIds } from "@/lib/activityShares";
import { groupByDay, type CalendarData } from "@/lib/calendarDayTasks";
import { insertRows, planMonthCopy } from "@/lib/routine";
import { deleteTasks, emitTasksChanged, fetchTasks, getMyProfile, toIso } from "@/lib/tasks";
import { MANAGER_ROLES, useDirectory } from "@/lib/teamDirectory";
import { confirmAction } from "@/lib/uiStore";
import { toastUndo } from "@/lib/undoToast";

type AgendaView = "calendar" | "chart" | "goals";
// "okrs" é o endereço antigo: avisos já enviados ainda levam a ele.
const VIEW_BY_PARAM: Record<string, AgendaView> = { grafico: "chart", metas: "goals", okrs: "goals" };
const VIEW_TABS = [
  { value: "calendar" as const, label: "Calendário", icon: CalendarDays },
  { value: "chart" as const, label: "Gráfico", icon: BarChart3 },
  { value: "goals" as const, label: "Metas", icon: Target },
];

/** De quem é a agenda aberta e o que dá para fazer nela. */
type Access = {
  ownerId: string;
  name: string;
  own: boolean;
  /** Só compartilhada: dá para ver, não para alterar (o banco aplica a mesma regra). */
  readOnly: boolean;
  /** Da minha equipe: o gestor também cria. O admin não. */
  inTeam: boolean;
};

async function loadAccess(userId: string | undefined): Promise<Access | "denied"> {
  const me = await getMyProfile();
  if (!me) throw new Error("Não foi possível identificar sua conta.");
  if (!userId || userId === me.id) return { ownerId: me.id, name: me.nome, own: true, readOnly: false, inTeam: false };

  const role = String(me.role || "").toLowerCase().trim();
  const [person, team, sharedIds] = await Promise.all([
    supabase.from("users").select("nome").eq("id", userId).maybeSingle(),
    role === "admin" || MANAGER_ROLES.includes(role)
      ? supabase.from("user_managers").select("user_id").eq("manager_id", me.id).eq("user_id", userId).limit(1)
      : null,
    role === "admin" ? [] : fetchApprovedShareTargetIds(me.id),
  ]);
  if (person.error || team?.error) throw new Error("Não foi possível conferir o acesso.");
  // Pode alterar: as da equipe e, para o admin, todas. Criar: só as de quem acompanha.
  const inTeam = Boolean(team?.data?.length);
  const canEdit = role === "admin" || inTeam;
  if (!person.data || (!canEdit && !sharedIds.includes(userId))) return "denied";
  return { ownerId: userId, name: person.data.nome, own: false, readOnly: !canEdit, inTeam };
}

type Range = { from: string; to: string };
const EVERYTHING: Range = { from: "0001-01-01", to: "9999-12-31" };

/** O mês escolhido com um de folga para cada lado: mudar de mês ou de semana não espera. */
function rangeAround(month: string): Range {
  const [y, m] = month.split("-").map(Number);
  return { from: toIso(new Date(y, m - 2, 1)), to: toIso(new Date(y, m + 1, 0)) };
}

const monthOf = (y: number, m: number): Range => ({ from: toIso(new Date(y, m, 1)), to: toIso(new Date(y, m + 1, 0)) });

export default function DivisionPage() {
  const { userId } = useParams();
  const today = useToday();
  const [selectedDate, setSelectedDate] = useState(today);

  // Página aberta de um dia para o outro: quem estava em "hoje" continua em hoje.
  const lastToday = useRef(today);
  useEffect(() => {
    const before = lastToday.current;
    lastToday.current = today;
    if (before !== today) setSelectedDate((d) => (d === before ? today : d));
  }, [today]);

  // Cada pessoa abre com o estado limpo: nada da agenda anterior aparece na nova.
  return <Agenda key={userId ?? "eu"} userId={userId} today={today} selectedDate={selectedDate} setSelectedDate={setSelectedDate} />;
}

function Agenda({
  userId,
  today,
  selectedDate,
  setSelectedDate,
}: {
  userId: string | undefined;
  today: string;
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
}) {
  const dir = useDirectory();
  // A visão fica no endereço: dá para voltar, atualizar e abrir direto por um aviso.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const view = VIEW_BY_PARAM[params.get("ver") ?? ""] ?? "calendar";
  const setView = (v: AgendaView) => {
    const ver = Object.keys(VIEW_BY_PARAM).find((k) => VIEW_BY_PARAM[k] === v);
    setParams(ver ? { ver } : {}, { replace: true });
  };

  const [access, setAccess] = useState<Access | "denied" | null>(null);
  const [calendarData, setCalendarData] = useState<CalendarData>({});
  /** Período que já está em `calendarData`. */
  const [loaded, setLoaded] = useState<Range | null>(null);
  const [failed, setFailed] = useState(false);
  const [copying, setCopying] = useState(false);

  const month = selectedDate.slice(0, 7);
  // O gráfico compara meses e anos: só ele precisa do histórico todo.
  const wantsAll = view === "chart";
  const range = useMemo(() => (wantsAll ? EVERYTHING : rangeAround(month)), [wantsAll, month]);

  // Só a resposta da busca mais recente vale.
  const reqRef = useRef(0);
  const accessRef = useRef<Access | null>(null);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    const stale = () => req !== reqRef.current;
    try {
      const who = accessRef.current ?? (await loadAccess(userId));
      if (stale()) return;
      setAccess(who);
      if (who !== "denied") {
        accessRef.current = who;
        const rows = await fetchTasks({ userIds: [who.ownerId], from: range.from, to: range.to });
        if (stale()) return;
        setCalendarData(groupByDay(rows, who.readOnly));
        setLoaded(range);
      }
      setFailed(false);
    } catch (err) {
      console.error("agenda:", err);
      // O que já estava na tela continua lá.
      if (!stale()) setFailed(true);
    }
  }, [userId, range]);

  useEffect(() => {
    void load();
  }, [load]);
  useAutoReload(load);

  const covers = loaded !== null && loaded.from <= `${month}-01` && loaded.to >= `${month}-31`;
  const ready = wantsAll ? loaded?.from === EVERYTHING.from : covers;
  const loading = !failed && !ready;
  // A busca falhou e não há dados deste período: um mês vazio pareceria dia livre.
  const blank = failed && !ready;

  /** Copia a rotina do mês escolhido para o mês seguinte. */
  async function copyMonth(ownerId: string) {
    const [y, m] = month.split("-").map(Number);
    const target = new Date(y, m, 1);
    const targetLabel = target.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    setCopying(true);
    try {
      const [source, existing] = await Promise.all(
        [monthOf(y, m - 1), monthOf(y, m)].map((r) => fetchTasks({ userIds: [ownerId], ...r }))
      );
      const rows = planMonthCopy(source, existing, { year: target.getFullYear(), month: target.getMonth() }, today);
      if (rows.length === 0) {
        toast.info(source.length === 0 ? "Este mês não tem atividades para copiar." : `Nada novo para copiar para ${targetLabel}.`);
        return;
      }
      const ok = await confirmAction({
        title: `Criar ${rows.length} atividade${rows.length === 1 ? "" : "s"} em ${targetLabel}?`,
        description:
          "O que você faz toda semana vai para todas as semanas. O que aconteceu uma vez vai para a mesma semana do mês. Feriados e atividades que já existem ficam de fora.",
        confirmLabel: "Criar",
      });
      if (!ok) return;
      const created = await insertRows(rows);
      toastUndo(`${created.length} atividade${created.length === 1 ? "" : "s"} em ${targetLabel}`, () =>
        deleteTasks(created.map((r) => r.id))
      );
    } catch (err) {
      toast.error(err instanceof Error && err.message.startsWith("Não") ? err.message : "Não foi possível copiar o mês. Tente de novo.");
    } finally {
      setCopying(false);
    }
  }

  const who = access === "denied" ? null : access;
  const outdatedDb = dir.lockedIds === null;
  const canCreate = Boolean(who?.inTeam) && !outdatedDb;
  const own = who?.own ?? (!userId || userId === dir.me?.id);
  const name = who?.name ?? "";
  const viewLabel = VIEW_TABS.find((t) => t.value === view)?.label ?? "";
  const denied = access === "denied";
  const crumbs: Crumb[] = own
    ? [{ label: "Principal", to: "/inicio" }, "Minha agenda", viewLabel]
    : [
        dir.isAdmin || dir.isManager ? { label: "Equipe", to: "/equipe" } : "Pessoas",
        name || "Agenda",
        ...(denied ? [] : [viewLabel]),
      ];

  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-background">
      <AppSidebar />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <AppHeader crumbs={crumbs} />

        {/* No celular sobra espaço embaixo para a barra e o botão flutuante. */}
        <main className="canvas relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-3 pb-[calc(8.5rem+env(safe-area-inset-bottom,0px))] pt-4 sm:px-4 md:px-6 md:pb-10 md:pt-5">
          <div className="mx-auto w-full max-w-[1400px] space-y-4">
            {denied ? (
              <EmptyState
                icon={<CalendarX2 />}
                title="Você não tem acesso a esta agenda"
                description="Peça para ver e, quando a pessoa liberar, a agenda aparece no seu menu."
                action={
                  <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                    <ActionButton variant="primary" onClick={() => navigate("/compartilhamentos")}>
                      Pedir para ver
                    </ActionButton>
                    <Link to="/inicio" className="text-sm font-medium text-muted-foreground hover:text-foreground">
                      Voltar ao início
                    </Link>
                  </div>
                }
                className="py-20"
              />
            ) : (
              <>
                <PageHeader
                  title={own ? "Minha agenda" : name || "Agenda"}
                  description={
                    !who ? undefined : own ? (
                      <StreakCard userId={who.ownerId} compact />
                    ) : who.readOnly ? (
                      `Só para ver: ${name} compartilhou as atividades com você.`
                    ) : canCreate ? (
                      `Você pode criar, concluir, editar e excluir. ${name} recebe um aviso do que você criar.`
                    ) : outdatedDb ? (
                      "Você pode concluir, editar e excluir. Só a própria pessoa cria atividades."
                    ) : (
                      `Você pode concluir, editar e excluir. Para criar, acompanhe ${name} em Equipe.`
                    )
                  }
                />

                <PageTabs<AgendaView> tabs={VIEW_TABS} value={view} onChange={setView} className="hidden md:flex" />

                {failed && (view !== "goals" || !who) ? <LoadError message="Não foi possível carregar a agenda." onRetry={load} /> : null}

                <section className="w-full">
                  {view === "calendar" && !blank ? (
                    <CalendarView
                      calendarData={calendarData}
                      setCalendarData={setCalendarData}
                      selectedDate={selectedDate}
                      setSelectedDate={setSelectedDate}
                      today={today}
                      loading={loading}
                      own={own}
                      person={who && canCreate ? { id: who.ownerId, nome: who.name } : undefined}
                      copying={copying}
                      onCopyMonth={() => who && void copyMonth(who.ownerId)}
                      actionSlot={own ? <OutlookSyncButton onSynced={emitTasksChanged} /> : null}
                    />
                  ) : null}

                  {view === "chart" && !blank ? <DashboardChart calendarData={calendarData} loading={loading} /> : null}

                  {view === "goals" && who ? (
                    <GoalsPanel ownerId={who.ownerId} ownerName={who.name} own={who.own} readOnly={who.readOnly} today={today} />
                  ) : null}
                </section>
              </>
            )}
          </div>
        </main>

        {/* Barra inferior: celular */}
        {denied ? null : (
          <nav
            className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-safe backdrop-blur-md supports-[backdrop-filter]:bg-background/90 md:hidden"
            aria-label="Visualização"
          >
            <div className="mx-auto grid max-w-lg grid-cols-3">
              {VIEW_TABS.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setView(value)}
                  aria-current={view === value ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    view === value ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </div>

      <QuickInsightCapture contextLabel={name} />
    </div>
  );
}
