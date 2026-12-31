import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  CalendarArrowUp,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/ui/Card";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { inputClass } from "@/components/ui/Modal";
import { CreatedBy } from "@/components/tasks/CreatedBy";
import { PriorityBadge, StatusBadge, TaskCheck } from "@/components/tasks/TaskBits";
import { LoadError } from "@/components/ui/LoadError";
import {
  PERIOD_LABEL,
  PRIORITY_LABEL,
  STATUS_LABEL,
  addDaysIso,
  cleanTitle,
  compareTasks,
  deleteTasks,
  downloadCsv,
  fetchTasks,
  filterTasks,
  formatDateBR,
  getMyProfile,
  isNamedDay,
  normalizePriority,
  normalizeTime,
  periodRange,
  relativeDayLabel,
  moveTasks,
  restoreDates,
  setTasksCompleted,
  taskStatus,
  toCsv,
  type PeriodKey,
  type TaskFilters,
} from "@/lib/tasks";
import { confirmAction, openEditTask, openNewTask } from "@/lib/uiStore";
import { assignableTeam, canDeleteTask, teamOf, useDirectory } from "@/lib/teamDirectory";
import { toastUndo } from "@/lib/undoToast";
import { useAutoReload } from "@/hooks/useAutoReload";
import { useListMotion } from "@/hooks/useListMotion";
import { useSettle } from "@/hooks/useSettle";
import { useToday } from "@/hooks/useToday";
import type { AtividadeRow, UserRow } from "@/types/db";

const PAGE_SIZE = 50;
const PERIODS = Object.keys(PERIOD_LABEL) as PeriodKey[];
const PRIORITY_RANK = { alta: 0, media: 1, baixa: 2 } as const;
const STATUS_RANK = { atrasada: 0, pendente: 1, concluida: 2 } as const;

type SortKey = "data" | "titulo" | "prioridade" | "status" | "responsavel";

const selectClass =
  "h-8 rounded-md border border-input bg-background px-2 text-[13px] text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 [color-scheme:light] dark:[color-scheme:dark]";

