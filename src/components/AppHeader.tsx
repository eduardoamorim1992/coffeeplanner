import { Fragment, useEffect, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AccentThemePicker } from "@/components/AccentThemePicker";
import { ReminderBell } from "@/components/ReminderBell";
import { TutorialHelpButton } from "@/components/TutorialHelp";
import { CommandPalette } from "@/components/layout/CommandPalette";

interface AppHeaderProps {
  /** Caminho exibido no topo, do mais geral ao atual. Ex.: ["Equipe", "Ana Souza"]. */
  crumbs: string[];
}

export function AppHeader({ crumbs }: AppHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/95 px-3 pl-safe pr-safe pt-safe backdrop-blur-sm supports-[backdrop-filter]:bg-background/80 md:px-6 md:pt-0">
      {/* Caminho — reserva espaço do botão de menu no celular */}
      <nav aria-label="Você está em" className="flex min-w-0 flex-1 items-center gap-1.5 pl-11 text-sm md:pl-0">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <Fragment key={`${c}-${i}`}>
              {i > 0 ? <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/70 sm:block" aria-hidden /> : null}
              <span
                className={
                  last
                    ? "truncate font-medium text-foreground"
                    : "hidden shrink-0 text-muted-foreground sm:inline"
                }
                aria-current={last ? "page" : undefined}
              >
                {c}
              </span>
            </Fragment>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="hidden h-8 w-56 items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:flex"
        aria-label="Buscar pessoa ou página"
      >
        <Search className="h-3.5 w-3.5" aria-hidden />
        Buscar…
        <kbd className="ml-auto rounded border border-border bg-background px-1.5 text-[10px]">{isMac ? "⌘K" : "Ctrl K"}</kbd>
      </button>
      <button
        type="button"
        onClick={() => setSearchOpen(true)}
        className="touch-target rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
        aria-label="Buscar pessoa ou página"
      >
        <Search className="h-[18px] w-[18px]" />
      </button>

      <div className="flex shrink-0 items-center gap-1">
        <TutorialHelpButton iconOnly className="hidden sm:inline-flex" />
        <ReminderBell />
        <div className="hidden sm:block">
          <AccentThemePicker />
        </div>
        <ThemeToggle />
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
