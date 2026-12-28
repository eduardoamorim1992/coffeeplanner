import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AlarmClock, ArrowDown, ArrowUp, ChevronRight, Download, Eye, EyeOff, Gauge, Link2, MessageCircle, Search, UserPlus, UserX, UsersRound } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState, StatTile } from "@/components/ui/Card";
import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { inputClass } from "@/components/ui/Modal";
import { addDaysIso, downloadCsv, fetchTasks, formatDateBR, normalizeText, summarizeTasks, toCsv, type TaskSummary } from "@/lib/tasks";
import { kpiRateColor, rateBarColor, rateLevel } from "@/lib/utils";
import { useAutoReload } from "@/hooks/useAutoReload";
import { useToday } from "@/hooks/useToday";
import { initials, requestDirectoryRefresh, roleLabel, teamOf, useDirectory } from "@/lib/teamDirectory";
import { supabase } from "@/lib/supabase";
import { rpcErrorMessage, useOrgContext, whatsappShareUrl } from "@/lib/organization";
import { TeamGoalsCard } from "@/components/goals/TeamGoalsCard";
import { NovoColaboradorModal } from "@/components/team/NovoColaboradorModal";
import { LoadError } from "@/components/ui/LoadError";
import type { AtividadeRow } from "@/types/db";

const RANGES = [7, 30, 90] as const;
type SortKey = "nome" | "total" | "completed" | "pending" | "overdue" | "rate";

type Row = { id: string; nome: string; role: string; isMe: boolean } & TaskSummary;

const SORT_LABEL: Record<SortKey, string> = {
  rate: "Conclusão",
  overdue: "Atrasadas",
  pending: "Pendentes",
  completed: "Concluídas",
  total: "Atividades",
  nome: "Nome",
};
/** Sentido que faz sentido primeiro: menor conclusão, mais atrasadas, A a Z. */
const firstDir = (k: SortKey) => (k === "nome" || k === "rate" ? "asc" : "desc");
const RATE_TONE = { none: "default", good: "success", attention: "warning", bad: "danger" } as const;

/** Convite pronto para quem ainda não registrou nada. */
function nudgeUrl(nome: string): string {
  const first = nome.trim().split(/\s+/)[0] || "";
  return whatsappShareUrl(
    `Oi${first ? `, ${first}` : ""}! Coloca as suas atividades da semana no Coffe Planner? É rapidinho: ${window.location.origin}/inicio`
  );
}

