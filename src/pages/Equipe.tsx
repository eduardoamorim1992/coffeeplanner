import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { AlarmClock, ArrowDown, ArrowUp, ChevronRight, Download, Eye, EyeOff, Gauge, Link2, Search, UserPlus, UserX, UsersRound } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState, StatTile } from "@/components/ui/Card";
import { Skeleton, SkeletonRows } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { inputClass } from "@/components/ui/Modal";
import { addDaysIso, downloadCsv, fetchTasks, formatDateBR, onTasksChanged, summarizeTasks, toCsv, todayIso, type TaskSummary } from "@/lib/tasks";
import { initials, requestDirectoryRefresh, roleLabel, useDirectory } from "@/lib/teamDirectory";
import { supabase } from "@/lib/supabase";
import { rpcErrorMessage, useOrgContext } from "@/lib/organization";
import { NovoColaboradorModal } from "@/components/team/NovoColaboradorModal";
import type { AtividadeRow } from "@/types/db";

const RANGES = [7, 30, 90] as const;
type SortKey = "nome" | "total" | "completed" | "pending" | "overdue" | "rate";

type Row = { id: string; nome: string; role: string; isMe: boolean } & TaskSummary;

export default function Equipe() {
  const navigate = useNavigate();
  const { me, people, isAdmin, isManager, monitoredIds } = useDirectory();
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
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("rate");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const today = todayIso();
  const from = addDaysIso(today, -(days - 1));
  const allowed = isAdmin || isManager;
  const peopleKey = people.map((p) => p.id).join(",");

  // Só a resposta da busca mais recente vale.
  const reqRef = useRef(0);

  const load = useCallback(async () => {
    if (!peopleKey) return;
    const req = ++reqRef.current;
    try {
      const data = await fetchTasks({ userIds: peopleKey.split(","), from, to: today });
      if (req !== reqRef.current) return;
      setTasks(data);
      setError("");
    } catch {
      if (req === reqRef.current) setError("Não foi possível carregar os indicadores da equipe.");
    } finally {
      if (req === reqRef.current) setLoading(false);
    }
  }, [peopleKey, from, today]);

  useEffect(() => {
    if (!allowed) return;
    setLoading(true);
    void load();
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void load(), 300);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, [load, allowed]);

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
    const term = q.trim().toLowerCase();
    const list = term ? rows.filter((r) => r.nome.toLowerCase().includes(term)) : rows;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const c =
        sortKey === "nome"
          ? a.nome.localeCompare(b.nome, "pt-BR")
          : sortKey === "rate"
            ? // Quem não tem atividades vai para o fim.
              (a.total ? a.rate : 101) - (b.total ? b.rate : 101)
            : a[sortKey] - b[sortKey];
      return (c || a.nome.localeCompare(b.nome, "pt-BR")) * dir;
    });
  }, [rows, q, sortKey, sortDir]);

  const totals = useMemo(() => summarizeTasks(tasks, today), [tasks, today]);
  const idle = rows.filter((r) => r.total === 0).length;

  function toggleSort(k: SortKey) {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir(k === "nome" || k === "rate" ? "asc" : "desc");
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
            <ActionButton onClick={exportCsv} disabled={loading || visible.length === 0} icon={<Download aria-hidden />}>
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

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[92px]" />)
        ) : (
          <>
            <StatTile label="Pessoas" value={people.length} hint={`${people.length - idle} com atividades no período`} icon={<UsersRound />} />
            <StatTile
              label="Conclusão geral"
              value={`${totals.rate}%`}
              hint={`${totals.completed} de ${totals.total} atividades`}
              icon={<Gauge />}
              tone={totals.total ? (totals.rate >= 70 ? "success" : totals.rate < 40 ? "danger" : "default") : "default"}
            />
            <StatTile label="Atrasadas" value={totals.overdue} hint="Pendentes de dias anteriores" icon={<AlarmClock />} tone={totals.overdue ? "warning" : "default"} />
            <StatTile label="Sem atividades" value={idle} hint="Pessoas sem nada registrado no período" icon={<UserX />} tone={idle ? "warning" : "default"} />
          </>
        )}
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-medium underline underline-offset-2">
            Tentar de novo
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border p-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filtrar pessoas"
              aria-label="Filtrar pessoas"
              className={`${inputClass} h-8 pl-8 text-[13px]`}
            />
          </div>
          <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
            {isAdmin ? "Use o olho para escolher quem aparece na sua lista lateral." : "Clique numa pessoa para abrir a agenda dela."}
          </span>
        </div>

        {loading ? (
          <SkeletonRows rows={6} className="p-4" />
        ) : visible.length === 0 ? (
          <EmptyState icon={<UsersRound />} title="Ninguém encontrado" description="Ajuste o filtro de nomes." />
        ) : (
          <div className="overflow-x-auto">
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
                    <td className={`px-3 py-2.5 text-right tabular-nums ${r.overdue ? "font-medium text-amber-600 dark:text-amber-400" : ""}`}>{r.overdue}</td>
                    <td className="px-3 py-2.5">
                      {r.total ? (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <div
                              className={`h-full rounded-full ${r.rate >= 70 ? "bg-emerald-500" : r.rate >= 40 ? "bg-amber-500" : "bg-red-500"}`}
                              style={{ width: `${r.rate}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-xs tabular-nums">{r.rate}%</span>
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">Sem atividades</span>
                      )}
                    </td>
                    {isAdmin ? (
                      <td className="px-3 py-2.5 text-center" onClick={(e) => e.stopPropagation()}>
                        {r.isMe ? null : (
                          <button
                            type="button"
                            onClick={() => void toggleMonitor(r.id)}
                            disabled={toggling === r.id}
                            aria-pressed={monitored.has(r.id)}
                            aria-label={monitored.has(r.id) ? `Tirar ${r.nome} da sua lista` : `Colocar ${r.nome} na sua lista`}
                            title={monitored.has(r.id) ? "Na sua lista lateral: clique para tirar" : "Fora da sua lista: clique para acompanhar"}
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors disabled:opacity-50 ${
                              monitored.has(r.id)
                                ? "bg-primary/10 text-primary hover:bg-primary/15"
                                : "text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            {monitored.has(r.id) ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                          </button>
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
        )}
      </div>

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
