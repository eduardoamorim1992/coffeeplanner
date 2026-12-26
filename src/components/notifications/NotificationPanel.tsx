import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Bell, CheckCheck, CircleCheck, Clock3, Loader2, Settings, X } from "lucide-react";
import { KIND_STYLE, SUMMARY_NOTICE } from "@/components/notifications/kinds";
import { EmptyState } from "@/components/ui/Card";
import { useNotificationPermission } from "@/hooks/useNotificationPermission";
import { useNow } from "@/hooks/useNow";
import { completeTask, respondShare, snoozeTask } from "@/lib/notificationActions";
import {
  clearNotifications,
  markAllRead,
  markRead,
  markSeen,
  removeNotification,
  restoreNotifications,
  setPrefs,
  useNotificationCenter,
  type AppNotification,
} from "@/lib/notificationCenter";
import { groupByDay, relativeTime, tomorrowMorning } from "@/lib/notificationRules";
import { toIso } from "@/lib/tasks";
import { cn } from "@/lib/utils";

/** Embaixo do sino; no celular, de um lado ao outro da tela. */
function place(anchor: HTMLElement | null): CSSProperties {
  const r = anchor?.getBoundingClientRect();
  const top = Math.round((r?.bottom ?? 48) + 6);
  if (window.innerWidth < 640) return { top, left: 8, right: 8, maxHeight: `calc(100dvh - ${top + 8}px)` };
  return {
    top,
    right: Math.max(8, Math.round(window.innerWidth - (r?.right ?? 0))),
    width: 400,
    maxHeight: `min(640px, calc(100dvh - ${top + 16}px))`,
  };
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function NotificationPanel({
  anchor,
  onClose,
}: {
  anchor: RefObject<HTMLButtonElement>;
  /** `returnFocus`: devolve o foco ao sino (fechou pelo teclado). */
  onClose: (returnFocus: boolean) => void;
}) {
  const navigate = useNavigate();
  const { items, prefs, unread, unseen } = useNotificationCenter();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const { invite, reachesClosed, request, busy } = useNotificationPermission();
  const now = useNow(30_000);
  const panelRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>(() => place(anchor.current));

  // Aberto = visto: o número do sino zera, mas o que não foi lido continua marcado.
  useEffect(() => {
    if (unseen > 0) markSeen();
  }, [unseen]);

  // A lista já mostra tudo: os avisos soltos na tela só ficariam na frente dela.
  useEffect(() => {
    const shown = new Set([SUMMARY_NOTICE, ...items.map((n) => n.id)]);
    for (const t of toast.getToasts()) if (shown.has(String(t.id))) toast.dismiss(t.id);
  }, [items]);

  useLayoutEffect(() => {
    const update = () => setStyle(place(anchor.current));
    window.addEventListener("resize", update);
    panelRef.current?.focus({ preventScroll: true });
    return () => window.removeEventListener("resize", update);
  }, [anchor]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !anchor.current?.contains(t)) onClose(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose(true);
        return;
      }
      // O painel fica no fim da página: ao passar da borda, volta para o sino.
      const panel = panelRef.current;
      if (e.key !== "Tab" || !panel?.contains(document.activeElement)) return;
      const list = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));
      const edge = e.shiftKey ? list[0] : list[list.length - 1];
      if (document.activeElement === edge || (e.shiftKey && document.activeElement === panel)) {
        e.preventDefault();
        onClose(true);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [anchor, onClose]);

  const open = (n: AppNotification) => {
    markRead(n.id);
    if (!n.href) return;
    onClose(false);
    navigate(n.href);
  };

  const clearAll = () => {
    const removed = clearNotifications();
    toast("Notificações limpas", { action: { label: "Desfazer", onClick: () => restoreNotifications(removed) } });
  };

  const list = onlyUnread ? items.filter((n) => !n.read) : items;
  const muted = prefs.mutedUntil && prefs.mutedUntil > now.getTime() ? new Date(prefs.mutedUntil) : null;

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Notificações"
      tabIndex={-1}
      style={style}
      className="fixed z-[90] flex flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl shadow-black/30 outline-none focus-visible:outline-none"
    >
      <div className="flex items-center gap-1 px-4 pb-2 pt-3">
        <h2 className="mr-auto text-sm font-semibold">Notificações</h2>
        {unread > 0 ? (
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <CheckCheck className="h-3.5 w-3.5" aria-hidden />
            Marcar como lidas
          </button>
        ) : null}
        <Link
          to="/configuracoes?aba=notificacoes"
          onClick={() => onClose(false)}
          aria-label="Configurar notificações"
          title="Configurar notificações"
          className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Settings className="h-4 w-4" aria-hidden />
        </Link>
      </div>

      {items.length > 0 ? (
        <div className="flex gap-1 px-4 pb-2.5" role="group" aria-label="Mostrar">
          {[
            { value: false, label: "Todas" },
            { value: true, label: unread > 0 ? `Não lidas (${unread})` : "Não lidas" },
          ].map((o) => (
            <button
              key={o.label}
              type="button"
              aria-pressed={onlyUnread === o.value}
              onClick={() => setOnlyUnread(o.value)}
              className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                onlyUnread === o.value ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : null}

      {invite ? (
        <div className="flex items-center justify-between gap-3 border-t border-border bg-primary/5 px-4 py-2.5 text-xs">
          <span className="text-muted-foreground">
            Seja avisado mesmo com o {reachesClosed ? "Coffe Planner fechado." : "sistema em segundo plano."}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void request()}
            className="h-7 shrink-0 rounded-md bg-primary px-3 font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {busy ? "Ativando…" : "Ativar"}
          </button>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-border">
        {list.length === 0 ? (
          <EmptyState
            icon={onlyUnread ? <CheckCheck /> : <Bell />}
            title={onlyUnread ? "Você já viu tudo" : "Nenhum aviso por enquanto"}
            description={
              onlyUnread
                ? undefined
                : "Lembretes das atividades, resumo do dia e pedidos da equipe aparecem aqui."
            }
          />
        ) : (
          groupByDay(list, now).map((g) => (
            <section key={g.label} aria-label={g.label}>
              <h3 className="sticky top-0 z-20 bg-popover px-4 py-1.5 text-[11px] font-medium text-muted-foreground">
                {g.label}
              </h3>
              <ul className="divide-y divide-border/60">
                {g.items.map((n) => (
                  <Item key={n.id} n={n} now={now} onOpen={open} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <div className="flex min-h-11 items-center gap-1 border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
        {muted ? (
          <>
            <span className="px-1">
              Silenciadas até{" "}
              {toIso(muted) === toIso(now)
                ? muted.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
                : "amanhã cedo"}
            </span>
            <FooterButton onClick={() => setPrefs({ mutedUntil: null })}>Reativar</FooterButton>
          </>
        ) : (
          <>
            <span className="px-1">Silenciar</span>
            <FooterButton onClick={() => setPrefs({ mutedUntil: Date.now() + 60 * 60_000 })}>por 1 hora</FooterButton>
            <FooterButton onClick={() => setPrefs({ mutedUntil: tomorrowMorning() })}>até amanhã</FooterButton>
          </>
        )}
        {items.length > 0 ? (
          <FooterButton className="ml-auto" onClick={clearAll}>
            Limpar tudo
          </FooterButton>
        ) : null}
      </div>
    </div>,
    document.body
  );
}

function FooterButton({
  onClick,
  children,
  className = "",
}: {
  onClick: () => void;
  children: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-8 rounded-md px-2 font-medium text-foreground transition-colors hover:bg-muted ${className}`}
    >
      {children}
    </button>
  );
}

const actionClass =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 sm:h-7";

function Item({ n, now, onOpen }: { n: AppNotification; now: Date; onOpen: (n: AppNotification) => void }) {
  const [busy, setBusy] = useState(false);
  const { icon: Icon, tile } = KIND_STYLE[n.kind] ?? KIND_STYLE.system;
  // Lembrete de ontem não se conclui daqui: o clique leva às atrasadas.
  const task = n.action?.type === "task" && n.status !== "done" && n.action.date === toIso(now) ? n.action : null;
  const share = n.action?.type === "share" && !n.status ? n.action : null;

  const answer = async (accept: boolean) => {
    if (!share) return;
    setBusy(true);
    await respondShare(share.id, accept);
    setBusy(false);
  };

  return (
    <li
      className={cn(
        "group relative flex gap-3 px-4 py-3 transition-colors hover:bg-muted/50",
        !n.read && "bg-primary/[0.05]"
      )}
    >
      <span className={`relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tile}`}>
        <Icon className="h-4 w-4" aria-hidden />
        {!n.read ? (
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-popover" aria-hidden />
        ) : null}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          {/* O botão ocupa a linha toda; as ações ficam por cima dele. */}
          <button
            type="button"
            onClick={() => onOpen(n)}
            className="min-w-0 flex-1 break-words text-left text-[13px] font-medium leading-snug outline-none after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {!n.read ? <span className="sr-only">Não lida: </span> : null}
            {n.title}
          </button>
          <time
            dateTime={new Date(n.createdAt).toISOString()}
            className="shrink-0 pt-px text-[11px] text-muted-foreground"
          >
            {relativeTime(n.createdAt, now)}
          </time>
        </div>
        {n.body ? <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{n.body}</p> : null}

        {n.status ? <Status n={n} /> : null}

        {task || share ? (
          <div className="relative z-10 mt-2 flex w-fit flex-wrap gap-1.5">
            {task ? (
              <>
                <button type="button" className={actionClass} onClick={() => void completeTask(task)}>
                  Concluir
                </button>
                {n.status !== "snoozed" ? (
                  <button type="button" className={actionClass} onClick={() => snoozeTask(task)}>
                    Lembrar em 10 min
                  </button>
                ) : null}
              </>
            ) : null}
            {share ? (
              <>
                <button type="button" className={actionClass} disabled={busy} onClick={() => void answer(true)}>
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : null}
                  Aceitar
                </button>
                <button type="button" className={actionClass} disabled={busy} onClick={() => void answer(false)}>
                  Recusar
                </button>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => removeNotification(n.id)}
        aria-label={`Remover o aviso "${n.title}"`}
        title="Remover"
        className="relative z-10 -mr-2 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </li>
  );
}

function Status({ n }: { n: AppNotification }) {
  const ok = n.status === "done" || n.status === "accepted";
  const text =
    n.status === "done"
      ? "Concluída"
      : n.status === "snoozed"
        ? `Vou lembrar às ${n.statusNote ?? ""}`.trim()
        : n.status === "accepted"
          ? "Você aceitou"
          : "Você recusou";
  const Icon = n.status === "snoozed" ? Clock3 : ok ? CircleCheck : X;
  return (
    <p
      className={`mt-1.5 inline-flex items-center gap-1 text-xs font-medium ${
        ok ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
      }`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {text}
    </p>
  );
}
