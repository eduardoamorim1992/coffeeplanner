import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { signOutHere } from "@/lib/signOut";
import { supabase } from "@/lib/supabase";
import {
  CircleHelp,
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
  Palette,
  Settings,
  Share2,
  Sparkles,
  Users,
  UsersRound,
  X,
  type LucideIcon,
  Link2,
} from "lucide-react";
import { MANAGER_ROLES, initials, lockedFrom, onDirectoryRefresh, roleLabel, setDirectory } from "@/lib/teamDirectory";
import { fetchApprovedShareTargetIds } from "@/lib/activityShares";
import { onSharesChanged } from "@/lib/notificationActions";
import { addDaysIso, fetchAllPages, onTasksChanged, todayIso } from "@/lib/tasks";
import { setHelpOpen, setShortcutsOpen } from "@/lib/uiStore";
import { planLabel, temCobrancaManual, trialDaysLeft, useOrgContext } from "@/lib/organization";
import { Modal } from "@/components/ui/Modal";
import { useAuthUser } from "@/hooks/useAuthUser";
import { useDialogKeys } from "@/hooks/useDialogKeys";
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

/**
 * O menu é montado de novo a cada troca de página. Guardar o que já foi
 * carregado evita que "Minha agenda", "Equipe" e as pessoas sumam e voltem.
 */
type MenuCache = {
  me: UserRow | null;
  users: UserRow[];
  monitoredIds: string[];
  lockedIds: string[] | null;
  sidebarScope: Set<string> | null;
  lateByPerson: Record<string, number>;
  shareRequests: number;
  overdue: number;
  /** Quando as pessoas e os atrasos delas foram lidos (ms). */
  peopleAt: number;
  lateAt: number;
};
const EMPTY: MenuCache = {
  me: null,
  users: [],
  monitoredIds: [],
  lockedIds: [],
  sidebarScope: null,
  lateByPerson: {},
  shareRequests: 0,
  overdue: 0,
  peopleAt: 0,
  lateAt: 0,
};
/** Trocar de página logo em seguida não consulta tudo de novo. */
const FRESH_MS = 45_000;

let cache: MenuCache = { ...EMPTY };
let cacheOwner: string | null = null;

supabase.auth.onAuthStateChange((_event, session) => {
  const id = session?.user?.id ?? null;
  if (id !== cacheOwner) {
    cacheOwner = id;
    cache = { ...EMPTY };
  }
});

function useCached<K extends keyof MenuCache>(key: K) {
  const [value, setValue] = useState<MenuCache[K]>(() => cache[key]);
  const set = useCallback(
    (next: MenuCache[K]) => {
      cache[key] = next;
      setValue(next);
    },
    [key]
  );
  return [value, set] as const;
}

type NavContext = { collapsed: boolean; pathname: string; onNavigate: () => void };

function itemClass(active: boolean, collapsed: boolean): string {
  return `relative flex w-full items-center rounded-md text-[13px] transition-colors ${
    collapsed ? "h-9 justify-center" : "h-9 gap-2.5 px-2.5 md:h-8"
  } ${
    active
      ? "bg-sidebar-accent font-medium text-sidebar-foreground"
      : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
  }`;
}

function ActiveMark() {
  return <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" aria-hidden />;
}

function NavItem({
  nav,
  icon: Icon,
  label,
  path,
  onClick,
  badge = 0,
  badgeTone = "primary",
  badgeLabel = "pendentes",
}: {
  nav: NavContext;
  icon: LucideIcon;
  label: string;
  path?: string;
  onClick?: () => void;
  badge?: number;
  badgeTone?: "primary" | "warning";
  badgeLabel?: string;
}) {
  const { collapsed } = nav;
  const active = path === nav.pathname;
  const content = (
    <>
      {active && !collapsed ? <ActiveMark /> : null}
      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-primary" : ""}`} aria-hidden />
      <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
      {badge > 0 ? (
        collapsed ? (
          <span className={`absolute right-1 top-1 h-2 w-2 rounded-full ${badgeTone === "warning" ? "bg-warning" : "bg-primary"}`}>
            <span className="sr-only">{`${badge} ${badgeLabel}`}</span>
          </span>
        ) : (
          <span
            className={`ml-auto rounded px-1.5 text-[11px] font-medium tabular-nums ${
              badgeTone === "warning" ? "bg-warning/15 text-warning-ink" : "bg-primary/15 text-primary"
            }`}
            title={`${badge} ${badgeLabel}`}
          >
            {badge > 99 ? "99+" : badge}
            <span className="sr-only"> {badgeLabel}</span>
          </span>
        )
      ) : null}
    </>
  );
  const className = itemClass(active, collapsed);
  const title = collapsed ? label : undefined;
  return path ? (
    <Link to={path} onClick={nav.onNavigate} title={title} aria-current={active ? "page" : undefined} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} title={title} className={className}>
      {content}
    </button>
  );
}

