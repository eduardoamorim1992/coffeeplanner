import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlarmClock,
  ArrowRight,
  CalendarArrowDown,
  CalendarArrowUp,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Copy,
  ListChecks,
  Pencil,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, EmptyState, StatTile } from "@/components/ui/Card";
import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { CreatedBy } from "@/components/tasks/CreatedBy";
import { PriorityDot, TaskCheck } from "@/components/tasks/TaskBits";
import { MyGoalsCard } from "@/components/goals/MyGoalsCard";
import { FirstStepsCard } from "@/components/team/FirstStepsCard";
import { InviteTeamCard } from "@/components/team/InviteTeamCard";
import { RoutineStarter } from "@/components/tasks/RoutineStarter";
import { StreakCard } from "@/components/StreakCard";
import { WeekBarsChart } from "@/components/WeekBarsChart";
import { LinksCard } from "@/components/LinksCard";
import { EnableNotificationsCard } from "@/components/notifications/EnableNotificationsCard";
import { VillageCard } from "@/components/village/VillageCard";
import { LoadError } from "@/components/ui/LoadError";
import {
  addDaysIso,
  weekDayBars,
  cleanTitle,
  compareByDateTime,
  compareTasks,
  deleteTasks,
  fetchTasks,
  getMyProfile,
  moveTasks,
  normalizeTime,
  parseIso,
  relativeDayLabel,
  restoreDates,
  setTasksCompleted,
  startOfWeekIso,
} from "@/lib/tasks";
import { copyToDay, lastActiveDay } from "@/lib/routine";
import { toastUndo } from "@/lib/undoToast";
import { useOrgContext } from "@/lib/organization";
import { MANAGER_ROLES } from "@/lib/teamDirectory";
import { hasVillage, useVillage } from "@/lib/village/store";
import { useAutoReload } from "@/hooks/useAutoReload";
import { useListMotion } from "@/hooks/useListMotion";
import { useSettle } from "@/hooks/useSettle";
import { useToday } from "@/hooks/useToday";
import { useWideScreen } from "@/hooks/useWideScreen";
import { openEditTask, openNewTask } from "@/lib/uiStore";
import type { AtividadeRow, UserRow } from "@/types/db";
import { capitalizeFirst } from "@/lib/utils";

function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

function firstName(nome: string | undefined): string {
  return (nome || "").trim().split(/\s+/)[0] || "";
}

/** Quantas atrasadas aparecem aqui; as outras ficam em Tarefas. */
const MAX_LATE = 8;

/** "ontem" ou "sexta-feira, 18/12". */
function dayPhrase(iso: string, today: string): string {
  if (iso === addDaysIso(today, -1)) return "ontem";
  return parseIso(iso).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit" });
}

