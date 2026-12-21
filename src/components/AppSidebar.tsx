import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Home,
  Keyboard,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Search,
  Settings,
  Share2,
  Sparkles,
  Users,
  UsersRound,
  X,
  type LucideIcon,
  Link2,
} from "lucide-react";
import { MANAGER_ROLES, initials, onDirectoryRefresh, roleLabel, setDirectory } from "@/lib/teamDirectory";
import { fetchApprovedShareTargetIds } from "@/lib/activityShares";
import { addDaysIso, onTasksChanged, todayIso } from "@/lib/tasks";
import { setShortcutsOpen } from "@/lib/uiStore";
import { planLabel, temCobrancaManual, trialDaysLeft, useOrgContext } from "@/lib/organization";
import type { User as AuthUser } from "@supabase/supabase-js";
import type { UserRow } from "@/types/db";

// Hierarquia de cargos — cima = maior nível, baixo = menor nível
const ROLE_HIERARCHY = [
  "admin",
  "diretor",
  "gerente",
  "supervisor",
  "coordenador",
  "analista",
  "assistente",
];

function sortUsersByHierarchy<T extends { nome?: string; role?: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    const roleA = String(a.role || "").toLowerCase().trim();
    const roleB = String(b.role || "").toLowerCase().trim();
    const idxA = ROLE_HIERARCHY.indexOf(roleA);
    const idxB = ROLE_HIERARCHY.indexOf(roleB);
    const posA = idxA === -1 ? 999 : idxA;
    const posB = idxB === -1 ? 999 : idxB;
    if (posA !== posB) return posA - posB;
    return (a.nome || "").localeCompare(b.nome || "");
  });
}

// 🔥 HOOK AUTH
function useAuthUser() {
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  return { user };
}