function SectionLabel({ collapsed, children, extra }: { collapsed: boolean; children: string; extra?: ReactNode }) {
  if (collapsed) return <div className="mx-auto my-2 h-px w-6 bg-sidebar-border" aria-hidden />;
  return (
    <div className="flex items-center justify-between px-2.5 pb-1 pt-4 text-[11px] font-medium text-muted-foreground">
      <span>{children}</span>
      {extra}
    </div>
  );
}

export default function AppSidebar() {
  const navigate = useNavigate();
  const orgState = useOrgContext();
  // Os contatos comerciais são só do dono da plataforma (mesma regra da tela).
  const showLeads = orgState.status === "unavailable" || Boolean(orgState.context?.isPlatformAdmin);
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
  const [users, setUsers] = useCached("users");
  // Quem o usuário acompanha (gestor de quem) e, para o admin, quem aparece
  // na lista "Pessoas" (só quem ele acompanha + quem compartilhou com ele).
  const [monitoredIds, setMonitoredIds] = useCached("monitoredIds");
  const [lockedIds, setLockedIds] = useCached("lockedIds");
  const [sidebarScope, setSidebarScope] = useCached("sidebarScope");
  const [lateByPerson, setLateByPerson] = useCached("lateByPerson");
  const [me, setMe] = useCached("me");
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [peopleFailed, setPeopleFailed] = useState(false);
  const [pendingShareCount, setPendingShareCount] = useCached("shareRequests");
  const [overdueCount, setOverdueCount] = useCached("overdue");
  const [filter, setFilter] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  // Menu do celular: teclado preso dentro dele, Esc fecha.
  useDialogKeys(isMobileOpen, asideRef, () => setIsMobileOpen(false), "[data-menu-close]");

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
      people: users.map((u) => ({
        id: u.id,
        nome: u.nome,
        role: u.role,
        // O admin entra mesmo sem aprovação.
        pending: u.aprovado === false && u.role !== "admin",
      })),
      isAdmin,
      isManager,
      monitoredIds,
      lockedIds,
      failed: peopleFailed,
    });
  }, [users, me, isAdmin, isManager, monitoredIds, lockedIds, peopleFailed]);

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
    if (await signOutHere()) navigate("/login");
  };

  const authId = user?.id ?? null;
  const authEmail = user?.email ?? null;

  // Pessoas que o usuário pode ver, conforme o cargo.
  const fetchPeople = useCallback(async () => {
    if (!authId || !authEmail) return;
    // Resposta que chega depois de sair da conta não vale.
    const stale = () => cacheOwner !== authId;

    const { data: meData, error: meError } = await supabase.from("users").select("*").eq("email", authEmail).maybeSingle();
    if (meError) throw meError;
    if (!meData || stale()) return;
    setMe(meData as UserRow);

    const role = String(meData.role || "").toLowerCase().trim();
    const isLead = role === "admin" || MANAGER_ROLES.includes(role);
    const [sharedIds, requests, relations, locked] = await Promise.all([
      fetchApprovedShareTargetIds(meData.id),
      supabase
        .from("activity_share_requests")
        .select("*", { count: "exact", head: true })
        .eq("target_id", meData.id)
        .eq("status", "pending"),
      isLead
        ? supabase.from("user_managers").select("user_id").eq("manager_id", meData.id)
        : Promise.resolve({ data: [] as { user_id: string }[], error: null }),
      supabase.rpc("locked_user_ids"),
    ]);
    // Sem esta lista, a equipe pareceria ter uma pessoa só.
    if (relations.error) throw relations.error;
    if (stale()) return;
    setPendingShareCount(requests.error ? 0 : requests.count ?? 0);
    const team = [...new Set((relations.data ?? []).map((r) => r.user_id as string))];

    let list: UserRow[];
    if (role === "admin") {
      // Admin → todos para a busca, a tela Equipe e as datas de cadastro;
      // na lista lateral, só quem ele acompanha + quem compartilhou com ele.
      const { data, error } = await supabase
        .from("users")
        .select("id, nome, role, aprovado, created_at, ultimo_pagamento")
        .order("nome");
      if (error) throw error;
      list = (data as UserRow[] | null) ?? [];
    } else {
      // Gestor → equipe + quem autorizou; demais → a própria conta + quem autorizou.
      const ids = [...new Set([meData.id as string, ...team, ...sharedIds])];
      const { data, error } =
        ids.length > 1
          ? await supabase.from("users").select("id, nome, role, aprovado").in("id", ids).order("nome")
          : { data: null, error: null };
      if (error) throw error;
      list = (data as UserRow[] | null) ?? [meData as UserRow];
    }
    if (stale()) return;
    setMonitoredIds(team);
    setLockedIds(lockedFrom(locked));
    setSidebarScope(role === "admin" ? new Set([...team, ...sharedIds]) : null);
    setUsers(list);
    cache.peopleAt = Date.now();
  }, [authId, authEmail, setLockedIds, setMe, setMonitoredIds, setPendingShareCount, setSidebarScope, setUsers]);

  const loadUsers = useCallback(async () => {
    try {
      await fetchPeople();
      setPeopleFailed(false);
    } catch (err) {
      // A lista que já estava na tela continua valendo.
      console.error("menu: pessoas", err);
      setPeopleFailed(true);
    }
  }, [fetchPeople]);

  // Atrasadas por pessoa (número ao lado do nome), numa consulta só.
  const loadLate = useCallback(async () => {
    const ids = teammatesRef.current.map((u) => u.id);
    // Aba em segundo plano: não consulta (economiza banco com muitos usuários).
    if (document.hidden || ids.length === 0) return;
    const today = todayIso();
    const owner = cacheOwner;
    try {
      const rows = await fetchAllPages<{ user_id: string }>((from, to) =>
        supabase
          .from("atividades")
          .select("user_id")
          .in("user_id", ids)
          .eq("completed", false)
          .lt("data", today)
          .gte("data", addDaysIso(today, -90))
          .order("id", { ascending: true })
          .range(from, to)
      );
      if (cacheOwner !== owner) return;
      const totals: Record<string, number> = {};
      for (const r of rows) totals[r.user_id] = (totals[r.user_id] || 0) + 1;
      setLateByPerson(totals);
      cache.lateAt = Date.now();
    } catch {
      /* mantém os números que já estavam na tela */
    }
  }, [setLateByPerson]);

  useEffect(() => {
    if (!authId) return;
    if (cacheOwner !== authId) {
      cacheOwner = authId;
      cache = { ...EMPTY };
    }
    if (Date.now() - cache.peopleAt > FRESH_MS) void loadUsers();
    // Recarrega quando outra tela muda quem a pessoa acompanha ou responde um pedido.
    const offs = [onDirectoryRefresh(() => void loadUsers()), onSharesChanged(() => void loadUsers())];
    return () => offs.forEach((off) => off());
  }, [authId, loadUsers]);

  const teamRef = useRef(teammatesKey);
  useEffect(() => {
    if (!teammatesKey) return;
    if (teamRef.current !== teammatesKey || Date.now() - cache.lateAt > FRESH_MS) void loadLate();
    teamRef.current = teammatesKey;
    // De tempos em tempos, ao voltar para a aba e quando alguma atividade muda.
    const interval = window.setInterval(() => void loadLate(), 120_000);
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => void loadLate(), 800);
    });
    const onVisible = () => void loadLate();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(t);
      off();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [teammatesKey, loadLate]);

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
  }, [me?.id, setOverdueCount]);

  const closeMobile = () => setIsMobileOpen(false);
  const nav: NavContext = { collapsed, pathname: location.pathname, onNavigate: closeMobile };

  return (
    <>
      <button
        type="button"
        aria-label="Abrir menu"
        aria-expanded={isMobileOpen}
        aria-controls="menu-lateral"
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
        <div className="fixed inset-0 z-40 bg-black/50 md:hidden" onClick={closeMobile} aria-hidden />
      )}

      <aside
        ref={asideRef}
        id="menu-lateral"
        aria-label="Menu"
        className={`
          ${collapsed ? "md:w-[60px]" : "md:w-60"} w-[min(100vw-3rem,17rem)]
          fixed md:relative z-50 md:z-auto
          flex h-full max-h-[100dvh] min-h-0 flex-col
          border-r border-sidebar-border bg-sidebar text-sidebar-foreground
          shadow-2xl md:shadow-none
          transition-[width,transform,visibility] duration-200 ease-out
          ${isMobileOpen ? "translate-x-0" : "-translate-x-full max-md:invisible md:translate-x-0"}
        `}
      >
        {/* Marca */}
        <div className={`on-sidebar flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 items-center border-b border-sidebar-border pt-safe md:h-14 md:pt-0 ${collapsed ? "justify-center px-2" : "gap-2.5 px-3"}`}>
          <img src="/coffee.svg" alt="" width={28} height={28} className="h-7 w-7 shrink-0 rounded-md ring-1 ring-sidebar-border" />
          {!collapsed ? (
            <div className="min-w-0 flex-1 leading-tight">
              <div className="heading truncate text-sm font-semibold text-sidebar-foreground">Coffe Planner</div>
              <div className="truncate text-[11px] text-muted-foreground" title={company?.nome || undefined}>
                {company?.nome || "Gestão de rotina"}
              </div>
            </div>
          ) : null}
          <button
            type="button"
            data-menu-close
            onClick={closeMobile}
            className="-mr-1 flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-sidebar-accent md:hidden"
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav
          aria-label="Menu principal"
          className="on-sidebar min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain px-2 pb-3 [scrollbar-width:thin]"
        >
          {trialDays !== null && !collapsed ? (
            <Link
              to="/configuracoes?aba=plano"
              onClick={closeMobile}
              className={`mt-2 flex w-full items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-[11.5px] transition-colors ${
                trialDays <= 3
                  ? "border-warning/40 bg-warning/10 text-warning-ink hover:bg-warning/15"
                  : "border-sidebar-border bg-sidebar-accent/40 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              }`}
            >
              <Sparkles size={14} className="shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{planLabel(company)}</span>
            </Link>
          ) : null}
          <SectionLabel collapsed={collapsed}>Principal</SectionLabel>
          <div className="space-y-0.5">
            <NavItem nav={nav} icon={Home} label="Início" path="/inicio" badge={overdueCount} badgeTone="warning" badgeLabel="atrasadas" />
            {me ? <NavItem nav={nav} icon={CalendarDays} label="Minha agenda" path={`/user/${me.id}`} /> : null}
            <NavItem nav={nav} icon={ListChecks} label="Tarefas" path="/tarefas" />
            <NavItem nav={nav} icon={Link2} label="Links" path="/links" />
            {isAdmin || isManager ? <NavItem nav={nav} icon={LayoutDashboard} label="Dashboard" path="/dashboard" /> : null}
            {isAdmin || isManager ? <NavItem nav={nav} icon={UsersRound} label="Equipe" path="/equipe" /> : null}
            <NavItem nav={nav} icon={Share2} label="Compartilhamentos" path="/compartilhamentos" badge={pendingShareCount} badgeLabel="pedidos" />
          </div>

          {isAdmin && teammates.length === 0 && !collapsed ? (
            <>
              <SectionLabel collapsed={collapsed}>Pessoas</SectionLabel>
              <Link
                to="/equipe"
                onClick={closeMobile}
                className="block rounded-md px-2.5 py-2 text-xs leading-relaxed text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
              >
                Escolha quem acompanhar aqui em <span className="font-medium text-sidebar-foreground">Equipe</span>.
              </Link>
            </>
          ) : null}
          {teammates.length > 0 ? (
            <>
              <SectionLabel collapsed={collapsed} extra={<span className="tabular-nums">{teammates.length}</span>}>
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
                  const late = lateByPerson[u.id] || 0;
                  const lateText = `${late} atrasada${late === 1 ? "" : "s"}`;
                  const active = location.pathname === `/user/${u.id}`;
                  return (
                    <Link
                      key={u.id}
                      to={`/user/${u.id}`}
                      onClick={closeMobile}
                      title={collapsed ? `${u.nome} · ${roleLabel(u.role)}` : roleLabel(u.role)}
                      aria-current={active ? "page" : undefined}
                      className={itemClass(active, collapsed)}
                    >
                      {active && !collapsed ? <ActiveMark /> : null}
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${
                          active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                        }`}
                        aria-hidden
                      >
                        {initials(u.nome)}
                      </span>
                      <span className={collapsed ? "sr-only" : "truncate"}>{u.nome}</span>
                      {late > 0 ? (
                        <span
                          className={
                            collapsed
                              ? "absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-warning"
                              : "ml-auto text-[11px] tabular-nums text-warning-ink"
                          }
                          title={`${lateText} nos últimos 90 dias`}
                        >
                          {collapsed ? null : <span aria-hidden>{late > 99 ? "99+" : late}</span>}
                          <span className="sr-only">{lateText}</span>
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
                {!collapsed && visibleTeammates.length === 0 ? (
                  <p className="px-2.5 py-2 text-xs text-muted-foreground">Ninguém encontrado.</p>
                ) : null}
                {isAdmin && !collapsed ? (
                  <Link
                    to="/equipe"
                    onClick={closeMobile}
                    className="block rounded-md px-2 py-1.5 text-[11.5px] text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                  >
                    Escolher quem aparece aqui
                  </Link>
                ) : null}
              </div>
            </>
          ) : null}

          {isAdmin ? (
            <>
              <SectionLabel collapsed={collapsed}>Administração</SectionLabel>
              <div className="space-y-0.5">
                <NavItem nav={nav} icon={Users} label={showLeads ? "Usuários e contatos" : "Usuários"} path="/admin/users" />
                {cobrancaManual ? (
                  <NavItem nav={nav} icon={CalendarCheck} label="Datas de cadastro" onClick={() => setShowPaymentModal(true)} />
                ) : null}
              </div>
            </>
          ) : null}
        </nav>

        {/* Perfil */}
        <div ref={profileRef} className="relative shrink-0 border-t border-sidebar-border p-2 pb-safe md:pb-2">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            aria-expanded={profileOpen}
            aria-label={me ? `Conta de ${me.nome}` : "Conta"}
            title={collapsed ? me?.nome : undefined}
            className={`on-sidebar flex w-full items-center rounded-md p-1.5 text-left transition-colors hover:bg-sidebar-accent/60 ${collapsed ? "justify-center" : "gap-2.5"}`}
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
          {profileOpen ? (
            <div className={`panel absolute bottom-full z-50 mb-1 bg-popover p-1 text-popover-foreground shadow-menu ${collapsed ? "left-2 w-56" : "inset-x-2"}`}>
              <div className="border-b border-border px-2.5 py-2">
                <div className="truncate text-sm font-medium">{me?.nome}</div>
                <div className="truncate text-xs text-muted-foreground">{user?.email}</div>
              </div>
              <button type="button" onClick={() => {
                  setProfileOpen(false);
                  closeMobile();
                  navigate("/configuracoes");
                }}
                className="mt-1 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-muted"
              >
                <Settings className="h-4 w-4 text-muted-foreground" aria-hidden /> Configurações
              </button>
              {/* No celular não há botão de temas na barra do topo. */}
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  closeMobile();
                  navigate("/configuracoes?aba=preferencias");
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-muted md:hidden"
              >
                <Palette className="h-4 w-4 text-muted-foreground" aria-hidden /> Temas
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  closeMobile();
                  setHelpOpen(true);
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-muted"
              >
                <CircleHelp className="h-4 w-4 text-muted-foreground" aria-hidden /> Como usar o sistema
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
              <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-danger-ink hover:bg-muted">
                <LogOut className="h-4 w-4" aria-hidden /> Sair
              </button>
            </div>
          ) : null}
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
    <Modal open onClose={onClose} title="Datas de cadastro" description="Ciclo de pagamento a cada 30 dias.">
        <div className="space-y-3">
          {sortUsersByHierarchy(users).map((u) => {
            const baseDate = u.ultimo_pagamento || u.created_at;
            const cadastro = formatDateBR(u.created_at);
            const proximoStr = addDays(baseDate, 30);
            const vencido = isVencido(baseDate);

            return (
              <div
                key={u.id}
                className="flex flex-col gap-3 border-b border-border py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-medium text-foreground">{u.nome}</div>
                  <div className="text-xs capitalize text-muted-foreground">{u.role}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Cadastro: <span className="text-foreground">{cadastro}</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <div
                      className={`text-sm font-medium ${
                        vencido ? "text-danger-ink" : "text-success-ink"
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
                    className="rounded-lg bg-success-ink px-3 py-1.5 text-xs font-semibold text-card shadow-button hover:bg-success-ink/90 disabled:opacity-50"
                  >
                    {markingId === u.id ? "Salvando…" : "Marcar pago"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
    </Modal>
  );
}