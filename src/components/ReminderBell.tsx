import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  BellOff,
  CalendarClock,
  CalendarDays,
  Info,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  LEAD_OPTIONS,
  addNotification,
  clearNotifications,
  getNotifications,
  getPrefs,
  markAllRead,
  setPrefs,
  showSystemNotification,
  subscribeNotifications,
  systemNotificationsSupported,
  unreadCount,
  type AppNotification,
  type NotificationKind,
} from "@/lib/notificationCenter";
import { playNotificationChime } from "@/lib/playNotificationChime";

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  reminder: CalendarClock,
  briefing: CalendarDays,
  share: Users,
  system: Info,
};

/** "agora", "há 5 min", "há 2 h", "ontem", "12/12". */
function relativeTime(ts: number): string {
  const diffMin = Math.round((Date.now() - ts) / 60000);
  if (diffMin < 1) return "agora";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `há ${diffH} h`;
  if (diffH < 48) return "ontem";
  return new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/* Snapshot estável para useSyncExternalStore (só muda quando o storage muda). */
let cachedRaw = "";
let cachedItems: AppNotification[] = [];
function feedSnapshot(): AppNotification[] {
  const raw = localStorage.getItem("notif:feed:v1") || "";
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = getNotifications();
  }
  return cachedItems;
}

let cachedPrefsRaw = "";
let cachedPrefs = getPrefs();
function prefsSnapshot() {
  const raw = localStorage.getItem("notif:prefs:v1") || "";
  if (raw !== cachedPrefsRaw) {
    cachedPrefsRaw = raw;
    cachedPrefs = getPrefs();
  }
  return cachedPrefs;
}

/** Sininho do cabeçalho: central de notificações + preferências. */
export function ReminderBell() {
  const navigate = useNavigate();
  const supported = systemNotificationsSupported();
  const [perm, setPerm] = useState<NotificationPermission>(
    supported ? Notification.permission : "denied"
  );
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const items = useSyncExternalStore(subscribeNotifications, feedSnapshot);
  const prefs = useSyncExternalStore(subscribeNotifications, prefsSnapshot);
  const unread = unreadCount(items);

  // Fecha ao clicar fora / Esc; ao fechar, marca tudo como lido.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      markAllRead();
    };
  }, [open]);

  const requestPermission = async () => {
    if (!supported) return;
    if (perm === "denied") {
      toast.error("Notificações bloqueadas. Libere no cadeado 🔒 ao lado do endereço do site.");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPerm(result);
      if (result === "granted") {
        toast.success("Notificações do sistema ativadas.");
      }
    } catch {
      toast.error("Não foi possível ativar as notificações.");
    }
  };

  const sendTest = async () => {
    addNotification({
      kind: "system",
      title: "Notificação de teste",
      body: "Assim chegam os seus lembretes.",
    });
    const shown = await showSystemNotification("Teste do CoffePlanner", {
      body: "Assim chegam os seus lembretes.",
      tag: "teste",
    });
    if (prefs.sound) playNotificationChime();
    toast.info("Notificação de teste", {
      description: shown
        ? "Enviada também para o sistema operacional."
        : "Só aparece aqui no app: ative as notificações do sistema para receber fora dele.",
    });
  };

  const openItem = (n: AppNotification) => {
    setOpen(false);
    if (n.href) navigate(n.href);
  };

  const Icon = perm === "denied" && supported ? BellOff : Bell;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unread > 0 ? `Notificações (${unread} não lidas)` : "Notificações"}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Notificações"
        className="touch-target relative rounded-lg bg-muted p-1.5 text-foreground transition hover:bg-primary/15 hover:text-primary sm:p-2"
      >
        <Icon className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-background">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : supported && perm === "default" ? (
          <span
            className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary ring-2 ring-background"
            aria-hidden
          />
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notificações"
          className="absolute right-0 z-50 mt-2 w-[min(92vw,22rem)] overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-black/40"
        >
          {/* Cabeçalho */}
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold text-foreground">Notificações</p>
            {items.length > 0 ? (
              <button
                type="button"
                onClick={clearNotifications}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Limpar
              </button>
            ) : null}
          </div>

          {/* Permissão do sistema */}
          {supported && perm !== "granted" ? (
            <div className="border-b border-border bg-primary/5 px-4 py-3 text-xs">
              {perm === "default" ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">
                    Receba os lembretes mesmo com o app em segundo plano.
                  </span>
                  <button
                    type="button"
                    onClick={requestPermission}
                    className="shrink-0 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:opacity-90"
                  >
                    Ativar
                  </button>
                </div>
              ) : (
                <span className="text-muted-foreground">
                  Notificações do sistema bloqueadas. Libere no cadeado 🔒 ao lado do endereço do site.
                </span>
              )}
            </div>
          ) : null}

          {/* Lista */}
          <ul className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma notificação por enquanto.
                <br />
                <span className="text-xs">
                  Lembretes dos seus compromissos aparecem aqui.
                </span>
              </li>
            ) : (
              items.map((n) => {
                const KindIcon = KIND_ICON[n.kind] ?? Info;
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => openItem(n)}
                      className={cn(
                        "flex w-full gap-3 px-4 py-3 text-left transition hover:bg-muted/60",
                        !n.read && "bg-primary/5"
                      )}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <KindIcon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {n.title}
                          </span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {relativeTime(n.createdAt)}
                          </span>
                        </span>
                        {n.body ? (
                          <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                            {n.body}
                          </span>
                        ) : null}
                      </span>
                      {!n.read ? (
                        <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="Não lida" />
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          {/* Preferências */}
          <div className="space-y-2.5 border-t border-border px-4 py-3 text-xs">
            <label className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Avisar antes do compromisso</span>
              <select
                value={prefs.leadMin}
                onChange={(e) => setPrefs({ leadMin: Number(e.target.value) })}
                className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs text-foreground"
              >
                {LEAD_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} min` : "1 hora"}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-muted-foreground">Som nos avisos</span>
              <input
                type="checkbox"
                checked={prefs.sound}
                onChange={(e) => setPrefs({ sound: e.target.checked })}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-muted-foreground">Pedidos de compartilhamento</span>
              <input
                type="checkbox"
                checked={prefs.shareRequests}
                onChange={(e) => setPrefs({ shareRequests: e.target.checked })}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
            </label>
            <button
              type="button"
              onClick={sendTest}
              className="w-full rounded-lg border border-border py-1.5 font-medium text-foreground hover:bg-muted"
            >
              Enviar notificação de teste
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