export default function Inicio() {
  const inTrial = useOrgContext().context?.organization?.plano === "teste";
  const [me, setMe] = useState<UserRow | null>(null);
  const [rows, setRows] = useState<AtividadeRow[]>([]);
  const [overdue, setOverdue] = useState<AtividadeRow[]>([]);
  // Hoje vazio: as atividades do último dia com alguma, para copiar.
  const [previous, setPrevious] = useState<AtividadeRow[]>([]);
  const [copying, setCopying] = useState(false);
  const [loading, setLoading] = useState(true);
  /** Já carregou uma vez? Sem isso, falha de conexão viraria "nada marcado para hoje". */
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const today = useToday();
  const weekStart = startOfWeekIso(today);
  const horizon = addDaysIso(today, 7);

  // Só a resposta da busca mais recente vale.
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    try {
      const profile = await getMyProfile();
      if (req !== reqRef.current) return;
      if (!profile) {
        setError("Não foi possível identificar sua conta.");
        return;
      }
      setMe(profile);
      const from = weekStart < today ? weekStart : today;
      const [windowRows, lateRows] = await Promise.all([
        fetchTasks({ userIds: [profile.id], from, to: horizon }),
        fetchTasks({
          userIds: [profile.id],
          from: addDaysIso(today, -90),
          to: addDaysIso(today, -1),
          onlyPending: true,
        }),
      ]);
      const lastDay = windowRows.some((r) => r.data === today) ? [] : await lastActiveDay(profile.id, today);
      if (req !== reqRef.current) return;
      setRows(windowRows);
      setPrevious(lastDay);
      setOverdue(lateRows);
      setLoaded(true);
      setError("");
    } catch {
      if (req === reqRef.current) setError("Não foi possível carregar suas atividades.");
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [today, weekStart, horizon]);

  useEffect(() => {
    void load();
  }, [load]);
  useAutoReload(load);

  const todayOrder = useSettle<AtividadeRow>();
  const todayRows = todayOrder.arrange(rows, (list) => list.filter((r) => r.data === today).sort(compareTasks));
  const todayRef = useListMotion<HTMLUListElement>(todayRows.map((r) => r.id), todayOrder.moved);
  const lateOrder = useSettle<AtividadeRow>();
  const lateRows = lateOrder.arrange(overdue, (list) => [...list].sort(compareByDateTime)).slice(0, MAX_LATE);
  const lateRef = useListMotion<HTMLUListElement>(lateRows.map((r) => r.id), lateOrder.moved);
  const upcoming = useMemo(
    () => rows.filter((r) => r.data > today && r.data <= horizon && !r.completed).sort(compareByDateTime),
    [rows, today, horizon]
  );
  const weekRows = useMemo(
    () => rows.filter((r) => r.data >= weekStart && r.data <= addDaysIso(weekStart, 6)),
    [rows, weekStart]
  );

  const todayDone = todayRows.filter((r) => r.completed).length;
  const weekDone = weekRows.filter((r) => r.completed).length;
  const weekRate = weekRows.length ? Math.round((weekDone / weekRows.length) * 100) : 0;

  // Próximos dias agrupados por data.
  const upcomingByDay = useMemo(() => {
    const map = new Map<string, AtividadeRow[]>();
    for (const r of upcoming) {
      if (!map.has(r.data)) map.set(r.data, []);
      map.get(r.data)!.push(r);
    }
    return [...map.entries()];
  }, [upcoming]);

  // Barras da semana (seg → dom): cada dia cheio quando tudo dele foi concluído.
  const weekBars = useMemo(
    () =>
      weekDayBars(weekRows, weekStart).map((b) => ({
        ...b,
        label: parseIso(b.iso).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
      })),
    [weekRows, weekStart]
  );

  /** Se não salvar, `undo` devolve a tela ao que era: sem internet, recarregar não resolve. */
  async function withBusy(ids: string[], fn: () => Promise<void>, undo: () => void) {
    setBusy((prev) => new Set([...prev, ...ids]));
    try {
      await fn();
    } catch (err) {
      undo();
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir a ação.");
      void load();
    } finally {
      setBusy((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }
  }

  /** Volta as linhas ao que eram antes da mudança que não salvou. */
  function putBack(list: AtividadeRow[], late: AtividadeRow[]) {
    const old = new Map(list.map((r) => [r.id, r]));
    setRows((prev) => prev.map((r) => old.get(r.id) ?? r));
    setOverdue((prev) => [...prev.filter((r) => !old.has(r.id)), ...late]);
  }

  function toggle(row: AtividadeRow) {
    const next = !row.completed;
    const late = row.data < today;
    (late ? lateOrder : todayOrder).hold(row);
    // Atualiza na hora; o recarregamento confirma depois.
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, completed: next } : r)));
    if (late) {
      // Concluída, sai das atrasadas; reaberta antes de sumir da vista, volta.
      setOverdue((prev) => [...prev.filter((r) => r.id !== row.id), ...(next ? [] : [{ ...row, completed: false }])]);
    }
    void withBusy([row.id], async () => {
      await setTasksCompleted([row.id], next);
      // A atrasada some da lista ao ser concluída: dá para voltar atrás.
      if (late && next) toastUndo("Atividade concluída", () => setTasksCompleted([row.id], false));
    }, () => putBack([row], late && next ? [row] : []));
  }

  function moveTo(list: AtividadeRow[], day: "hoje" | "amanhã") {
    const ids = list.map((r) => r.id);
    const date = day === "hoje" ? today : addDaysIso(today, 1);
    const late = overdue.filter((r) => ids.includes(r.id));
    setOverdue((prev) => prev.filter((r) => !ids.includes(r.id)));
    setRows((prev) => prev.map((r) => (ids.includes(r.id) ? { ...r, data: date } : r)));
    void withBusy(ids, async () => {
      await moveTasks(list, date);
      toastUndo(
        ids.length === 1 ? `Atividade movida para ${day}` : `${ids.length} atividades movidas para ${day}`,
        () => restoreDates(list)
      );
    }, () => putBack(list, late));
  }

  async function copyPrevious() {
    if (copying) return;
    setCopying(true);
    try {
      const created = await copyToDay(previous, today);
      toastUndo(
        created.length === 1 ? "Atividade copiada para hoje" : `${created.length} atividades copiadas para hoje`,
        () => deleteTasks(created.map((r) => r.id))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível copiar.");
    } finally {
      setCopying(false);
    }
  }

  const role = String(me?.role || "").toLowerCase().trim();
  const isLead = role === "admin" || MANAGER_ROLES.includes(role);
  // Conta que ainda não tem nenhuma atividade: começa pela rotina, não por zeros.
  const firstTime = loaded && rows.length === 0 && overdue.length === 0 && previous.length === 0;
  const blank = !loading && !loaded;
  // No celular, a vila abre a tela e os números vão para depois das listas: o dia continua perto do topo.
  const wide = useWideScreen();
  const villageFirst = hasVillage(useVillage()) && !wide;

  const dateLabel = parseIso(today).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const numbers = (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {loading ? (
        Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px]" />)
      ) : (
        <>
          <StatTile
            label="Hoje"
            value={`${todayDone}/${todayRows.length}`}
            hint={todayRows.length ? `${todayRows.length - todayDone} pendente${todayRows.length - todayDone === 1 ? "" : "s"}` : "Nada marcado"}
            icon={<CalendarCheck2 />}
          />
          <StatTile
            label="Atrasadas"
            value={overdue.length}
            hint="Últimos 90 dias"
            icon={<AlarmClock />}
            tone={overdue.length > 0 ? "warning" : "default"}
            to={overdue.length > 0 ? "/tarefas?periodo=atrasadas" : undefined}
          />
          <StatTile
            label="Próximos 7 dias"
            value={upcoming.length}
            hint="Pendentes"
            icon={<CalendarClock />}
          />
          <StatTile
            label="Semana"
            value={`${weekRate}%`}
            hint={`${weekDone} de ${weekRows.length} concluídas`}
            icon={<CheckCircle2 />}
            tone={weekRows.length && weekRate >= 70 ? "success" : "default"}
          />
        </>
      )}
    </div>
  );

  return (
    <AppShell crumbs={["Início"]}>
      <PageHeader
        title={me ? `${greeting()}, ${firstName(me.nome)}` : greeting()}
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{capitalizeFirst(dateLabel)}</span>
            {me ? <StreakCard userId={me.id} compact /> : null}
          </span>
        }
        actions={
          me ? (
            <Link
              to={`/user/${me.id}`}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-background px-3 text-[13px] font-medium text-foreground transition-colors hover:bg-muted"
            >
              <CalendarDays className="h-4 w-4 text-muted-foreground" aria-hidden />
              Abrir agenda
            </Link>
          ) : null
        }
      />

      {error ? <LoadError message={error} onRetry={load} /> : null}

      {loaded && inTrial ? <FirstStepsCard hasRoutine={!firstTime} today={today} /> : null}

      {firstTime ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <RoutineStarter canInvite={isLead && !inTrial} />
          </div>
          <div>
            <LinksCard />
          </div>
        </div>
      ) : null}

      {firstTime || !loaded || inTrial ? null : <InviteTeamCard />}

      <EnableNotificationsCard />

      {firstTime || blank ? null : villageFirst ? <VillageCard /> : numbers}

      {firstTime || blank ? null : (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card
            title="Hoje"
            description={
              todayRows.length
                ? `${todayRows.length} atividade${todayRows.length === 1 ? "" : "s"}`
                : undefined
            }
            actions={
              <ActionButton onClick={() => openNewTask(today)} icon={<Plus aria-hidden />}>
                Adicionar
              </ActionButton>
            }
            bodyClassName="p-0"
          >
            {loading ? (
              <SkeletonRows rows={4} className="p-4" />
            ) : todayRows.length === 0 ? (
              <EmptyState
                icon={<ListChecks />}
                title="Nada marcado para hoje"
                description={
                  previous.length > 0
                    ? "Repita um dia que já deu certo ou crie uma atividade nova."
                    : "Crie uma atividade ou aproveite para adiantar a semana."
                }
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {previous.length > 0 ? (
                      <ActionButton
                        variant="primary"
                        onClick={() => void copyPrevious()}
                        disabled={copying}
                        icon={<Copy aria-hidden />}
                        className="h-auto min-h-9 whitespace-normal py-1.5 sm:h-auto sm:min-h-8"
                      >
                        {previous.length === 1 ? "Copiar a atividade" : `Copiar as ${previous.length} atividades`} de{" "}
                        {dayPhrase(previous[0].data, today)}
                      </ActionButton>
                    ) : null}
                    <ActionButton
                      variant={previous.length > 0 ? "secondary" : "primary"}
                      onClick={() => openNewTask(today)}
                      icon={<Plus aria-hidden />}
                    >
                      Nova atividade
                    </ActionButton>
                  </div>
                }
              />
            ) : (
              <ul ref={todayRef} onPointerDown={todayOrder.touch} className="settling-list divide-y divide-border">
                {todayRows.map((r) => (
                  <TaskLine
                    key={r.id}
                    row={r}
                    today={today}
                    busy={busy.has(r.id)}
                    onToggle={() => toggle(r)}
                    extra={
                      r.completed ? null : (
                        <MoveButton
                          label="Para amanhã"
                          title={cleanTitle(r.titulo)}
                          icon={<CalendarArrowDown aria-hidden />}
                          disabled={busy.has(r.id)}
                          onClick={() => moveTo([r], "amanhã")}
                        />
                      )
                    }
                  />
                ))}
              </ul>
            )}
          </Card>

          {!loading && lateRows.length > 0 ? (
            <Card
              title={`Atrasadas (${overdue.length})`}
              description="Pendentes de dias anteriores"
              actions={
                <ActionButton onClick={() => moveTo(overdue, "hoje")} disabled={overdue.length === 0}>
                  Mover todas para hoje
                </ActionButton>
              }
              bodyClassName="p-0"
            >
              <ul ref={lateRef} onPointerDown={lateOrder.touch} className="settling-list divide-y divide-border">
                {lateRows.map((r) => (
                  <TaskLine
                    key={r.id}
                    row={r}
                    today={today}
                    busy={busy.has(r.id)}
                    onToggle={() => toggle(r)}
                    showDate
                    extra={
                      r.completed ? null : (
                        <MoveButton
                          label="Para hoje"
                          title={cleanTitle(r.titulo)}
                          icon={<CalendarArrowUp aria-hidden />}
                          disabled={busy.has(r.id)}
                          onClick={() => moveTo([r], "hoje")}
                        />
                      )
                    }
                  />
                ))}
              </ul>
              {overdue.length > MAX_LATE ? (
                <div className="border-t border-border px-4 py-2.5">
                  <Link to="/tarefas?periodo=atrasadas" className="inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
                    Ver todas as {overdue.length} atrasadas
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>

        {villageFirst ? numbers : null}

        <div className="space-y-4">
          {wide ? <VillageCard /> : null}

          {me ? <MyGoalsCard userId={me.id} today={today} /> : null}

          <Card title="Próximos dias" bodyClassName="p-0">
            {loading ? (
              <SkeletonRows rows={4} className="p-4" />
            ) : upcomingByDay.length === 0 ? (
              <EmptyState title="Semana livre" description="Nenhuma atividade pendente nos próximos 7 dias." />
            ) : (
              <div className="divide-y divide-border">
                {upcomingByDay.map(([iso, list]) => (
                  <div key={iso} className="px-4 py-3">
                    <div className="mb-1.5 text-xs font-medium text-muted-foreground">
                      {capitalizeFirst(relativeDayLabel(iso, today))}
                    </div>
                    <ul className="space-y-1">
                      {list.slice(0, 4).map((r) => (
                        <li key={r.id}>
                          <button
                            type="button"
                            onClick={() => openEditTask(r)}
                            className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-[13px] hover:bg-muted"
                          >
                            <PriorityDot value={r.prioridade} />
                            {normalizeTime(r.hora) ? (
                              <span className="w-10 shrink-0 font-mono text-[11px] text-muted-foreground">{normalizeTime(r.hora)}</span>
                            ) : null}
                            <span className="truncate">{cleanTitle(r.titulo)}</span>
                          </button>
                        </li>
                      ))}
                      {list.length > 4 ? (
                        <li className="px-1 text-xs text-muted-foreground">+{list.length - 4} outras</li>
                      ) : null}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Sua semana" description="Quanto de cada dia foi concluído">
            {loading ? (
              <Skeleton className="h-[132px]" />
            ) : (
              <WeekBarsChart
                bars={weekBars}
                today={today}
                ariaLabel={`Semana: ${weekDone} de ${weekRows.length} atividades concluídas`}
              />
            )}
          </Card>

          <LinksCard />
        </div>
      </div>
      )}
    </AppShell>
  );
}

/** Muda a atividade de dia. No celular, só o ícone. */
function MoveButton({
  label,
  title,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  title: string;
  icon: ReactNode;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={`${label}: ${title}`}
      className="inline-flex h-8 shrink-0 items-center justify-center rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 sm:h-7 [&_svg]:h-4 [&_svg]:w-4 sm:[&_svg]:hidden"
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function TaskLine({
  row,
  today,
  busy,
  onToggle,
  showDate,
  extra,
}: {
  row: AtividadeRow;
  today: string;
  busy: boolean;
  onToggle: () => void;
  showDate?: boolean;
  extra?: ReactNode;
}) {
  const time = normalizeTime(row.hora);
  return (
    <li className="group flex items-center gap-3 px-4 py-2.5">
      <TaskCheck
        checked={row.completed}
        onChange={onToggle}
        disabled={busy}
        label={row.completed ? `Reabrir "${cleanTitle(row.titulo)}"` : `Concluir "${cleanTitle(row.titulo)}"`}
      />
      <PriorityDot value={row.prioridade} />
      <div className="min-w-0 flex-1">
        {/* No celular o nome pode usar duas linhas, em vez de ser cortado. */}
        <p className={`line-clamp-2 break-words text-sm sm:line-clamp-1 ${row.completed ? "text-muted-foreground line-through" : ""}`}>
          {cleanTitle(row.titulo)}
        </p>
        {/* No celular, dia e horário ficam embaixo: ao lado, espremem o nome. */}
        {showDate || time ? (
          <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">
            {showDate ? <span className="text-warning-ink">{relativeDayLabel(row.data, today)}</span> : null}
            {showDate && time ? " · " : null}
            {time}
          </p>
        ) : null}
        <CreatedBy task={row} className="mt-0.5 block truncate text-xs text-muted-foreground" />
      </div>
      {showDate ? (
        <span className="hidden shrink-0 text-xs text-warning-ink sm:inline">{relativeDayLabel(row.data, today)}</span>
      ) : null}
      {time ? <span className="hidden shrink-0 sm:inline font-mono text-xs text-muted-foreground">{time}</span> : null}
      {extra}
      <button
        type="button"
        onClick={() => openEditTask(row)}
        className="shrink-0 rounded-md p-1.5 text-muted-foreground opacity-100 transition hover:bg-muted hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
        aria-label={`Editar "${cleanTitle(row.titulo)}"`}
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden />
      </button>
    </li>
  );
}
