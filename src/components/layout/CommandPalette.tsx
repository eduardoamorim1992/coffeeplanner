import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  CornerDownLeft,
  Home,
  Keyboard,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  LogOut,
  Plus,
  Search,
  Settings,
  Share2,
  SunMoon,
  UserPlus,
  UsersRound,
  Users,
  type LucideIcon,
  Link2,
} from "lucide-react";
import { initials, roleLabel, useDirectory } from "@/lib/teamDirectory";
import { openNewTask, openQuickInsight, setShortcutsOpen } from "@/lib/uiStore";
import { toggleTheme } from "@/hooks/useTheme";
import { supabase } from "@/lib/supabase";

type Item = {
  id: string;
  label: string;
  hint?: string;
  group: "Ações" | "Páginas" | "Pessoas";
  href?: string;
  run?: () => void;
  icon?: LucideIcon;
  avatar?: string;
};

function normalize(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Busca rápida (Ctrl+K): pular para uma página ou para a agenda de uma pessoa. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { me, people, isAdmin, isManager } = useDirectory();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<Item[]>(() => {
    const actions: Item[] = [
      { id: "a-new", label: "Nova atividade", hint: "N", group: "Ações", run: () => openNewTask(), icon: Plus },
      { id: "a-note", label: "Anotação rápida", hint: "Alt+Shift+I", group: "Ações", run: openQuickInsight, icon: Lightbulb },
      ...(isAdmin
        ? [
            {
              id: "a-invite",
              label: "Convidar pessoas para a empresa",
              group: "Ações" as const,
              href: "/configuracoes?aba=empresa",
              icon: UserPlus,
            },
          ]
        : []),
      { id: "a-theme", label: "Alternar tema claro/escuro", group: "Ações", run: toggleTheme, icon: SunMoon },
      { id: "a-keys", label: "Atalhos de teclado", hint: "?", group: "Ações", run: () => setShortcutsOpen(true), icon: Keyboard },
      {
        id: "a-out",
        label: "Sair",
        group: "Ações",
        icon: LogOut,
        run: () => {
          void supabase.auth.signOut().then(() => navigate("/login"));
        },
      },
    ];

    const pages: Item[] = [];
    pages.push({ id: "p-home", label: "Início", group: "Páginas", href: "/inicio", icon: Home });
    if (me) pages.push({ id: "p-agenda", label: "Minha agenda", group: "Páginas", href: `/user/${me.id}`, icon: CalendarDays });
    pages.push({ id: "p-tasks", label: "Tarefas", group: "Páginas", href: "/tarefas", icon: ListChecks });
    if (isAdmin || isManager) pages.push({ id: "p-dash", label: "Dashboard", group: "Páginas", href: "/dashboard", icon: LayoutDashboard });
    if (isAdmin || isManager) pages.push({ id: "p-team", label: "Equipe", group: "Páginas", href: "/equipe", icon: UsersRound });
    pages.push({ id: "p-share", label: "Compartilhamentos", group: "Páginas", href: "/compartilhamentos", icon: Share2 });
    pages.push({ id: "p-links", label: "Links", group: "Páginas", href: "/links", icon: Link2 });
    if (isAdmin) pages.push({ id: "p-users", label: "Administração · usuários", group: "Páginas", href: "/admin/users", icon: Users });
    pages.push({ id: "p-settings", label: "Configurações", group: "Páginas", href: "/configuracoes", icon: Settings });
    pages.push({ id: "p-company", label: "Empresa", group: "Páginas", href: "/configuracoes?aba=empresa", icon: Building2 });

    const ppl: Item[] = people
      .filter((p) => p.id !== me?.id)
      .map((p) => ({
        id: `u-${p.id}`,
        label: p.nome,
        hint: roleLabel(p.role),
        group: "Pessoas",
        href: `/user/${p.id}`,
        avatar: initials(p.nome),
      }));

    const q = normalize(query.trim());
    const all = [...actions, ...pages, ...ppl];
    return q ? all.filter((i) => normalize(`${i.label} ${i.hint ?? ""}`).includes(q)) : all;
  }, [me, people, isAdmin, isManager, query, navigate]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => setActive(0), [query]);

  if (!open) return null;

  const go = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    if (item.run) item.run();
    else if (item.href) navigate(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[active]);
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  let lastGroup = "";

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/50 p-4 pt-[12vh]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-label="Buscar"
        className="w-full max-w-lg overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Buscar pessoa, página ou ação…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground focus-visible:outline-none"
            aria-label="Buscar pessoa, página ou ação"
          />
          <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-1.5" role="listbox">
          {items.length === 0 ? (
            <li className="px-3 py-8 text-center text-sm text-muted-foreground">Nada encontrado para "{query}".</li>
          ) : (
            items.map((item, idx) => {
              const header = item.group !== lastGroup ? item.group : null;
              lastGroup = item.group;
              const Icon = item.icon;
              return (
                <li key={item.id}>
                  {header ? (
                    <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-muted-foreground">{header}</div>
                  ) : null}
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === active}
                    onMouseEnter={() => setActive(idx)}
                    onClick={() => go(item)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm ${
                      idx === active ? "bg-muted text-foreground" : "text-foreground/90"
                    }`}
                  >
                    {Icon ? (
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    ) : (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
                        {item.avatar}
                      </span>
                    )}
                    <span className="truncate">{item.label}</span>
                    {item.hint && item.group === "Ações" ? (
                      <kbd className="ml-auto rounded border border-border bg-muted px-1.5 py-0.5 font-sans text-[10px] text-muted-foreground">
                        {item.hint}
                      </kbd>
                    ) : item.hint ? (
                      <span className="text-xs text-muted-foreground">{item.hint}</span>
                    ) : null}
                    {idx === active && !(item.hint && item.group === "Ações") ? (
                      <CornerDownLeft className="ml-auto h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                    ) : null}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