export default function Equipe() {
  const navigate = useNavigate();
  const dir = useDirectory();
  const { me, isAdmin, isManager, monitoredIds, failed } = dir;
  const people = useMemo(() => teamOf(dir), [dir]);
  // Não deu para saber quem é da equipe: melhor dizer isso do que mostrar "1 pessoa".
  const noPeople = Boolean(failed) && people.length === 0;
  const org = useOrgContext();
  const company = org.context?.organization ?? null;
  // Empresa que paga mensalidade (não é cortesia): mostra o custo ao cadastrar.
  const pagaMensalidade = Boolean(company && !(company.plano === "cliente" && !company.temAssinatura));
  const [novoOpen, setNovoOpen] = useState(false);
  // Configurações → Plano manda para cá com ?novo=1: abre o cadastro direto.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (params.get("novo") !== "1" || !me) return;
    if (isAdmin || isManager) setNovoOpen(true);
    const next = new URLSearchParams(params);
    next.delete("novo");
    setParams(next, { replace: true });
  }, [params, setParams, me, isAdmin, isManager]);
  const [toggling, setToggling] = useState<string | null>(null);
  const monitored = useMemo(() => new Set(monitoredIds), [monitoredIds]);
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const [tasks, setTasks] = useState<AtividadeRow[]>([]);
  const [loading, setLoading] = useState(true);
  /** De qual busca são as atividades em `tasks`. */
  const [loadedKey, setLoadedKey] = useState("");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("rate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const today = useToday();
  const from = addDaysIso(today, -(days - 1));
  const allowed = isAdmin || isManager;
  const peopleKey = people.map((p) => p.id).join(",");

  const key = [peopleKey, from, today].join("|");
  // Sem os dados deste período, todo mundo pareceria "sem atividades".
  const blank = noPeople || (!loading && loadedKey !== key);

  // Só a resposta da busca mais recente vale.
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    if (!peopleKey) return;
    const req = ++reqRef.current;
    try {
      const data = await fetchTasks({ userIds: peopleKey.split(","), from, to: today });
      if (req !== reqRef.current) return;
      setTasks(data);
      setLoadedKey(key);
      setError("");
    } catch {
      if (req === reqRef.current) setError("Não foi possível carregar os indicadores da equipe.");
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [peopleKey, from, today, key]);

  useEffect(() => {
    if (!allowed) return;
    setLoading(true);
    void load();
  }, [load, allowed]);
  useAutoReload(load, allowed);

  const rows = useMemo<Row[]>(() => {
    const byUser = new Map<string, AtividadeRow[]>();
    for (const t of tasks) {
      const k = t.user_id || "";
      if (!byUser.has(k)) byUser.set(k, []);
      byUser.get(k)!.push(t);
    }
    return people.map((p) => ({
      id: p.id,
      nome: p.nome,
      role: p.role,
      isMe: p.id === me?.id,
      ...summarizeTasks(byUser.get(p.id) || [], today),
    }));
  }, [people, tasks, me?.id, today]);

  const visible = useMemo(() => {
    const term = normalizeText(q.trim());
    const list = term ? rows.filter((r) => normalizeText(r.nome).includes(term)) : rows;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      // Quem não tem atividades não tem conclusão: fica no fim nos dois sentidos.
      if (sortKey === "rate" && !a.total !== !b.total) return a.total ? -1 : 1;
      const c =
        sortKey === "nome"
          ? a.nome.localeCompare(b.nome, "pt-BR")
          : a[sortKey] - b[sortKey];
      return (c || a.nome.localeCompare(b.nome, "pt-BR")) * dir;
    });
  }, [rows, q, sortKey, sortDir]);

  const totals = useMemo(() => summarizeTasks(tasks, today), [tasks, today]);
  const idle = rows.filter((r) => r.total === 0).length;
  const lateUrl = (who: string) =>
    `/tarefas?resp=${who}&periodo=personalizado&de=${from}&ate=${today}&status=atrasadas`;

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir(firstDir(k));
    }
  }

  /** Admin: liga/desliga a pessoa da lista lateral (vira "gestor de" quem acompanha). */
  async function toggleMonitor(personId: string) {
    if (!me || toggling) return;
    setToggling(personId);
    const on = monitored.has(personId);
    const { error: err } = on
      ? await supabase.from("user_managers").delete().eq("manager_id", me.id).eq("user_id", personId)
      : await supabase.from("user_managers").insert({ manager_id: me.id, user_id: personId });
    setToggling(null);
    if (err) {
      toast.error(rpcErrorMessage(err, "Não foi possível mudar. Tente de novo."));
      return;
    }
    toast.success(on ? "Saiu da sua lista" : "Entrou na sua lista");
    requestDirectoryRefresh();
  }

  function exportCsv() {
    const header = ["Pessoa", "Cargo", "Atividades", "Concluídas", "Pendentes", "Atrasadas", "Conclusão (%)"];
    const body = visible.map((r) => [r.nome, roleLabel(r.role), r.total, r.completed, r.pending, r.overdue, r.total ? r.rate : ""]);
    downloadCsv(`equipe-${from}-a-${today}.csv`, toCsv(header, body));
    toast.success("Planilha exportada");
  }

  if (me && !allowed) {
    return (
      <AppShell crumbs={["Equipe"]}>
        <EmptyState
          icon={<UsersRound />}
          title="Disponível para gestores"
          description="Esta tela mostra os indicadores de cada pessoa da equipe. Peça ao administrador para vincular sua equipe ao seu usuário."
          action={
            <Link to="/inicio" className="text-sm font-medium text-primary hover:underline">
              Voltar ao início
            </Link>
          }
          className="py-20"
        />
      </AppShell>
    );
  }

  return (
    <AppShell crumbs={[{ label: "Principal", to: "/inicio" }, "Equipe"]}>
      <PageHeader
        title="Equipe"
        description={`Indicadores de ${people.length || "…"} pessoa${people.length === 1 ? "" : "s"} entre ${formatDateBR(from)} e ${formatDateBR(today)}.`}
        actions={
          <>
            <div role="tablist" aria-label="Período" className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
              {RANGES.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={days === d}
                  onClick={() => setDays(d)}
                  className={`h-7 rounded px-3 text-[13px] font-medium transition-colors ${
                    days === d ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {d} dias
                </button>
              ))}
            </div>
            <ActionButton onClick={exportCsv} disabled={loading || blank || visible.length === 0} icon={<Download aria-hidden />}>
              Exportar
            </ActionButton>
            {isAdmin ? (
              <ActionButton onClick={() => navigate("/configuracoes?aba=empresa")} icon={<Link2 aria-hidden />}>
                Convidar por link
              </ActionButton>
            ) : null}
            <ActionButton variant="primary" onClick={() => setNovoOpen(true)} icon={<UserPlus aria-hidden />}>
              Cadastrar colaborador
            </ActionButton>
          </>
        }
      />

      <div className={`grid grid-cols-2 gap-3 lg:grid-cols-4 ${blank ? "hidden" : ""}`}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px]" />)
        ) : (
          <>
            <StatTile label="Pessoas" value={people.length} hint={`${people.length - idle} com atividades no período`} icon={<UsersRound />} />
            <StatTile
              label="Conclusão"
              value={`${totals.rate}%`}
              hint={`${totals.completed} de ${totals.total} atividades`}
              icon={<Gauge />}
              tone={RATE_TONE[rateLevel(totals.rate, totals.total)]}
            />
            <StatTile
              label="Atrasadas"
              value={totals.overdue}
              hint={`Pendentes dos últimos ${days} dias`}
              icon={<AlarmClock />}
              tone={totals.overdue ? "warning" : "default"}
              to={totals.overdue ? lateUrl("equipe") : undefined}
            />
            <StatTile label="Sem atividades" value={idle} hint="Pessoas sem nada registrado no período" icon={<UserX />} tone={idle ? "warning" : "default"} />
          </>
        )}
      </div>

      {noPeople ? (
        <LoadError message="Não foi possível carregar a sua equipe." onRetry={requestDirectoryRefresh} />
      ) : error ? (
        <LoadError message={error} onRetry={load} />
      ) : null}

      <div className={`overflow-hidden rounded-lg border border-border bg-card ${blank ? "hidden" : ""}`}>
        <div className="flex items-center gap-2 border-b border-border p-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar"
              aria-label="Filtrar pessoas"
              className={`${inputClass} h-8 pl-8 text-[13px]`}
            />
          </div>
          <select
            aria-label="Ordenar por"
            value={sortKey}
            onChange={(e) => {
              const k = e.target.value as SortKey;
              setSortKey(k);
              setSortDir(firstDir(k));
            }}
            className={`${inputClass} h-8 w-auto px-2 text-[13px] lg:hidden`}
          >
            {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => (
              <option key={k} value={k}>
                {SORT_LABEL[k]}
              </option>
            ))}
          </select>
          <span className="ml-auto hidden text-xs text-muted-foreground lg:inline">
            {isAdmin ? "Use o olho para escolher quem aparece na sua lista lateral." : "Clique numa pessoa para abrir a agenda dela."}
          </span>
        </div>

        {loading ? (
          <SkeletonRows rows={6} className="p-4" />
        ) : visible.length === 0 ? (
          <EmptyState icon={<UsersRound />} title="Ninguém encontrado" description="Ajuste o filtro de nomes." />
        ) : (
          <>
          {/* Celular e tablet: uma linha por pessoa */}
          <ul className="divide-y divide-border lg:hidden">
            {visible.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-3">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground"
                  aria-hidden
                >
                  {initials(r.nome)}
                </span>
                <div className="min-w-0 flex-1">
                  <Link to={`/user/${r.id}`} className="block truncate text-sm font-medium hover:underline">
                    {r.nome}
                    {r.isMe ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(você)</span> : null}
                  </Link>
                  <p className="truncate text-xs text-muted-foreground">{roleLabel(r.role)}</p>
                  {r.overdue ? (
                    <Link to={lateUrl(r.isMe ? "eu" : r.id)} className="mt-0.5 inline-block text-xs font-medium text-amber-700 hover:underline dark:text-amber-400">
                      {r.overdue} atrasada{r.overdue === 1 ? "" : "s"}
                    </Link>
                  ) : null}
                  {r.total === 0 && !r.isMe ? <NudgeLink nome={r.nome} /> : null}
                </div>
                {r.total ? (
                  <div className="w-20 shrink-0 text-right">
                    <p className={`text-sm font-semibold tabular-nums ${kpiRateColor(r.rate, r.total)}`}>{r.rate}%</p>
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted">
                      <div className={`h-full rounded-full ${rateBarColor(r.rate, r.total)}`} style={{ width: `${r.rate}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                      {r.completed} de {r.total}
                    </p>
                  </div>
                ) : (
                  <span className="shrink-0 text-xs text-muted-foreground">Sem atividades</span>
                )}
                {isAdmin && !r.isMe ? (
                  <MonitorButton row={r} on={monitored.has(r.id)} busy={toggling === r.id} onClick={() => void toggleMonitor(r.id)} />
                ) : null}
              </li>
            ))}
          </ul>

          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <Th label="Pessoa" k="nome" {...{ sortKey, sortDir }} onSort={toggleSort} />
                  <Th label="Atividades" k="total" {...{ sortKey, sortDir }} onSort={toggleSort} align="right" />
                  <Th label="Concluídas" k="completed" {...{ sortKey, sortDir }} onSort={toggleSort} align="right" />
                  <Th label="Pendentes" k="pending" {...{ sortKey, sortDir }} onSort={toggleSort} align="right" />
                  <Th label="Atrasadas" k="overdue" {...{ sortKey, sortDir }} onSort={toggleSort} align="right" />
                  <Th label="Conclusão" k="rate" {...{ sortKey, sortDir }} onSort={toggleSort} className="w-48" />
                  {isAdmin ? (
                    <th className="w-24 px-3 py-2.5 text-center font-medium">Na lista</th>
                  ) : null}
                  <th className="w-10 px-3 py-2.5">
                    <span className="sr-only">Abrir</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visible.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => navigate(`/user/${r.id}`)}
                    className="group cursor-pointer transition-colors hover:bg-muted/40"
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
                          {initials(r.nome)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/user/${r.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="block truncate font-medium hover:underline"
                          >
                            {r.nome}
                            {r.isMe ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(você)</span> : null}
                          </Link>
                          <div className="truncate text-xs text-muted-foreground">{roleLabel(r.role)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.total}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.completed}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.pending}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {r.overdue ? (
                        <Link
                          to={lateUrl(r.isMe ? "eu" : r.id)}
                          onClick={(e) => e.stopPropagation()}
                          title={`Ver as atrasadas de ${r.nome}`}
                          className="font-medium text-amber-700 underline-offset-2 hover:underline dark:text-amber-400"
                        >
                          {r.overdue}
                        </Link>
                      ) : (
                        0
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.total ? (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full ${rateBarColor(r.rate, r.total)}`}
                              style={{ width: `${r.rate}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs tabular-nums">{r.rate}%</span>
                        </div>
                      ) : (
                        <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                          Sem atividades
                          {r.isMe ? null : <NudgeLink nome={r.nome} />}
                        </span>
                      )}
                    </td>
                    {isAdmin ? (
                      <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                        {r.isMe ? null : (
                          <MonitorButton row={r} on={monitored.has(r.id)} busy={toggling === r.id} onClick={() => void toggleMonitor(r.id)} />
                        )}
                      </td>
                    ) : null}
                    <td className="px-3 py-2.5 text-muted-foreground">
                      <ChevronRight className="h-4 w-4 opacity-0 transition group-hover:opacity-100" aria-hidden />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {allowed && people.length > 0 ? <TeamGoalsCard people={people} today={today} /> : null}

      <NovoColaboradorModal
        open={novoOpen}
        onClose={() => setNovoOpen(false)}
        myRole={me?.role ?? ""}
        pessoasNaEmpresa={people.length}
        mostrarCusto={isAdmin && pagaMensalidade}
      />
    </AppShell>
  );
}

