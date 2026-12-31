import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  Building2,
  CalendarDays,
  Circle,
  CircleCheck,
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
  Sprout,
  Palette,
  SunMoon,
  UserPlus,
  UsersRound,
  Users,
  type LucideIcon,
  Link2,
} from "lucide-react";
import { initials, roleLabel, useDirectory } from "@/lib/teamDirectory";
import { openEditTask, openNewTask, openNotifications, openQuickInsight, setShortcutsOpen } from "@/lib/uiStore";
import {
  addDaysIso,
  cleanTitle,
  fetchTasks,
  getMyProfile,
  matchTasks,
  normalizeTime,
  relativeDayLabel,
  todayIso,
} from "@/lib/tasks";
import { useDialogKeys } from "@/hooks/useDialogKeys";
import type { AtividadeRow } from "@/types/db";
import { toggleTheme } from "@/hooks/useTheme";
import { signOutHere } from "@/lib/signOut";
import { useVillage } from "@/lib/village/store";

type Item = {
  id: string;
  label: string;
  hint?: string;
  group: "Atividades" | "Ações" | "Páginas" | "Pessoas";
  href?: string;
  run?: () => void;
  icon?: LucideIcon;
  avatar?: string;
};

function normalize(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Busca rápida (Ctrl+K): abrir uma atividade, uma página ou a agenda de uma pessoa. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { me, people, isAdmin, isManager } = useDirectory();
  const village = Boolean(useVillage());
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [tasks, setTasks] = useState<AtividadeRow[]>([]);
  useDialogKeys(open, panelRef, onClose, "input");

  // Ao abrir, um mês para cada lado; quando a pessoa digita, um ano.
  const days = open ? (query.trim().length >= 2 ? 365 : 30) : 0;
  const loadedDays = useRef(0);
  useEffect(() => {
    if (!days) loadedDays.current = 0;
    if (days <= loadedDays.current) return;
    let alive = true;
    (async () => {
      const profile = await getMyProfile();
      if (!profile) return;
      const today = todayIso();
      const rows = await fetchTasks({ userIds: [profile.id], from: addDaysIso(today, -days), to: addDaysIso(today, days) });
      if (!alive) return;
      loadedDays.current = days;
      setTasks(rows);
    })().catch(() => {
      /* sem as atividades, a busca ainda acha páginas e pessoas */
    });
    return () => {
      alive = false;
    };
  }, [days]);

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
      { id: "a-bell", label: "Ver notificações", group: "Ações", run: openNotifications, icon: Bell },
      { id: "a-theme", label: "Alternar modo claro/escuro", group: "Ações", run: toggleTheme, icon: SunMoon },
      { id: "a-look", label: "Mudar o tema", group: "Ações", href: "/configuracoes?aba=preferencias", icon: Palette },
      { id: "a-keys", label: "Atalhos de teclado", hint: "?", group: "Ações", run: () => setShortcutsOpen(true), icon: Keyboard },
      {
        id: "a-out",
        label: "Sair",
        group: "Ações",
        icon: LogOut,
        run: () => {
          void signOutHere().then((out) => out && navigate("/login"));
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
    if (village) pages.push({ id: "p-village", label: "Sua vila", group: "Páginas", href: "/vila", icon: Sprout });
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
    if (!q) return all;
    const today = todayIso();
    const found: Item[] = matchTasks(tasks, query, today).map((t) => {
      const time = normalizeTime(t.hora);
      return {
        id: `t-${t.id}`,
        label: cleanTitle(t.titulo),
        hint: `${relativeDayLabel(t.data, today)}${time ? `, ${time}` : ""}${t.completed ? " · concluída" : ""}`,
        group: "Atividades",
        run: () => openEditTask(t),
        icon: t.completed ? CircleCheck : Circle,
      };
    });
    return [...found, ...all.filter((i) => normalize(`${i.label} ${i.hint ?? ""}`).includes(q))];
  }, [me, people, isAdmin, isManager, village, query, navigate, tasks]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
    }
  }, [open]);

  useEffect(() => setActive(0), [query]);

  // Com as setas, a opção marcada acompanha a rolagem.
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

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
    }
  };

  let lastGroup = "";

  // Fora da barra do topo: o desfoque dela prenderia o fundo escuro ali dentro.
  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-start justify-center bg-black/55 p-4 pt-[8vh] sm:pt-[12vh]" onMouseDown={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Buscar"
        className="panel w-full max-w-lg overflow-hidden bg-popover text-popover-foreground shadow-dialog"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Buscar atividade, pessoa ou página…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground focus-visible:outline-none"
            aria-label="Buscar atividade, pessoa ou página"
            role="combobox"
            aria-expanded="true"
            aria-controls="busca-opcoes"
            aria-activedescendant={items[active] ? `busca-${items[active].id}` : undefined}
            autoComplete="off"
          />
          <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">Esc</kbd>
        </div>
        <ul ref={listRef} id="busca-opcoes" className="max-h-[50vh] overflow-y-auto p-1.5" role="listbox" aria-label="Resultados">
          {items.length === 0 ? (
            <li role="presentation" className="px-3 py-8 text-center text-sm text-muted-foreground">
              Nada encontrado para "{query}".
            </li>
          ) : (
            items.map((item, idx) => {
              const header = item.group !== lastGroup ? item.group : null;
              lastGroup = item.group;
              const Icon = item.icon;
              return (
                <li key={item.id} role="presentation">
                  {header ? (
                    <div className="px-2.5 pb-1 pt-2 text-[11px] font-medium text-muted-foreground" aria-hidden>
                      {header}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    id={`busca-${item.id}`}
                    role="option"
                    tabIndex={-1}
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
                      <span className="shrink-0 text-xs text-muted-foreground">{item.hint}</span>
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
    </div>,
    document.body
  );
}
