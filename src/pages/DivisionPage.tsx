import { useParams } from "react-router-dom";
import { StreakCard } from "@/components/StreakCard";
import { AppHeader, type Crumb } from "@/components/AppHeader";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageTabs } from "@/components/layout/PageTabs";
import { QuickInsightCapture } from "@/components/QuickInsightCapture";
import AppSidebar from "@/components/AppSidebar";
import { CalendarView } from "@/components/CalendarView";
import { OutlookSyncButton } from "@/components/OutlookSyncButton";
import { DashboardChart } from "@/components/DashboardChart";
import { OKRPanel } from "@/components/OKRPanel";
import { supabase } from "@/lib/supabase";
import { fetchApprovedShareTargetIds } from "@/lib/activityShares";
import { useEffect, useRef, useState } from "react";
import { BarChart3, CalendarDays, Target } from "lucide-react";
import type { AtividadeRow, UserRow } from "@/types/db";
import type { CalendarTask } from "@/lib/calendarDayTasks";
import { onTasksChanged } from "@/lib/tasks";
import { confirmAction } from "@/lib/uiStore";
import { useDirectory } from "@/lib/teamDirectory";
import { toast } from "sonner";

// 🔥 FORMATAR DATA
function formatDateLocal(date: Date) {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// 🔥 PARSE DATA
function parseLocalDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// 🔥 OCORRÊNCIA DO DIA
function getWeekdayOccurrence(date: Date) {
  const weekday = date.getDay();
  let count = 0;

  for (let d = 1; d <= date.getDate(); d++) {
    const current = new Date(date.getFullYear(), date.getMonth(), d);
    if (current.getDay() === weekday) count++;
  }

  return count;
}

// 🔥 MESMA OCORRÊNCIA NO PRÓXIMO MÊS
function getNthWeekday(
  year: number,
  month: number,
  weekday: number,
  occurrence: number
) {
  let count = 0;

  for (let d = 1; d <= 31; d++) {
    const date = new Date(year, month, d);
    if (date.getMonth() !== month) break;

    if (date.getDay() === weekday) {
      count++;
      if (count === occurrence) return date;
    }
  }

  return null;
}

// 🔥 USUÁRIO LOGADO
async function getLoggedUser() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data } = await supabase
    .from("users")
    .select("*")
    .eq("email", user.email)
    .single();

  return data;
}