function NudgeLink({ nome }: { nome: string }) {
  return (
    <a
      href={nudgeUrl(nome)}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
    >
      <MessageCircle className="h-3.5 w-3.5" aria-hidden />
      Chamar no WhatsApp
    </a>
  );
}

/** Olho: põe ou tira a pessoa da lista lateral do admin. */
function MonitorButton({ row, on, busy, onClick }: { row: Row; on: boolean; busy: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-pressed={on}
      aria-label={`Acompanhar ${row.nome} na sua lista`}
      title={on ? "Na sua lista lateral: clique para tirar" : "Fora da sua lista: clique para acompanhar"}
      className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-50 lg:h-7 lg:w-7 ${
        on ? "bg-primary/10 text-primary hover:bg-primary/15" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      {on ? <Eye className="h-4 w-4" aria-hidden /> : <EyeOff className="h-4 w-4" aria-hidden />}
    </button>
  );
}

function Th({
  label,
  k,
  sortKey,
  sortDir,
  onSort,
  align = "left",
  className = "",
}: {
  label: string;
  k: SortKey;
  sortKey: SortKey;
  sortDir: "asc" | "desc";
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}) {
  const active = sortKey === k;
  return (
    <th
      className={`px-3 py-2.5 font-medium ${align === "right" ? "text-right" : ""} ${className}`}
      aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
    >
      <button type="button" onClick={() => onSort(k)} className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`}>
        {label}
        {active ? sortDir === "asc" ? <ArrowUp className="h-3 w-3" aria-hidden /> : <ArrowDown className="h-3 w-3" aria-hidden /> : null}
      </button>
    </th>
  );
}
