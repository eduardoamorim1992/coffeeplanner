import { useParams } from "react-router-dom";
import { MotivationalBar } from "@/components/MotivationalBar";
import { StreakCard } from "@/components/StreakCard";
import { AppHeader } from "@/components/AppHeader";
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

    // Quem aprovou compartilhamento de atividades com você
    if (role !== "admin") {
      const sharedIds = await fetchApprovedShareTargetIds(meData.id);
      allowedUserIds = [...new Set([...allowedUserIds, ...sharedIds])];
    }

    let finalUserIds = allowedUserIds;

    if (userId && allowedUserIds.includes(userId)) {
      finalUserIds = [userId];

      const { data: userData } = await supabase
        .from("users")
        .select("nome")
        .eq("id", userId)
        .single();

      setUserName(userData?.nome || "");
    } else {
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
      });
    });

    setCalendarData(grouped);
  }

  useEffect(() => {
    loadTasks();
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

    const ok = window.confirm(
      `Replicar as atividades de ${sourceLabel} para os mesmos dias da semana em ${targetLabel}?`
    );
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
      }
    }

    setLoadingReplicate(false);
    loadTasks();
  }

  const tabActive = (active: boolean) =>
    active
      ? "border-transparent text-primary-foreground bg-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.5),inset_0_-12px_18px_rgba(0,0,0,0.3),0_0_22px_1px_hsl(var(--primary)_/_0.6),0_6px_18px_-6px_rgba(0,0,0,0.5)]"
      : "border-border bg-card/90 text-foreground backdrop-blur-sm hover:border-primary/20 hover:bg-muted/80 dark:border-zinc-700/80 dark:bg-zinc-900/70 dark:text-zinc-200 dark:hover:border-zinc-500/80 dark:hover:bg-zinc-800/80";

  const tabDesktop = (active: boolean) =>
    `px-5 py-2.5 rounded-2xl border text-sm font-semibold tracking-[0.01em] transition-all duration-200 active:scale-[0.98] ${tabActive(active)}`;

  const tabMobile = (active: boolean) =>
    `flex-1 min-h-[46px] rounded-xl border text-[11px] font-semibold leading-tight tracking-tight transition-all duration-200 active:scale-[0.98] sm:min-h-[50px] sm:rounded-2xl sm:text-sm sm:tracking-[0.01em] ${tabActive(active)}`;

  return (
    <div className="flex h-[100dvh] min-h-0 bg-background overflow-hidden">
      <AppSidebar />

      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <AppHeader divisionName={userName} />

        <main className="flex-1 min-h-0 space-y-2 overflow-y-auto overscroll-y-contain px-2 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] pt-2 sm:space-y-3 sm:px-3 sm:pb-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:pt-3 md:space-y-4 md:p-6 md:pb-6">
          <MotivationalBar />

          {(!userId || userId === me?.id) && me?.id ? (
            <StreakCard userId={me.id} />
          ) : null}

          {/* Abas no desktop / tablet */}
          <div className="hidden md:flex w-fit flex-wrap gap-2 rounded-2xl border border-border bg-card/70 p-1.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_12px_30px_-16px_rgba(0,0,0,0.35)] dark:border-zinc-800/80 dark:bg-zinc-950/60 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_34px_-18px_rgba(0,0,0,0.8)]">
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={`${tabDesktop(view === "calendar")} inline-flex items-center gap-2`}
            >
              <CalendarDays className="h-4 w-4 shrink-0 opacity-95" aria-hidden />
              Calendário
            </button>
            <button
              type="button"
              onClick={() => setView("chart")}
              className={`${tabDesktop(view === "chart")} inline-flex items-center gap-2`}
            >
              <BarChart3 className="h-4 w-4 shrink-0 opacity-95" aria-hidden />
              Ver Gráfico
            </button>
            <button
              type="button"
              onClick={() => setView("okr")}
              className={`${tabDesktop(view === "okr")} inline-flex items-center gap-2`}
            >
              <Target className="h-4 w-4 shrink-0 opacity-95" aria-hidden />
              OKR
            </button>
          </div>

          <section className="w-full transition-opacity duration-200">
            {view === "calendar" && (
              <CalendarView
                calendarData={calendarData}
                setCalendarData={setCalendarData}
                selectedDate={selectedDate}
                setSelectedDate={setSelectedDate}
                loadingReplicate={loadingReplicate}
                onReplicateMonth={replicateMonth}
                canReplicate={!userId || userId === me?.id}
                actionSlot={
                  !userId || userId === me?.id ? (
                    <OutlookSyncButton onSynced={loadTasks} />
                  ) : null
                }
              />
            )}

            {view === "chart" && (
              <DashboardChart calendarData={calendarData} />
            )}

            {view === "okr" && (
              <OKRPanel
                viewedUserId={userId}
                viewedUserName={userName}
              />
            )}
          </section>
        </main>

        {/* Barra inferior — mobile (estilo app nativo) */}
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-safe pt-1 shadow-[0_-2px_16px_rgba(0,0,0,0.08)] backdrop-blur-md supports-[backdrop-filter]:bg-background/88 dark:shadow-[0_-2px_20px_rgba(0,0,0,0.35)] md:hidden"
          aria-label="Navegação principal"
        >
          <div className="mx-auto flex max-w-lg gap-1 px-1.5 sm:gap-1.5 sm:px-2">
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={`${tabMobile(view === "calendar")} flex flex-col items-center justify-center gap-px py-1.5 sm:gap-0.5 sm:py-2`}
            >
              <CalendarDays className="h-[1.1rem] w-[1.1rem] shrink-0 sm:h-5 sm:w-5" aria-hidden />
              <span>Calendário</span>
            </button>
            <button
              type="button"
              onClick={() => setView("chart")}
              className={`${tabMobile(view === "chart")} flex flex-col items-center justify-center gap-px py-1.5 sm:gap-0.5 sm:py-2`}
            >
              <BarChart3 className="h-[1.1rem] w-[1.1rem] shrink-0 sm:h-5 sm:w-5" aria-hidden />
              <span>Gráfico</span>
            </button>
            <button
              type="button"
              onClick={() => setView("okr")}
              className={`${tabMobile(view === "okr")} flex flex-col items-center justify-center gap-px py-1.5 sm:gap-0.5 sm:py-2`}
            >
              <Target className="h-[1.1rem] w-[1.1rem] shrink-0 sm:h-5 sm:w-5" aria-hidden />
              <span>OKR</span>
            </button>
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