export default function DivisionPage() {
  const { userId } = useParams();

  const [calendarData, setCalendarData] = useState<Record<string, CalendarTask[]>>({});
  const [selectedDate, setSelectedDate] = useState<string>(
    formatDateLocal(new Date())
  );
  const [view, setView] = useState<"calendar" | "chart" | "okr">("calendar");
  const [userName, setUserName] = useState("");
  const [loadingReplicate, setLoadingReplicate] = useState(false);
  const [me, setMe] = useState<UserRow | null>(null);
  /** Agenda de quem só compartilhou as atividades: dá para ver, não para alterar. */
  const [readOnlyAgenda, setReadOnlyAgenda] = useState(false);
  const notifiedTasksRef = useRef<Set<string>>(new Set());

  // 🔥 CARREGAR ATIVIDADES COM PERMISSÃO
  async function loadTasks() {
    const meData = await getLoggedUser();
    if (!meData) return;

    setMe(meData);

    const role = String(meData.role || "").toLowerCase().trim();

    let allowedUserIds: string[] = [];

    // 🔥 ADMIN
    if (role === "admin") {
      const { data } = await supabase.from("users").select("id");
      allowedUserIds = data?.map((u) => u.id) || [];
    }

    // 🔥 GESTOR
    else if (
      role === "diretor" ||
      role === "coordenador" ||
      role === "supervisor" ||
      role === "gerente"
    ) {
      const { data } = await supabase
        .from("user_managers")
        .select("user_id")
        .eq("manager_id", meData.id);

      allowedUserIds = [meData.id, ...(data?.map((d) => d.user_id) || [])];
    }

    // 🔥 NORMAL
    else {
      allowedUserIds = [meData.id];
    }

    // Pode alterar: as próprias, as da equipe (gestor) e, para o admin, todas.
    // Compartilhamento é só para ver (o banco aplica a mesma regra).
    const editableIds = new Set(allowedUserIds);

    // Quem aprovou compartilhamento de atividades com você
    if (role !== "admin") {
      const sharedIds = await fetchApprovedShareTargetIds(meData.id);
      allowedUserIds = [...new Set([...allowedUserIds, ...sharedIds])];
    }

    let finalUserIds = allowedUserIds;

    if (userId && allowedUserIds.includes(userId)) {
      finalUserIds = [userId];
      setReadOnlyAgenda(!editableIds.has(userId));

      const { data: userData } = await supabase
        .from("users")
        .select("nome")
        .eq("id", userId)
        .single();

      setUserName(userData?.nome || "");
    } else {
      setReadOnlyAgenda(false);
      setUserName(meData.nome);
    }

    // O Supabase devolve no máximo 1000 linhas por consulta. Contas com mais
    // atividades perdiam as mais novas no calendário, então buscamos em páginas.
    const PAGE_SIZE = 1000;
    const tasks: AtividadeRow[] = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data: page, error } = await supabase
        .from("atividades")
        .select("*")
        .in("user_id", finalUserIds)
        .order("id", { ascending: true })
        .range(from, from + PAGE_SIZE - 1);

      if (error) {
        console.error("loadTasks:", error);
        break;
      }

      tasks.push(...(page || []));
      if (!page || page.length < PAGE_SIZE) break;
    }

    const grouped: Record<string, CalendarTask[]> = {};

    tasks?.forEach((task) => {
      if (!grouped[task.data]) grouped[task.data] = [];

      grouped[task.data].push({
        id: task.id,
        title: task.titulo,
        time: task.hora ? task.hora.slice(0, 5) : null,
        completed: task.completed,
        priority: (task.prioridade || "media") as CalendarTask["priority"],
        readOnly: !editableIds.has(String(task.user_id)),
      });
    });

    setCalendarData(grouped);
  }

  useEffect(() => {
    loadTasks();
    // Recarrega quando uma atividade muda em outra parte do sistema
    // (janela "Nova atividade", lista de tarefas, outra aba do calendário).
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void loadTasks(), 250);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, [userId]);

  useEffect(() => {
    if (!("Notification" in window)) return;

    if (Notification.permission === "default") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    const checkUpcomingTasks = () => {
      const now = new Date();
      const today = formatDateLocal(now);
      const tasksToday = calendarData[today] || [];

      tasksToday.forEach((task) => {
        if (!task?.id || !task?.time || task.completed) return;

        const [h, m] = String(task.time).split(":").map(Number);
        if (Number.isNaN(h) || Number.isNaN(m)) return;

        const scheduledAt = new Date(now);
        scheduledAt.setHours(h, m, 0, 0);

        const diffMs = scheduledAt.getTime() - now.getTime();
        const taskKey = `${today}-${task.id}-${task.time}`;

        // Notifica apenas no intervalo de 10 minutos antes da atividade.
        if (diffMs > 0 && diffMs <= 10 * 60 * 1000 && !notifiedTasksRef.current.has(taskKey)) {
          notifiedTasksRef.current.add(taskKey);

          if ("Notification" in window && Notification.permission === "granted") {
            new Notification("Atividade agendada", {
              body: `${task.title} as ${task.time}`,
            });
          }
        }
      });
    };

    checkUpcomingTasks();
    const interval = setInterval(checkUpcomingTasks, 60 * 1000);

    return () => clearInterval(interval);
  }, [calendarData]);

  // 🔥 REPLICAR: mês visível no calendário → mesmo dia da semana no mês SEGUINTE (SOMENTE USUÁRIO LOGADO)
  async function replicateMonth(sourceYear: number, sourceMonthIndex: number) {
    const targetStart = new Date(sourceYear, sourceMonthIndex + 1, 1);
    const targetYear = targetStart.getFullYear();
    const targetMonth = targetStart.getMonth();

    const monthFmt = new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      year: "numeric",
    });
    const sourceLabel = monthFmt.format(new Date(sourceYear, sourceMonthIndex, 1));
    const targetLabel = monthFmt.format(new Date(targetYear, targetMonth, 1));

    const ok = await confirmAction({
      title: "Replicar o mês?",
      description: `As atividades de ${sourceLabel} serão copiadas para os mesmos dias da semana em ${targetLabel}. Atividades iguais que já existem não são duplicadas.`,
      confirmLabel: "Replicar",
    });
    if (!ok) return;

    setLoadingReplicate(true);

    if (!me) {
      setLoadingReplicate(false);
      return;
    }

    const sourceLastDay = new Date(sourceYear, sourceMonthIndex + 1, 0).getDate();
    const rangeStart = formatDateLocal(new Date(sourceYear, sourceMonthIndex, 1));
    const rangeEnd = formatDateLocal(
      new Date(sourceYear, sourceMonthIndex, sourceLastDay)
    );

    const targetLastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const targetRangeStart = formatDateLocal(new Date(targetYear, targetMonth, 1));
    const targetRangeEnd = formatDateLocal(
      new Date(targetYear, targetMonth, targetLastDay)
    );

    const { data: sourceTasks, error: sourceError } = await supabase
      .from("atividades")
      .select("*")
      .eq("user_id", me.id)
      .gte("data", rangeStart)
      .lte("data", rangeEnd);

    if (sourceError) {
      console.error("Erro ao buscar atividades para replicar:", sourceError);
      setLoadingReplicate(false);
      return;
    }

    const { data: existingTasks, error: existingError } = await supabase
      .from("atividades")
      .select("data, hora, titulo")
      .eq("user_id", me.id)
      .gte("data", targetRangeStart)
      .lte("data", targetRangeEnd);

    if (existingError) {
      console.error("Erro ao buscar atividades existentes:", existingError);
      setLoadingReplicate(false);
      return;
    }

    const keyOf = (dataIso: string, hora?: string | null, titulo?: string | null) =>
      `${dataIso}|${hora ?? ""}|${titulo ?? ""}`;

    const existingKeys = new Set(
      (existingTasks || []).map((t: Pick<AtividadeRow, "data" | "hora" | "titulo">) =>
        keyOf(t.data, t.hora, t.titulo)
      )
    );

    const inserts: Omit<AtividadeRow, "id">[] = [];
    const insertedKeys = new Set<string>();

    for (const task of sourceTasks || []) {
      const original = parseLocalDate(task.data);
      const weekday = original.getDay();

      for (let d = 1; d <= targetLastDay; d++) {
        const date = new Date(targetYear, targetMonth, d);
        if (date.getDay() !== weekday) continue;

        const targetIso = formatDateLocal(date);
        const k = keyOf(targetIso, task.hora, task.titulo);

        if (existingKeys.has(k) || insertedKeys.has(k)) continue;

        inserts.push({
          user_id: me.id,
          data: targetIso,
          hora: task.hora,
          titulo: task.titulo,
          prioridade: task.prioridade,
          completed: false,
        });

        insertedKeys.add(k);
      }
    }

    if (inserts.length > 0) {
      const { error: insertError } = await supabase
        .from("atividades")
        .insert(inserts);

      if (insertError) {
        console.error("Erro ao inserir atividades replicadas:", insertError);
        toast.error("Não foi possível replicar as atividades.");
      } else {
        toast.success(`${inserts.length} atividade${inserts.length === 1 ? "" : "s"} copiada${inserts.length === 1 ? "" : "s"} para ${targetLabel}`);
      }
    } else {
      toast.info(`Nenhuma atividade nova para copiar para ${targetLabel}.`);
    }

    setLoadingReplicate(false);
    loadTasks();
  }

  const isOwnAgenda = !userId || userId === me?.id;
  const dir = useDirectory();
  const pageTitle = isOwnAgenda ? "Minha agenda" : userName || "Agenda";
  const viewLabel = view === "calendar" ? "Calendário" : view === "chart" ? "Gráfico" : "OKRs";
  const crumbs: Crumb[] = isOwnAgenda
    ? [{ label: "Principal", to: "/inicio" }, "Minha agenda", viewLabel]
    : [dir.isAdmin || dir.isManager ? { label: "Equipe", to: "/equipe" } : "Pessoas", userName || "…", viewLabel];

  const VIEW_TABS = [
    { value: "calendar" as const, label: "Calendário", icon: CalendarDays },
    { value: "chart" as const, label: "Gráfico", icon: BarChart3 },
    { value: "okr" as const, label: "OKRs", icon: Target },
  ];

  return (
    <div className="flex h-[100dvh] min-h-0 bg-background overflow-hidden">
      <AppSidebar />

      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <AppHeader crumbs={crumbs} />

        <main className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] pt-4 sm:px-4 md:px-6 md:pb-8 md:pt-5">
          <div className="mx-auto w-full max-w-[1400px] space-y-4">
            <PageHeader
              title={pageTitle}
              description={
                isOwnAgenda && me?.id ? (
                  <StreakCard userId={me.id} compact />
                ) : readOnlyAgenda ? (
                  `Só para ver: ${userName || "esta pessoa"} compartilhou as atividades com você.`
                ) : (
                  "Visualizando a agenda de um colaborador."
                )
              }
            />

            <PageTabs<typeof view> tabs={VIEW_TABS} value={view} onChange={setView} className="hidden md:flex" />

            <section className="w-full">
              {view === "calendar" && (
                <CalendarView
                  calendarData={calendarData}
                  setCalendarData={setCalendarData}
                  selectedDate={selectedDate}
                  setSelectedDate={setSelectedDate}
                  loadingReplicate={loadingReplicate}
                  onReplicateMonth={replicateMonth}
                  canReplicate={isOwnAgenda}
                  actionSlot={isOwnAgenda ? <OutlookSyncButton onSynced={loadTasks} /> : null}
                />
              )}

              {view === "chart" && <DashboardChart calendarData={calendarData} />}

              {view === "okr" && <OKRPanel viewedUserId={userId} viewedUserName={userName} />}
            </section>
          </div>
        </main>

        {/* Barra inferior — celular */}
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-safe backdrop-blur-md supports-[backdrop-filter]:bg-background/90 md:hidden"
          aria-label="Visualização"
        >
          <div className="mx-auto grid max-w-lg grid-cols-3">
            {VIEW_TABS.map(({ value, label, icon: Icon }) => {
              const active = view === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setView(value)}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  {label}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      <QuickInsightCapture
        contextLabel={userName}
        reserveMobileNav
      />
    </div>
  );
}