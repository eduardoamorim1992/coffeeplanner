import { Fragment, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, CircleHelp, Lightbulb, Plus, Search } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AccentThemePicker } from "@/components/AccentThemePicker";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { GlobalDialogs } from "@/components/system/GlobalDialogs";
import {
  isTypingTarget,
  openNewTask,
  openQuickInsight,
  setHelpOpen,
  setShortcutsOpen,
  useUiState,
} from "@/lib/uiStore";
import { useDirectory } from "@/lib/teamDirectory";
import { useNotificationCenter } from "@/lib/notificationCenter";
import { titleFromCrumbs, usePageTitle } from "@/hooks/usePageTitle";

export type Crumb = string | { label: string; to: string };

interface AppHeaderProps {
  /** Caminho exibido no topo, do mais geral ao atual. Itens com `to` viram links. */
  crumbs: Crumb[];
}

/** Destinos do atalho "G + letra". */
function useGoTargets() {
  const { me, isAdmin, isManager } = useDirectory();
  const map: Record<string, string> = {
    i: "/inicio",
    t: "/tarefas",
    c: "/configuracoes",
  };
  if (me) map.a = `/user/${me.id}`;
  if (isAdmin || isManager) {
    map.d = "/dashboard";
    map.e = "/equipe";
  }
  return map;
}

export function AppHeader({ crumbs }: AppHeaderProps) {
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const ui = useUiState();
  const goTargets = useGoTargets();
  const { unseen } = useNotificationCenter();
  usePageTitle(titleFromCrumbs(crumbs.map((c) => (typeof c === "string" ? c : c.label))), unseen);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  // Refs para o listener (registrado uma vez) enxergar o estado atual.
  const stateRef = useRef({ searchOpen, ui, goTargets });
  stateRef.current = { searchOpen, ui, goTargets };

  useEffect(() => {
    let pendingG = 0;

    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (isTypingTarget(e.target)) return;

      const { searchOpen: so, ui: st, goTargets: targets } = stateRef.current;
      if (so || st.task.open || st.confirm.open || st.shortcuts) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"], [vaul-drawer]')) return;

      const key = e.key.toLowerCase();

      if (pendingG && Date.now() - pendingG < 1200) {
        pendingG = 0;
        const to = targets[key];
        if (to) {
          e.preventDefault();
          navigate(to);
        }
        return;
      }

      if (key === "g") {
        pendingG = Date.now();
        return;
      }
      if (key === "n") {
        e.preventDefault();
        openNewTask();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  return (
    <header className="relative z-30 flex h-[calc(3.5rem+env(safe-area-inset-top,0px))] shrink-0 items-center gap-2 border-b border-border bg-background/95 px-3 pl-safe pr-safe pt-safe backdrop-blur-sm supports-[backdrop-filter]:bg-background/80 sm:gap-3 md:h-14 md:px-6 md:pt-0">
      {/* Caminho — reserva espaço do botão de menu no celular */}
      <nav aria-label="Você está em" className="flex min-w-0 flex-1 items-center gap-1.5 pl-11 text-sm md:pl-0">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          const label = typeof c === "string" ? c : c.label;
          const to = typeof c === "string" ? null : c.to;
          return (
            <Fragment key={`${label}-${i}`}>
              {i > 0 ? (
                <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground sm:block" aria-hidden />
              ) : null}
              {last ? (
                <span className="truncate font-medium text-foreground" aria-current="page">
                  {label}
                </span>
              ) : to ? (
                <Link to={to} className="hidden shrink-0 text-muted-foreground transition-colors hover:text-foreground sm:inline">
                  {label}
                </Link>
              ) : (
                <span className="hidden shrink-0 text-muted-foreground sm:inline">{label}</span>
              )}
            </Fragment>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="hidden h-8 w-56 items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:flex"
        aria-label="Buscar atividade, pessoa ou página"
      >
        <Search className="h-3.5 w-3.5" aria-hidden />
        Buscar…
        <kbd className="ml-auto rounded border border-border bg-background px-1.5 text-[10px]">{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="touch-target rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
        aria-label="Buscar atividade, pessoa ou página"
      >
        <Search className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        onClick={() => openNewTask()}
        title="Nova atividade (N)"
        className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-primary px-2.5 text-[13px] font-medium text-primary-foreground shadow-sm shadow-primary/20 transition-colors hover:bg-primary/90 sm:px-3"
      >
        <Plus className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">Nova atividade</span>
        <span className="sr-only sm:hidden">Nova atividade</span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <button
          type="button"
          onClick={openQuickInsight}
          title="Anotação rápida (Alt+Shift+I)"
          aria-label="Anotação rápida"
          className="touch-target inline-flex rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Lightbulb className="h-[18px] w-[18px]" aria-hidden />
        </button>
        <NotificationBell />
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          title="Como usar o sistema"
          aria-label="Como usar o sistema"
          className="hidden rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:inline-flex"
        >
          <CircleHelp className="h-[18px] w-[18px]" aria-hidden />
        </button>
        <div className="hidden md:block">
          <AccentThemePicker />
        </div>
        <div className="hidden sm:block">
          <ThemeToggle />
        </div>
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <GlobalDialogs />
    </header>
  );
}
