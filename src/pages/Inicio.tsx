import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlarmClock,
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ListChecks,
  Pencil,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, EmptyState, StatTile } from "@/components/ui/Card";
import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { PriorityDot, TaskCheck } from "@/components/tasks/TaskBits";
import { StreakCard } from "@/components/StreakCard";
import { LinksCard } from "@/components/LinksCard";
import {
  addDaysIso,
  cleanTitle,
  compareByDateTime,
  fetchTasks,
  getMyProfile,
  normalizeTime,
  onTasksChanged,
  parseIso,
  relativeDayLabel,
  rescheduleTasks,
  setTasksCompleted,
  startOfWeekIso,
  todayIso,
} from "@/lib/tasks";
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

export default function Inicio() {
  const [me, setMe] = useState<UserRow | null>(null);
  const [rows, setRows] = useState<AtividadeRow[]>([]);
  const [overdue, setOverdue] = useState<AtividadeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const today = todayIso();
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
      if (req !== reqRef.current) return;
      setRows(windowRows);
      setOverdue(lateRows.sort(compareByDateTime));
      setError("");
    } catch {
      if (req === reqRef.current) setError("Não foi possível carregar suas atividades. Tente novamente.");
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [today, weekStart, horizon]);

  useEffect(() => {
    void load();
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void load(), 200);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, [load]);

  const todayRows = useMemo(
    () => rows.filter((r) => r.data === today).sort(compareByDateTime),
    [rows, today]
  );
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

  // Barras da semana (seg → dom).
  const weekBars = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const iso = addDaysIso(weekStart, i);
      const list = weekRows.filter((r) => r.data === iso);
      return {
        iso,
        label: parseIso(iso).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
        total: list.length,
        done: list.filter((r) => r.completed).length,
      };
    });
  }, [weekRows, weekStart]);
  const maxBar = Math.max(1, ...weekBars.map((b) => b.total));

  async function withBusy(ids: string[], fn: () => Promise<void>) {
    setBusy((prev) => new Set([...prev, ...ids]));
    try {
      await fn();
    } catch (err) {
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

  function toggle(row: AtividadeRow) {
    const next = !row.completed;
    // Atualiza na hora; o recarregamento confirma depois.
    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, completed: next } : r)));
    setOverdue((prev) => (next ? prev.filter((r) => r.id !== row.id) : prev));
    void withBusy([row.id], () => setTasksCompleted([row.id], next));
  }

  function moveToToday(ids: string[]) {
    setOverdue((prev) => prev.filter((r) => !ids.includes(r.id)));
    void withBusy(ids, async () => {
      await rescheduleTasks(ids, today);
      toast.success(ids.length === 1 ? "Atividade movida para hoje" : `${ids.length} atividades movidas para hoje`);
    });
  }

  const dateLabel = parseIso(today).toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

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

      {error ? (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-medium underline underline-offset-2">
            Tentar de novo
          </button>
        </div>
      ) : null}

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
                description="Crie uma atividade ou aproveite para adiantar a semana."
                action={
                  <ActionButton variant="primary" onClick={() => openNewTask(today)} icon={<Plus aria-hidden />}>
                    Nova atividade
                  </ActionButton>
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {todayRows.map((r) => (
                  <TaskLine key={r.id} row={r} busy={busy.has(r.id)} onToggle={() => toggle(r)} />
                ))}
              </ul>
            )}
          </Card>

          {!loading && overdue.length > 0 ? (
            <Card
              title={`Atrasadas (${overdue.length})`}
              description="Pendentes de dias anteriores"
              actions={
                <ActionButton onClick={() => moveToToday(overdue.map((r) => r.id))}>
                  Mover todas para hoje
                </ActionButton>
              }
              bodyClassName="p-0"
            >
              <ul className="divide-y divide-border">
                {overdue.slice(0, 8).map((r) => (
                  <TaskLine
                    key={r.id}
                    row={r}
                    busy={busy.has(r.id)}
                    onToggle={() => toggle(r)}
                    showDate
                    extra={
                      <button
                        type="button"
                        onClick={() => moveToToday([r.id])}
                        disabled={busy.has(r.id)}
                        className="hidden h-7 shrink-0 items-center rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 sm:inline-flex"
                      >
                        Para hoje
                      </button>
                    }
                  />
                ))}
              </ul>
              {overdue.length > 8 ? (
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

        <div className="space-y-4">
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

          <Card title="Sua semana" description="Concluídas de cada dia">
            {loading ? (
              <Skeleton className="h-28" />
            ) : (
              <div className="flex h-28 items-end justify-between gap-2" role="img" aria-label={`Semana: ${weekDone} de ${weekRows.length} atividades concluídas`}>
                {weekBars.map((b) => (
                  <div key={b.iso} className="flex flex-1 flex-col items-center gap-1.5" title={`${b.done} de ${b.total} concluídas`}>
                    <div className="relative flex h-20 w-full max-w-[28px] items-end overflow-hidden rounded-sm bg-muted">
                      <div className="absolute bottom-0 w-full bg-muted-foreground/25" style={{ height: `${(b.total / maxBar) * 100}%` }} />
                      <div className="relative w-full bg-primary" style={{ height: `${(b.done / maxBar) * 100}%` }} />
                    </div>
                    <span className={`text-[10px] uppercase ${b.iso === today ? "font-semibold text-foreground" : "text-muted-foreground"}`}>
                      {b.label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <LinksCard />
        </div>
      </div>
    </AppShell>
  );
}

function TaskLine({
  row,
  busy,
  onToggle,
  showDate,
  extra,
}: {
  row: AtividadeRow;
  busy: boolean;
  onToggle: () => void;
  showDate?: boolean;
  extra?: React.ReactNode;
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
        <p className={`truncate text-sm ${row.completed ? "text-muted-foreground line-through" : ""}`}>{cleanTitle(row.titulo)}</p>
      </div>
      {showDate ? (
        <span className="shrink-0 text-xs text-amber-600 dark:text-amber-400">{relativeDayLabel(row.data)}</span>
      ) : null}
      {time ? <span className="shrink-0 font-mono text-xs text-muted-foreground">{time}</span> : null}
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