export default function Tarefas() {
  const [params, setParams] = useSearchParams();
  const dir = useDirectory();
  const { people, isAdmin, isManager, monitoredIds } = dir;

  const period = (PERIODS.includes(params.get("periodo") as PeriodKey) ? params.get("periodo") : "semana") as PeriodKey;
  const status = (params.get("status") || "todas") as TaskFilters["status"];
  const prioridade = (params.get("prioridade") || "todas") as TaskFilters["prioridade"];
  const resp = params.get("resp") || "eu";
  const customFrom = params.get("de") || "";
  const customTo = params.get("ate") || "";
  const urlQ = params.get("q") || "";
  const [q, setQ] = useState(urlQ);
  /** A última busca que esta tela conhece: outra no endereço veio de um link, como o de um aviso. */
  const knownQ = useRef(urlQ);

  const [me, setMe] = useState<UserRow | null>(null);
  const [rows, setRows] = useState<AtividadeRow[]>([]);
  const [loading, setLoading] = useState(true);
  /** De qual busca são as linhas em `rows`. */
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // No celular, as caixas de seleção só aparecem quando a pessoa pede.
  const [selecting, setSelecting] = useState(false);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  /** Ação em massa em andamento: um toque repetido não pode acionar outra. */
  const [bulkBusy, setBulkBusy] = useState(false);
  // Atrasadas primeiro, depois pendentes e concluídas.
  const [sortKey, setSortKey] = useState<SortKey>("status");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);

  const today = useToday();
  const canSeeTeam = isAdmin || isManager || people.length > 1;
  const nameById = useMemo(() => new Map(people.map((p) => [p.id, p.nome])), [people]);

  function setParam(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }

  // Busca com pequena espera para não reescrever a URL a cada tecla.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const typed = q.trim();
      if (urlQ === typed) return;
      knownQ.current = typed;
      setParam("q", typed || null);
    }, 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  // Chegou por um link com a lista já aberta: vale a busca do link, não a que estava digitada.
  useEffect(() => {
    if (urlQ === knownQ.current) return;
    knownQ.current = urlQ;
    setQ(urlQ);
  }, [urlQ]);

  const range = useMemo(
    () => periodRange(period, today, { from: customFrom, to: customTo }),
    [period, today, customFrom, customTo]
  );

  // Só recarrega por mudança na equipe quando a lista mostra a equipe.
  const teamKey = resp === "equipe" ? teamOf(dir).map((p) => p.id).join(",") : "";

  const key = [resp, teamKey, range.from, range.to, range.onlyPending].join("|");
  // A busca falhou e o que há em mãos é de outro período ou pessoa: não mostrar como se fosse deste.
  const blank = !loading && loadedKey !== key;

  // Só a resposta da busca mais recente vale (evita uma busca antiga sobrescrever a nova).
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    const req = ++reqRef.current;
    const stale = () => req !== reqRef.current;
    try {
      const profile = await getMyProfile();
      if (stale()) return;
      if (!profile) {
        setError("Não foi possível identificar sua conta.");
        setLoading(false);
        return;
      }
      setMe(profile);
      const team = teamKey ? teamKey.split(",") : [];
      const ids = resp === "eu" ? [profile.id] : resp === "equipe" ? [...new Set([profile.id, ...team])] : [resp];
      const data = await fetchTasks({ userIds: ids, from: range.from, to: range.to, onlyPending: range.onlyPending });
      if (stale()) return;
      setRows(data);
      setLoadedKey(key);
      setError("");
    } catch {
      if (!stale()) setError("Não foi possível carregar as atividades.");
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [resp, teamKey, range, key]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);
  useAutoReload(load);

  // Limpa a seleção e volta à 1ª página quando o filtro muda.
  useEffect(() => {
    setSelected(new Set());
    setPage(0);
  }, [period, status, prioridade, resp, customFrom, customTo, params]);

  const { hold, touch, arrange, moved } = useSettle<AtividadeRow>();
  const filtered = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    return arrange(rows, (list) =>
      filterTasks(list, { status: period === "atrasadas" ? "atrasadas" : status, prioridade, q }, today).sort((a, b) => {
        // Primeiro a ordem que a pessoa escolheu; em empate, e por data, a de todas as listas.
        let c = 0;
        if (sortKey === "titulo") c = cleanTitle(a.titulo).localeCompare(cleanTitle(b.titulo), "pt-BR");
        else if (sortKey === "prioridade") c = PRIORITY_RANK[normalizePriority(a.prioridade)] - PRIORITY_RANK[normalizePriority(b.prioridade)];
        else if (sortKey === "status") c = STATUS_RANK[taskStatus(a, today)] - STATUS_RANK[taskStatus(b, today)];
        else if (sortKey === "responsavel") c = (nameById.get(a.user_id || "") || "").localeCompare(nameById.get(b.user_id || "") || "", "pt-BR");
        return c * dir || compareTasks(a, b, dir);
      })
    );
  }, [arrange, rows, period, status, prioridade, q, today, sortKey, sortDir, nameById]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const pageIds = pageRows.map((r) => r.id);
  // Outro filtro, outra ordem ou outra página é outra lista: nada desliza.
  const scene = [key, params, q, sortKey, sortDir, safePage].join("|");
  const cardsRef = useListMotion<HTMLUListElement>(pageIds, moved, scene);
  const tableRef = useListMotion<HTMLTableSectionElement>(pageIds, moved, scene);
  const showOwner = resp !== "eu";

  const isMine = (r: AtividadeRow) => Boolean(me && r.user_id === me.id);
  // Mesma regra do banco: as próprias, as da equipe de quem é gestor e, para o admin, todas.
  const canEdit = (r: AtividadeRow) => isMine(r) || isAdmin || (isManager && monitoredIds.includes(r.user_id || ""));
  const selectableOnPage = pageRows.filter(canEdit);
  const allOnPageSelected = selectableOnPage.length > 0 && selectableOnPage.every((r) => selected.has(r.id));
  const selectedIds = [...selected];

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function toggleRow(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Conclui ou reabre direto na linha. */
  async function toggleDone(r: AtividadeRow) {
    if (busy.has(r.id)) return;
    const next = !r.completed;
    hold(r);
    setBusy((prev) => new Set(prev).add(r.id));
    setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, completed: next } : x)));
    try {
      await setTasksCompleted([r.id], next);
      // Concluída, ela muda de lugar na lista: dá para voltar atrás.
      if (next) toastUndo("Atividade concluída", () => setTasksCompleted([r.id], false));
    } catch (err) {
      // Sem internet, recarregar não resolve: a linha volta ao que era.
      setRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, completed: r.completed } : x)));
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir a ação.");
      void load();
    } finally {
      setBusy((prev) => {
        const rest = new Set(prev);
        rest.delete(r.id);
        return rest;
      });
    }
  }

  function toggleAllOnPage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) selectableOnPage.forEach((r) => next.delete(r.id));
      else selectableOnPage.forEach((r) => next.add(r.id));
      return next;
    });
  }

  async function bulk(action: "concluir" | "reabrir" | "hoje" | "excluir") {
    const selectedRows = rows.filter((r) => selected.has(r.id));
    const chosen = action === "excluir" ? selectedRows.filter((r) => canDeleteTask(r, dir)) : selectedRows;
    const ids = chosen.map((r) => r.id);
    if (selectedRows.length === 0 || bulkBusy) return;
    if (ids.length === 0) {
      toast.info("Só o gestor exclui as atividades que ele criou.");
      return;
    }
    setBulkBusy(true);
    const n = ids.length;
    const plural = n === 1 ? "" : "s";
    const kept = selectedRows.length - n;
    try {
      if (action === "excluir") {
        const ok = await confirmAction({
          title: `Excluir ${n} atividade${plural}?`,
          description: `${
            kept > 0 ? `${kept === 1 ? "1 das selecionadas fica: foi criada" : `${kept} das selecionadas ficam: foram criadas`} pelo gestor, e só ele exclui. ` : ""
          }Não dá para desfazer.`,
          confirmLabel: "Excluir",
          tone: "danger",
        });
        if (!ok) return;
        const gone = await deleteTasks(ids);
        toast.success(gone === 1 ? "1 atividade excluída" : `${gone} atividades excluídas`);
      } else if (action === "hoje") {
        await moveTasks(chosen, today);
        toastUndo(`${n} atividade${plural} movida${plural} para hoje`, () => restoreDates(chosen));
      } else {
        const done = action === "concluir";
        const changed = chosen.filter((r) => r.completed !== done).map((r) => r.id);
        await setTasksCompleted(ids, done);
        toastUndo(`${n} atividade${plural} ${done ? "concluída" : "reaberta"}${plural}`, () => setTasksCompleted(changed, !done));
      }
      setSelected(new Set());
      setSelecting(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir a ação.");
    } finally {
      setBulkBusy(false);
    }
  }

  function exportCsv() {
    const header = ["Data", "Hora", "Atividade", ...(showOwner ? ["Responsável"] : []), "Prioridade", "Situação"];
    const body = filtered.map((r) => [
      formatDateBR(r.data),
      normalizeTime(r.hora) || "",
      cleanTitle(r.titulo),
      ...(showOwner ? [nameById.get(r.user_id || "") || (isMine(r) ? me?.nome || "" : "")] : []),
      PRIORITY_LABEL[normalizePriority(r.prioridade)],
      STATUS_LABEL[taskStatus(r, today)],
    ]);
    downloadCsv(`atividades-${range.from}-a-${range.to}.csv`, toCsv(header, body));
    toast.success(`${filtered.length} atividade${filtered.length === 1 ? "" : "s"} exportada${filtered.length === 1 ? "" : "s"}`);
  }

  const counts = useMemo(() => {
    let pend = 0;
    let late = 0;
    let done = 0;
    for (const r of filtered) {
      const s = taskStatus(r, today);
      if (s === "concluida") done++;
      else if (s === "atrasada") late++;
      else pend++;
    }
    return { pend, late, done };
  }, [filtered, today]);

  // A busca só olha o período escolhido: sem resultado, dá para procurar de um ano atrás a um ano à frente.
  const wide = { from: addDaysIso(today, -365), to: addDaysIso(today, 365) };
  const wideSearch = range.from <= wide.from && range.to >= wide.to;
  function searchWide() {
    const next = new URLSearchParams(params);
    next.set("periodo", "personalizado");
    next.set("de", wide.from);
    next.set("ate", wide.to);
    next.set("q", q.trim());
    setParams(next, { replace: true });
  }

  const hasFilters = status !== "todas" || prioridade !== "todas" || q.trim() !== "";

  return (
    <AppShell crumbs={[{ label: "Principal", to: "/inicio" }, "Tarefas"]}>
      <PageHeader
        title="Tarefas"
        description={
          loading || blank
            ? loading
              ? "Carregando…"
              : undefined
            : `${filtered.length} atividade${filtered.length === 1 ? "" : "s"} · ${counts.pend} pendente${counts.pend === 1 ? "" : "s"} · ${counts.late} atrasada${counts.late === 1 ? "" : "s"} · ${counts.done} concluída${counts.done === 1 ? "" : "s"}`
        }
        actions={
          <>
            <ActionButton onClick={exportCsv} disabled={loading || blank || filtered.length === 0} icon={<Download aria-hidden />}>
              Exportar para Excel
            </ActionButton>
          </>
        }
      />

      {/* Filtros */}
      <div className="flex flex-col gap-2 panel p-3 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="relative min-w-0 lg:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar atividade"
            aria-label="Buscar atividade"
            className={`${inputClass} h-8 pl-8 text-[13px]`}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <select aria-label="Período" value={period} onChange={(e) => setParam("periodo", e.target.value === "semana" ? null : e.target.value)} className={selectClass}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABEL[p]}
              </option>
            ))}
          </select>
          {period === "personalizado" ? (
            <>
              <input type="date" aria-label="De" value={customFrom || today} onChange={(e) => setParam("de", e.target.value)} className={selectClass} />
              <input type="date" aria-label="Até" value={customTo || customFrom || today} onChange={(e) => setParam("ate", e.target.value)} className={selectClass} />
            </>
          ) : null}
          <select
            aria-label="Situação"
            value={period === "atrasadas" ? "pendentes" : status}
            disabled={period === "atrasadas"}
            onChange={(e) => setParam("status", e.target.value === "todas" ? null : e.target.value)}
            className={selectClass}
          >
            <option value="todas">Toda situação</option>
            <option value="pendentes">Pendentes</option>
            <option value="atrasadas">Atrasadas</option>
            <option value="concluidas">Concluídas</option>
          </select>
          <select aria-label="Prioridade" value={prioridade} onChange={(e) => setParam("prioridade", e.target.value === "todas" ? null : e.target.value)} className={selectClass}>
            <option value="todas">Toda prioridade</option>
            <option value="alta">Alta</option>
            <option value="media">Média</option>
            <option value="baixa">Baixa</option>
          </select>
          {canSeeTeam ? (
            <select aria-label="Responsável" value={resp} onChange={(e) => setParam("resp", e.target.value === "eu" ? null : e.target.value)} className={selectClass}>
              <option value="eu">Só as minhas</option>
              {isAdmin || isManager ? <option value="equipe">{isAdmin ? "Todas as pessoas" : "Toda a equipe"}</option> : null}
              {people
                .filter((p) => p.id !== me?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
            </select>
          ) : null}
        </div>
        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setQ("");
              const next = new URLSearchParams(params);
              ["status", "prioridade", "q"].forEach((k) => next.delete(k));
              setParams(next, { replace: true });
            }}
            className="inline-flex h-8 items-center gap-1 self-start rounded-md px-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground lg:ml-auto lg:self-auto"
          >
            <X className="h-3.5 w-3.5" aria-hidden /> Limpar filtros
          </button>
        ) : null}
      </div>

      {/* Ações em massa */}
      {selectedIds.length > 0 ? (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 px-3 py-2 backdrop-blur">
          <span className="text-[13px] font-medium">
            {selectedIds.length} selecionada{selectedIds.length === 1 ? "" : "s"}
          </span>
          <div className="flex flex-wrap items-center gap-1.5 sm:ml-2">
            <ActionButton disabled={bulkBusy} onClick={() => void bulk("concluir")} icon={<CheckCheck aria-hidden />}>
              Concluir
            </ActionButton>
            <ActionButton disabled={bulkBusy} onClick={() => void bulk("reabrir")} icon={<RotateCcw aria-hidden />}>
              Reabrir
            </ActionButton>
            <ActionButton disabled={bulkBusy} onClick={() => void bulk("hoje")} icon={<CalendarArrowUp aria-hidden />}>
              Mover para hoje
            </ActionButton>
            <ActionButton disabled={bulkBusy} onClick={() => void bulk("excluir")} icon={<Trash2 aria-hidden />} className="text-danger-ink hover:text-danger-ink [&_svg]:!text-current">
              Excluir
            </ActionButton>
          </div>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-[13px] text-muted-foreground hover:text-foreground">
            Limpar seleção
          </button>
        </div>
      ) : null}

      {error ? <LoadError message={error} onRetry={load} /> : null}

      {/* Tabela */}
      <div className={`overflow-hidden panel ${blank ? "hidden" : ""}`}>
        {loading ? (
          <SkeletonRows rows={8} className="p-4" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ListChecks />}
            title={hasFilters ? "Nenhuma atividade com esses filtros" : "Nenhuma atividade neste período"}
            description={hasFilters ? "Ajuste a busca ou limpe os filtros." : `Período: ${formatDateBR(range.from)} a ${formatDateBR(range.to)}.`}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                {q.trim() && !wideSearch ? (
                  <ActionButton variant="primary" onClick={searchWide} icon={<Search aria-hidden />}>
                    Buscar em outras datas
                  </ActionButton>
                ) : null}
                <ActionButton variant={q.trim() && !wideSearch ? "secondary" : "primary"} onClick={() => openNewTask(undefined, assignableTeam(dir).find((p) => p.id === resp))} icon={<Plus aria-hidden />}>
                  Nova atividade
                </ActionButton>
              </div>
            }
            className="py-14"
          />
        ) : (
          <>
          {/* Celular e tablet: lista em cartões */}
          <div className="lg:hidden">
            {selectableOnPage.length > 0 ? (
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 pl-3 pr-1 text-xs text-muted-foreground">
                {selecting ? (
                  <label className="flex min-h-10 items-center gap-3">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleAllOnPage}
                      className="h-4 w-4 rounded border-input accent-[hsl(var(--primary))]"
                    />
                    Selecionar as desta página
                  </label>
                ) : (
                  <span>Toque no círculo para concluir</span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelecting((v) => !v);
                    setSelected(new Set());
                  }}
                  className="h-10 shrink-0 rounded-md px-2 text-[13px] font-medium text-foreground"
                >
                  {selecting ? "Cancelar" : "Selecionar"}
                </button>
              </div>
            ) : null}
            <ul ref={cardsRef} onPointerDown={touch} className="settling-list divide-y divide-border">
              {pageRows.map((r) => {
                const mine = isMine(r);
                const editable = canEdit(r);
                const time = normalizeTime(r.hora);
                return (
                  <li key={r.id} className={`flex items-start gap-3 px-3 py-3 ${selected.has(r.id) ? "bg-primary/5" : ""}`}>
                    {selecting ? (
                      <label className="-my-3 -ml-3 flex shrink-0 self-stretch py-3.5 pl-3 pr-1">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar "${cleanTitle(r.titulo)}"`}
                          checked={selected.has(r.id)}
                          disabled={!editable}
                          onChange={() => toggleRow(r.id)}
                          className="h-4 w-4 rounded border-input accent-[hsl(var(--primary))] disabled:opacity-30"
                        />
                      </label>
                    ) : editable ? (
                      <span className="mt-0.5">
                        <TaskCheck
                          checked={r.completed}
                          disabled={busy.has(r.id)}
                          onChange={() => void toggleDone(r)}
                          label={`${r.completed ? "Reabrir" : "Concluir"} "${cleanTitle(r.titulo)}"`}
                        />
                      </span>
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className={`break-words text-sm leading-snug ${r.completed ? "text-muted-foreground line-through" : ""}`}>{cleanTitle(r.titulo)}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {relativeDayLabel(r.data, today)}
                        {isNamedDay(r.data, today) ? ` · ${formatDateBR(r.data)}` : ""}
                        {time ? ` · ${time}` : ""}
                        {showOwner ? ` · ${mine ? "Você" : nameById.get(r.user_id || "") || "—"}` : ""}
                      </p>
                      <CreatedBy task={r} className="mt-0.5 block text-xs text-muted-foreground" />
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <PriorityBadge value={r.prioridade} />
                        <StatusBadge status={taskStatus(r, today)} />
                      </div>
                    </div>
                    {editable ? (
                      <button
                        type="button"
                        onClick={() => openEditTask(r)}
                        className="-my-1.5 -mr-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label={`Editar "${cleanTitle(r.titulo)}"`}
                      >
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Telas largas: tabela */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      aria-label="Selecionar as atividades desta página"
                      checked={allOnPageSelected}
                      disabled={selectableOnPage.length === 0}
                      onChange={toggleAllOnPage}
                      className="h-4 w-4 rounded border-input align-middle accent-[hsl(var(--primary))]"
                    />
                  </th>
                  <SortTh label="Data" k="data" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-32" />
                  <SortTh label="Atividade" k="titulo" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                  {showOwner ? <SortTh label="Responsável" k="responsavel" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-40" /> : null}
                  <SortTh label="Prioridade" k="prioridade" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-24" />
                  <SortTh label="Situação" k="status" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-28" />
                  <th className="w-12 px-3 py-2.5">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody ref={tableRef} onPointerDown={touch} className="settling-list divide-y divide-border">
                {pageRows.map((r) => {
                  const mine = isMine(r);
                  const editable = canEdit(r);
                  const st = taskStatus(r, today);
                  const time = normalizeTime(r.hora);
                  return (
                    <tr key={r.id} className={`group transition-colors hover:bg-muted/40 ${selected.has(r.id) ? "bg-primary/5" : ""}`}>
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label={`Selecionar "${cleanTitle(r.titulo)}"`}
                          checked={selected.has(r.id)}
                          disabled={!editable}
                          title={editable ? undefined : "Compartilhada com você só para ver"}
                          onChange={() => toggleRow(r.id)}
                          className="h-4 w-4 rounded border-input align-middle accent-[hsl(var(--primary))] disabled:opacity-30"
                        />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2">
                        <div className="text-[13px]">{relativeDayLabel(r.data, today)}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {[isNamedDay(r.data, today) ? formatDateBR(r.data) : "", time].filter(Boolean).join(" · ")}
                        </div>
                      </td>
                      <td className="max-w-0 px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          {editable ? (
                            <TaskCheck
                              checked={r.completed}
                              disabled={busy.has(r.id)}
                              onChange={() => void toggleDone(r)}
                              label={`${r.completed ? "Reabrir" : "Concluir"} "${cleanTitle(r.titulo)}"`}
                            />
                          ) : showOwner ? (
                            <span className="w-[18px] shrink-0" aria-hidden />
                          ) : null}
                          <div className="min-w-0">
                            <div className={`truncate ${r.completed ? "text-muted-foreground line-through" : ""}`} title={cleanTitle(r.titulo)}>
                              {cleanTitle(r.titulo)}
                            </div>
                            <CreatedBy task={r} className="block truncate text-[11px] text-muted-foreground" />
                          </div>
                        </div>
                      </td>
                      {showOwner ? (
                        <td className="truncate px-3 py-2 text-[13px] text-muted-foreground">
                          {mine ? "Você" : nameById.get(r.user_id || "") || "—"}
                        </td>
                      ) : null}
                      <td className="px-3 py-2">
                        <PriorityBadge value={r.prioridade} />
                      </td>
                      <td className="px-3 py-2">
                        <StatusBadge status={st} />
                      </td>
                      <td className="px-3 py-2 text-right">
                        {editable ? (
                          <button
                            type="button"
                            onClick={() => openEditTask(r)}
                            className="rounded-md p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus:opacity-100"
                            aria-label={`Editar "${cleanTitle(r.titulo)}"`}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

        {!loading && filtered.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
            <span>
              {safePage * PAGE_SIZE + 1}–{Math.min(filtered.length, (safePage + 1) * PAGE_SIZE)} de {filtered.length} · {formatDateBR(range.from)} a {formatDateBR(range.to)}
            </span>
            {pageCount > 1 ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={safePage === 0}
                  className="rounded-md p-1.5 hover:bg-muted disabled:opacity-40"
                  aria-label="Página anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="tabular-nums">
                  {safePage + 1} / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                  disabled={safePage >= pageCount - 1}
                  className="rounded-md p-1.5 hover:bg-muted disabled:opacity-40"
                  aria-label="Próxima página"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}

function SortTh({
  label,
  k,
  sortKey,
  sortDir,
  onSort,
  className = "",
}: {
  label: string;
  k: SortKey;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (k: SortKey) => void;
  className?: string;
}) {
  const active = sortKey === k;
  return (
    <th className={`px-3 py-2.5 font-medium ${className}`} aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}>
      <button type="button" onClick={() => onSort(k)} className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`}>
        {label}
        {active ? sortDir === "asc" ? <ArrowUp className="h-3 w-3" aria-hidden /> : <ArrowDown className="h-3 w-3" aria-hidden /> : null}
      </button>
    </th>
  );
}
