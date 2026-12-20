import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Building2, CalendarPlus, PauseCircle, PlayCircle, RefreshCw, Search, Star } from "lucide-react";
import { StatTile } from "@/components/ui/Card";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { confirmAction, type ConfirmRequest } from "@/lib/uiStore";
import {
  listPlatformOrganizations,
  planLabel,
  updatePlatformOrganization,
  useOrgContext,
  type OrganizationPlan,
  type OrganizationStatus,
  type PlatformOrganization,
} from "@/lib/organization";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

function daysAgo(iso: string | null): string {
  if (!iso) return "Nunca";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "Hoje";
  if (days === 1) return "Ontem";
  return `Há ${days} dias`;
}

function normalize(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Painel da plataforma: todas as empresas clientes (só para o dono da plataforma). */
export function OrganizationsPanel() {
  const org = useOrgContext();
  const myOrgId = org.context?.organization?.id ?? null;
  const [rows, setRows] = useState<PlatformOrganization[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listPlatformOrganizations());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar as empresas.");
      setRows([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const stats = useMemo(() => {
    const list = rows ?? [];
    return {
      total: list.length,
      teste: list.filter((r) => r.plano === "teste" && r.status === "ativa").length,
      clientes: list.filter((r) => r.plano === "cliente" && r.status === "ativa").length,
      suspensas: list.filter((r) => r.status === "suspensa").length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    const list = rows ?? [];
    if (!q) return list;
    return list.filter((r) =>
      normalize(`${r.nome} ${r.adminNome ?? ""} ${r.adminEmail ?? ""}`).includes(q)
    );
  }, [rows, query]);

  const act = async (
    target: PlatformOrganization,
    patch: { status?: OrganizationStatus; plano?: OrganizationPlan; trialDias?: number },
    done: string,
    confirm?: ConfirmRequest
  ) => {
    if (confirm && !(await confirmAction(confirm))) return;
    setBusyId(target.id);
    try {
      await updatePlatformOrganization(target.id, patch);
      toast.success(done);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível atualizar a empresa.");
    } finally {
      setBusyId(null);
    }
  };

  const btn =
    "inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[12px] font-medium hover:bg-muted disabled:opacity-50";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Empresas" value={rows ? stats.total : "…"} icon={<Building2 className="h-4 w-4" aria-hidden />} />
        <StatTile label="Em teste" value={rows ? stats.teste : "…"} hint="Ativas no teste grátis" />
        <StatTile label="Clientes" value={rows ? stats.clientes : "…"} tone="success" hint="Marcadas como clientes" />
        <StatTile
          label="Suspensas"
          value={rows ? stats.suspensas : "…"}
          tone={stats.suspensas > 0 ? "warning" : "default"}
          hint="Sem acesso ao sistema"
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar empresa ou administrador"
              aria-label="Buscar empresa"
              className="h-8 w-full rounded-md border border-input bg-background pl-8 pr-3 text-[13px] outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <ActionButton icon={<RefreshCw aria-hidden />} onClick={() => void load()}>
            Atualizar
          </ActionButton>
        </div>

        {rows === null ? (
          <div className="p-3">
            <SkeletonRows rows={4} />
          </div>
        ) : error ? (
          <p className="p-4 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {query ? "Nenhuma empresa encontrada." : "Nenhuma empresa ainda."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Empresa</th>
                  <th className="px-3 py-2 font-medium">Plano</th>
                  <th className="px-3 py-2 font-medium">Pessoas</th>
                  <th className="px-3 py-2 font-medium">Último uso</th>
                  <th className="px-3 py-2 font-medium">Criada em</th>
                  <th className="px-3 py-2 font-medium">Situação</th>
                  <th className="px-3 py-2 text-right font-medium">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((r) => {
                  const mine = r.id === myOrgId;
                  const busy = busyId === r.id;
                  return (
                    <tr key={r.id} className={r.status === "suspensa" ? "bg-amber-500/5" : undefined}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium">
                          {r.nome}
                          {mine ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(sua)</span> : null}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {r.adminNome || r.adminEmail ? `${r.adminNome ?? ""}${r.adminEmail ? ` · ${r.adminEmail}` : ""}` : "Sem administrador"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-[13px]">{planLabel(r)}</td>
                      <td className="px-3 py-2.5 tabular-nums">
                        {r.membros}
                        {r.pendentes > 0 ? (
                          <span className="ml-1 text-xs text-amber-700 dark:text-amber-400">+{r.pendentes} aguardando</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-[13px] text-muted-foreground">{daysAgo(r.ultimoUso)}</td>
                      <td className="px-3 py-2.5 text-[13px] tabular-nums text-muted-foreground">{formatDate(r.createdAt)}</td>
                      <td className="px-3 py-2.5">
                        {r.status === "suspensa" ? (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                            Suspensa
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                            Ativa
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex justify-end gap-1.5">
                          {r.plano === "teste" ? (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                className={btn}
                                onClick={() => void act(r, { trialDias: 14 }, `Teste da ${r.nome} estendido em 14 dias.`)}
                                title="Estender o teste grátis em 14 dias"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" aria-hidden /> +14 dias
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                className={btn}
                                onClick={() =>
                                  void act(r, { plano: "cliente" }, `${r.nome} agora é cliente.`, {
                                    title: `Marcar ${r.nome} como cliente?`,
                                    description: "O aviso de teste grátis some para a empresa.",
                                    confirmLabel: "Marcar como cliente",
                                  })
                                }
                              >
                                <Star className="h-3.5 w-3.5" aria-hidden /> Virou cliente
                              </button>
                            </>
                          ) : null}
                          {r.status === "ativa" ? (
                            mine ? null : (
                              <button
                                type="button"
                                disabled={busy}
                                className={`${btn} text-red-600 hover:bg-red-500/10 dark:text-red-400`}
                                onClick={() =>
                                  void act(r, { status: "suspensa" }, `${r.nome} suspensa.`, {
                                    title: `Suspender ${r.nome}?`,
                                    description:
                                      "Ninguém da empresa consegue abrir o sistema até você reativar. Os dados ficam guardados.",
                                    confirmLabel: "Suspender",
                                    tone: "danger",
                                  })
                                }
                              >
                                <PauseCircle className="h-3.5 w-3.5" aria-hidden /> Suspender
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              className={btn}
                              onClick={() => void act(r, { status: "ativa" }, `${r.nome} reativada.`)}
                            >
                              <PlayCircle className="h-3.5 w-3.5" aria-hidden /> Reativar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