export default function AppSidebar() {
  const navigate = useNavigate();
  const orgState = useOrgContext();
  const company = orgState.context?.organization ?? null;
  // Só empresa com cobrança manual usa o controle antigo de "Datas de cadastro".
  const cobrancaManual = temCobrancaManual(company);
  // Aviso do teste grátis só para quem decide (admin da empresa).
  const trialDays = orgState.context?.role === "admin" ? trialDaysLeft(company) : null;
  const location = useLocation();

  const { user } = useAuthUser();

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("sidebar:collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [users, setUsers] = useState<UserRow[]>([]);
  // Quem o usuário acompanha (gestor de quem) e, para o admin, quem aparece
  // na lista "Pessoas" (só quem ele acompanha + quem compartilhou com ele).
  const [monitoredIds, setMonitoredIds] = useState<string[]>([]);
  const [sidebarScope, setSidebarScope] = useState<Set<string> | null>(null);
  const [pendingTotals, setPendingTotals] = useState<Record<string, number>>({});
  const [me, setMe] = useState<UserRow | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [pendingShareCount, setPendingShareCount] = useState(0);
  const [overdueCount, setOverdueCount] = useState(0);
  const [filter, setFilter] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const myRole = String(me?.role || "").toLowerCase().trim();
  const isAdmin = myRole === "admin";
  const isManager = MANAGER_ROLES.includes(myRole);

  const teammates = useMemo(
    () => sortUsersByHierarchy(users.filter((u) => u.id !== me?.id && (!sidebarScope || sidebarScope.has(u.id)))),
    [users, me?.id, sidebarScope]
  );
  const teammatesRef = useRef<UserRow[]>([]);
  teammatesRef.current = teammates;
  const teammatesKey = teammates.map((u) => u.id).join(",");
  const visibleTeammates = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? teammates.filter((u) => u.nome.toLowerCase().includes(q)) : teammates;
  }, [teammates, filter]);

  useEffect(() => {
    try {
      localStorage.setItem("sidebar:collapsed", collapsed ? "1" : "0");
    } catch {
      /* ignora */
    }
  }, [collapsed]);

  // Publica a lista para a busca rápida (Ctrl+K).
  useEffect(() => {
    setDirectory({
      me: me ? { id: me.id, nome: me.nome, role: me.role } : null,
      people: users.map((u) => ({ id: u.id, nome: u.nome, role: u.role })),
      isAdmin,
      isManager,
      monitoredIds,
    });
  }, [users, me, isAdmin, isManager, monitoredIds]);

  // Fecha o menu do perfil ao clicar fora.
  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!profileRef.current?.contains(e.target as Node)) setProfileOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [profileOpen]);

  // Fecha o menu do celular ao trocar de página.
  useEffect(() => {
    setIsMobileOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login");
  };

  // 🔥 CARREGAR USUÁRIOS COM PERMISSÃO
  async function loadUsers() {
    if (!user) return;

    const { data: meData } = await supabase
      .from("users")
      .select("*")
      .eq("email", user.email)
      .single();

    if (!meData) return;

    setMe(meData);

    const role = String(meData.role || "").toLowerCase().trim();

    const sharedIds = await fetchApprovedShareTargetIds(meData.id);

    const { count: pendingIn, error: pendingErr } = await supabase
      .from("activity_share_requests")
      .select("*", { count: "exact", head: true })
      .eq("target_id", meData.id)
      .eq("status", "pending");
    setPendingShareCount(!pendingErr ? (pendingIn ?? 0) : 0);

    if (role === "admin") {
      // Admin → todos para a busca, a tela Equipe e as datas de cadastro;
      // na lista lateral, só quem ele acompanha + quem compartilhou com ele.
      const [{ data }, { data: relations }] = await Promise.all([
        supabase.from("users").select("id, nome, role, created_at, ultimo_pagamento").order("nome"),
        supabase.from("user_managers").select("user_id").eq("manager_id", meData.id),
      ]);
      const monitored = [...new Set((relations ?? []).map((r) => r.user_id as string))];
      setMonitoredIds(monitored);
      setSidebarScope(new Set([...monitored, ...sharedIds]));
      setUsers(data || []);
    } else if (MANAGER_ROLES.includes(role)) {
      // Gestor → equipe + quem autorizou
      const { data: relations } = await supabase
        .from("user_managers")
        .select("user_id")
        .eq("manager_id", meData.id);

      const team = (relations ?? []).map((r) => r.user_id as string);
      const ids = [...new Set([meData.id, ...team, ...sharedIds])];

      const { data } = await supabase.from("users").select("id, nome, role").in("id", ids).order("nome");
      setMonitoredIds(team);
      setSidebarScope(null);
      setUsers(data || []);
    } else {
      setMonitoredIds([]);
      setSidebarScope(null);
      // Demais → só a própria conta + quem autorizou ver atividades
      const ids = [...new Set([meData.id, ...sharedIds])];
      if (ids.length <= 1) {
        setUsers([meData]);
      } else {
        const { data } = await supabase.from("users").select("id, nome, role").in("id", ids).order("nome");
        setUsers(data ?? [meData]);
      }
    }
  }

  // Pendências por pessoa (número ao lado do nome)
  async function calculateTotals() {
    // Aba em segundo plano: não consulta (economiza banco com muitos usuários).
    if (typeof document !== "undefined" && document.hidden) return;

    // Só quem aparece na lista lateral.
    const results = await Promise.all(
      teammatesRef.current.map(async (u) => {
        const { count } = await supabase
          .from("atividades")
          .select("id", { count: "exact", head: true })
          .eq("user_id", u.id)
          .eq("completed", false);
        return [u.id, count || 0] as const;
      })
    );

    setPendingTotals(Object.fromEntries(results));
  }

  useEffect(() => {
    if (user) loadUsers();
    // Recarrega quando outra tela muda quem a pessoa acompanha.
    return onDirectoryRefresh(() => {
      if (user) void loadUsers();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    if (teammatesKey) {
      calculateTotals();

      // A cada 60 s e logo que a aba volta a ficar visível.
      const interval = setInterval(() => {
        calculateTotals();
      }, 60_000);
      const onVisible = () => {
        if (!document.hidden) calculateTotals();
      };
      document.addEventListener("visibilitychange", onVisible);

      return () => {
        clearInterval(interval);
        document.removeEventListener("visibilitychange", onVisible);
      };
    }
  }, [teammatesKey, location.pathname]);

  // Atualiza os números por pessoa quando alguma atividade muda.
  useEffect(() => {
    if (!teammatesKey) return;
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void calculateTotals(), 800);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, [teammatesKey]);

  // Minhas atividades atrasadas (aviso no item Início).
  useEffect(() => {
    if (!me?.id) return;
    let alive = true;
    const load = async () => {
      if (document.hidden) return;
      const today = todayIso();
      const { count, error } = await supabase
        .from("atividades")
        .select("id", { count: "exact", head: true })
        .eq("user_id", me.id)
        .eq("completed", false)
        .lt("data", today)
        .gte("data", addDaysIso(today, -90));
      if (alive && !error) setOverdueCount(count ?? 0);
    };
    void load();
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void load(), 400);
    });
    const onVisible = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      off();
      window.clearTimeout(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [me?.id]);

  const go = (path: string) => {
    navigate(path);
    setIsMobileOpen(false);
  };

  const myAgendaPath = me ? `/user/${me.id}` : "";

  function NavItem({
    icon: Icon,
    label,
    path,
    onClick,
    badge,
    badgeTone = "primary",
    badgeLabel = "pendentes",
    active,
  }: {
    icon: LucideIcon;
    label: string;
    path?: string;
    onClick?: () => void;
    badge?: number;
    badgeTone?: "primary" | "warning";
    badgeLabel?: string;
    active?: boolean;
  }) {
    const isActive = active ?? (path ? location.pathname === path : false);
    return (
      <button
        type="button"
        onClick={onClick ?? (() => path && go(path))}
        title={collapsed ? label : undefined}
        aria-current={isActive ? "page" : undefined}
        className={`relative flex w-full items-center rounded-md text-[13px] transition-colors ${
          collapsed ? "h-9 justify-center" : "h-8 gap-2.5 px-2.5"
        } ${
          isActive
            ? "bg-sidebar-accent font-medium text-sidebar-foreground"
            : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
        }`}
      >
        {isActive && !collapsed ? (
          <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" aria-hidden />
        ) : null}
        <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-primary" : ""}`} aria-hidden />
        {!collapsed ? <span className="truncate">{label}</span> : null}
        {badge && badge > 0 ? (
          collapsed ? (
            <span
              className={`absolute right-1 top-1 h-2 w-2 rounded-full ${badgeTone === "warning" ? "bg-amber-500" : "bg-primary"}`}
              aria-label={`${badge} ${badgeLabel}`}
            />
          ) : (
            <span
              className={`ml-auto rounded px-1.5 text-[11px] font-medium tabular-nums ${
                badgeTone === "warning" ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-primary/15 text-primary"
              }`}
              title={`${badge} ${badgeLabel}`}
            >
              {badge > 99 ? "99+" : badge}
            </span>
          )
        ) : null}
      </button>
    );
  }

  function SectionLabel({ children, extra }: { children: string; extra?: React.ReactNode }) {
    if (collapsed) return <div className="mx-auto my-2 h-px w-6 bg-sidebar-border" aria-hidden />;
    return (
      <div className="flex items-center justify-between px-2.5 pb-1 pt-4 text-[11px] font-medium text-muted-foreground/80">
        <span>{children}</span>
        {extra}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        aria-label="Abrir menu"
        onClick={() => setIsMobileOpen(true)}
        className="fixed z-50 flex h-9 w-9 items-center justify-center rounded-md border border-border bg-background text-foreground md:hidden"
        style={{
          top: "max(0.6rem, calc(env(safe-area-inset-top, 0px) + 0.6rem))",
          left: "max(0.6rem, env(safe-area-inset-left, 0px))",
        }}
      >
        <Menu size={18} />
      </button>

      {isMobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={() => setIsMobileOpen(false)} />
      )}

      <aside
        className={`
          ${collapsed ? "md:w-[60px]" : "md:w-60"} w-[min(100vw-3rem,17rem)]
          fixed md:relative z-50 md:z-auto
          flex h-full max-h-[100dvh] min-h-0 flex-col
          border-r border-sidebar-border bg-sidebar text-sidebar-foreground
          shadow-2xl md:shadow-none
          transition-[width,transform] duration-200 ease-out
          ${isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
        `}
      >
        {/* Marca */}
        <div className={`flex h-14 shrink-0 items-center border-b border-sidebar-border ${collapsed ? "justify-center px-2" : "gap-2.5 px-3"}`}>
          <img src="/coffee.svg" alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-md ring-1 ring-sidebar-border" />
          {!collapsed ? (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-sm font-semibold text-sidebar-foreground">Coffe Planner</div>
              <div className="truncate text-[11px] text-muted-foreground" title={company?.nome || undefined}>
                {company?.nome || "Gestão de rotina"}
              </div>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setIsMobileOpen(false)}
            className="rounded-md p-1 text-muted-foreground hover:bg-sidebar-accent md:hidden"
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav
          aria-label="Menu principal"
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain px-2 pb-3 [scrollbar-width:thin]"
        >
          {trialDays !== null && !collapsed ? (
            <button
              type="button"
              onClick={() => navigate("/configuracoes?aba=plano")}
              className={`mt-2 flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-[11.5px] transition-colors ${
                trialDays <= 3
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
                  : "border-sidebar-border bg-sidebar-accent/40 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              }`}
            >
              <Sparkles size={14} className="shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{planLabel(company)}</span>
            </button>
          ) : null}
          <SectionLabel>Principal</SectionLabel>
          <div className="space-y-0.5">
            <NavItem icon={Home} label="Início" path="/inicio" badge={overdueCount} badgeTone="warning" badgeLabel="atrasadas" />
            {me ? <NavItem icon={CalendarDays} label="Minha agenda" path={myAgendaPath} /> : null}
            <NavItem icon={ListChecks} label="Tarefas" path="/tarefas" />
            <NavItem icon={Link2} label="Links" path="/links" />
            {isAdmin || isManager ? <NavItem icon={LayoutDashboard} label="Dashboard" path="/dashboard" /> : null}
            {isAdmin || isManager ? <NavItem icon={UsersRound} label="Equipe" path="/equipe" /> : null}
            <NavItem icon={Share2} label="Compartilhamentos" path="/compartilhamentos" badge={pendingShareCount} badgeLabel="pedidos" />
          </div>

          {isAdmin && teammates.length === 0 && !collapsed ? (
            <>
              <SectionLabel>Pessoas</SectionLabel>
              <button
                type="button"
                onClick={() => go("/equipe")}
                className="w-full rounded-md px-2.5 py-2 text-left text-xs leading-relaxed text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              >
                Escolha quem acompanhar aqui em <span className="font-medium text-sidebar-foreground">Equipe</span>.
              </button>
            </>
          ) : null}
          {teammates.length > 0 ? (
            <>
              <SectionLabel
                extra={<span className="tabular-nums">{teammates.length}</span>}
              >
                Pessoas
              </SectionLabel>
              {!collapsed && teammates.length > 8 ? (
                <div className="relative mb-1.5">
                  <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                  <input
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Filtrar pessoas"
                    aria-label="Filtrar pessoas"
                    className="h-8 w-full rounded-md border border-sidebar-border bg-transparent pl-7 pr-2 text-[13px] outline-none placeholder:text-muted-foreground focus:border-primary/60"
                  />
                </div>
              ) : null}
              <div className="space-y-0.5">
                {visibleTeammates.map((u) => {
                  const pending = pendingTotals[u.id] || 0;
                  const isActive = location.pathname === `/user/${u.id}`;
                  return (
                    <button
                      type="button"
                      key={u.id}
                      onClick={() => go(`/user/${u.id}`)}
                      title={collapsed ? `${u.nome} · ${roleLabel(u.role)}` : roleLabel(u.role)}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex w-full items-center rounded-md text-[13px] transition-colors ${
                        collapsed ? "h-9 justify-center" : "h-8 gap-2.5 px-2"
                      } ${
                        isActive
                          ? "bg-sidebar-accent font-medium text-sidebar-foreground"
                          : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                      }`}
                    >
                      {isActive && !collapsed ? (
                        <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" aria-hidden />
                      ) : null}
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${
                          isActive ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {initials(u.nome)}
                      </span>
                      {!collapsed ? <span className="truncate">{u.nome}</span> : null}
                      {pending > 0 ? (
                        collapsed ? (
                          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-muted-foreground" aria-hidden />
                        ) : (
                          <span
                            className="ml-auto text-[11px] tabular-nums text-muted-foreground"
                            title={`${pending} tarefa${pending === 1 ? "" : "s"} pendente${pending === 1 ? "" : "s"}`}
                          >
                            {pending > 99 ? "99+" : pending}
                          </span>
                        )
                      ) : null}
                    </button>
                  );
                })}
                {!collapsed && visibleTeammates.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-muted-foreground">Ninguém encontrado.</p>
                ) : null}
                {isAdmin && !collapsed ? (
                  <button
                    type="button"
                    onClick={() => go("/equipe")}
                    className="w-full rounded-md px-2 py-1.5 text-left text-[11.5px] text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                  >
                    Escolher quem aparece aqui
                  </button>
                ) : null}
              </div>
            </>
          ) : null}

          {isAdmin ? (
            <>
              <SectionLabel>Administração</SectionLabel>
              <div className="space-y-0.5">
                <NavItem icon={Users} label="Usuários e contatos" path="/admin/users" />
                {cobrancaManual ? (
                  <NavItem icon={CalendarCheck} label="Datas de cadastro" onClick={() => setShowPaymentModal(true)} active={false} />
                ) : null}
              </div>
            </>
          ) : null}
        </nav>

        {/* Perfil */}
        <div ref={profileRef} className="relative shrink-0 border-t border-sidebar-border p-2 pb-safe md:pb-2">
          {profileOpen ? (
            <div className={`absolute bottom-full z-50 mb-1 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl ${collapsed ? "left-2 w-56" : "inset-x-2"}`}>
              <div className="border-b border-border px-2.5 py-2">
                <div className="truncate text-sm font-medium">{me?.nome}</div>
                <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
              </div>
              <button type="button" onClick={() => go("/configuracoes")} className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-muted">
                <Settings className="h-4 w-4 text-muted-foreground" aria-hidden /> Configurações
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  setShortcutsOpen(true);
                }}
                className="hidden w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-muted md:flex"
              >
                <Keyboard className="h-4 w-4 text-muted-foreground" aria-hidden /> Atalhos de teclado
                <kbd className="ml-auto rounded border border-border px-1 font-mono text-[10px] text-muted-foreground">?</kbd>
              </button>
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                className="hidden w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-muted md:flex"
              >
                {collapsed ? (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                ) : (
                  <ChevronLeft className="h-4 w-4 text-muted-foreground" aria-hidden />
                )}
                {collapsed ? "Expandir menu" : "Recolher menu"}
              </button>
              <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-red-600 hover:bg-muted dark:text-red-400">
                <LogOut className="h-4 w-4" aria-hidden /> Sair
              </button>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            title={collapsed ? me?.nome : undefined}
            className={`flex w-full items-center rounded-md p-1.5 text-left transition-colors hover:bg-sidebar-accent/60 ${collapsed ? "justify-center" : "gap-2.5"}`}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
              {me ? initials(me.nome) : "…"}
            </span>
            {!collapsed ? (
              <>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[13px] font-medium text-sidebar-foreground">{me?.nome ?? "Carregando…"}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{roleLabel(me?.role)}</span>
                </span>
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </>
            ) : null}
          </button>
        </div>
      </aside>

      {/* Modal Datas de cadastro: só admin de empresa com cobrança manual. Quem
          está em teste ou paga pelo Asaas vê a cobrança em Configurações → Plano. */}
      {showPaymentModal && isAdmin && cobrancaManual && (
        <PaymentDatesModal
          users={users}
          onClose={() => setShowPaymentModal(false)}
          onMarkPaid={loadUsers}
        />
      )}
    </>
  );
}

function formatDateBR(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function addDays(dateStr: string | null | undefined, days: number): string {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return "—";
    d.setDate(d.getDate() + days);
    return d.toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function getProximoVencimento(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    d.setDate(d.getDate() + 30);
    return d;
  } catch {
    return null;
  }
}

function isVencido(dateStr: string | null | undefined): boolean {
  const prox = getProximoVencimento(dateStr);
  if (!prox) return false;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  prox.setHours(0, 0, 0, 0);
  return prox < hoje;
}

function PaymentDatesModal({
  users,
  onClose,
  onMarkPaid,
}: {
  users: UserRow[];
  onClose: () => void;
  onMarkPaid: () => void;
}) {
  const [markingId, setMarkingId] = useState<string | null>(null);

  async function handleMarkPaid(userId: string) {
    setMarkingId(userId);
    try {
      const { error } = await supabase
        .from("users")
        .update({ ultimo_pagamento: new Date().toISOString() })
        .eq("id", userId);

      if (!error) onMarkPaid();
    } finally {
      setMarkingId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/70"
        onClick={onClose}
        aria-hidden
      />
      <div
        className="relative flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-border bg-card text-card-foreground shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
        role="dialog"
        aria-label="Datas de cadastro para monitoramento de pagamento"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3 dark:border-zinc-700">
          <h3 className="text-lg font-semibold text-foreground dark:text-white">
            Datas de cadastro
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-muted-foreground hover:text-foreground dark:text-zinc-400 dark:hover:text-white"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>
        <p className="shrink-0 px-4 pt-2 text-xs text-muted-foreground">
          Ciclo de pagamento a cada 30 dias
        </p>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          {sortUsersByHierarchy(users).map((u) => {
            const baseDate = u.ultimo_pagamento || u.created_at;
            const cadastro = formatDateBR(u.created_at);
            const proximoStr = addDays(baseDate, 30);
            const vencido = isVencido(baseDate);

            return (
              <div
                key={u.id}
                className="flex flex-col gap-3 border-b border-border py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800"
              >
                <div>
                  <div className="font-medium text-foreground dark:text-zinc-100">{u.nome}</div>
                  <div className="text-xs capitalize text-muted-foreground dark:text-zinc-500">{u.role}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Cadastro: <span className="text-foreground dark:text-zinc-200">{cadastro}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <div
                      className={`text-sm font-medium ${
                        vencido ? "text-red-600 dark:text-red-500" : "text-emerald-700 dark:text-emerald-400/90"
                      }`}
                    >
                      {vencido ? "Vencido" : `Próximo: ${proximoStr}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMarkPaid(u.id)}
                    disabled={markingId === u.id}
                    aria-label={`Marcar ${u.nome} como pago hoje`}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {markingId === u.id ? "..." : "Marcar pago"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}