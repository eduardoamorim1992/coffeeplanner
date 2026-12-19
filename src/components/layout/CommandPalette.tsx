import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CalendarDays,
  CornerDownLeft,
  KeyRound,
  LayoutDashboard,
  Search,
  Share2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { initials, roleLabel, useDirectory } from "@/lib/teamDirectory";

type Item = {
  id: string;
  label: string;
  hint?: string;
  group: "Páginas" | "Pessoas";
  href: string;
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
    const pages: Item[] = [];
    if (me) pages.push({ id: "p-agenda", label: "Minha agenda", group: "Páginas", href: `/user/${me.id}`, icon: CalendarDays });
    if (isAdmin || isManager) pages.push({ id: "p-dash", label: "Dashboard", group: "Páginas", href: "/dashboard", icon: LayoutDashboard });
    pages.push({ id: "p-share", label: "Compartilhamentos", group: "Páginas", href: "/compartilhamentos", icon: Share2 });
    if (isAdmin) pages.push({ id: "p-users", label: "Usuários e contatos", group: "Páginas", href: "/admin/users", icon: Users });
    pages.push({ id: "p-pass", label: "Alterar senha", group: "Páginas", href: "/alterar-senha", icon: KeyRound });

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
    const all = [...pages, ...ppl];
    return q ? all.filter((i) => normalize(`${i.label} ${i.hint ?? ""}`).includes(q)) : all;
  }, [me, people, isAdmin, isManager, query]);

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
    navigate(item.href);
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
            placeholder="Buscar pessoa ou página…"
            className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground focus-visible:outline-none"
            aria-label="Buscar pessoa ou página"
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
                    {item.hint ? <span className="text-xs text-muted-foreground">{item.hint}</span> : null}
                    {idx === active ? (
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
