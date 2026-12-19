/**
 * Central de notificações do app: histórico (para não perder avisos),
 * preferências do usuário e envio de notificações do sistema.
 * Tudo fica no navegador (localStorage), por usuário do dispositivo.
 */

export type NotificationKind = "reminder" | "briefing" | "share" | "system";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  /** Rota para abrir ao clicar (opcional). */
  href?: string;
  createdAt: number;
  read: boolean;
};

export type NotificationPrefs = {
  /** Minutos de antecedência dos lembretes. */
  leadMin: number;
  /** Tocar som nos avisos. */
  sound: boolean;
  /** Avisar sobre pedidos de compartilhamento recebidos. */
  shareRequests: boolean;
};

export const LEAD_OPTIONS = [5, 10, 15, 30, 60] as const;

const FEED_KEY = "notif:feed:v1";
const PREFS_KEY = "notif:prefs:v1";
const MAX_ITEMS = 50;
const CHANGE_EVENT = "app-notifications-changed";

const DEFAULT_PREFS: NotificationPrefs = {
  leadMin: 10,
  sound: true,
  shareRequests: true,
};

function emitChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/* ---------------- Histórico ---------------- */

export function getNotifications(): AppNotification[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FEED_KEY) || "[]");
    return Array.isArray(raw) ? (raw as AppNotification[]) : [];
  } catch {
    return [];
  }
}

function saveNotifications(items: AppNotification[]) {
  localStorage.setItem(FEED_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  emitChange();
}

export function addNotification(
  n: Omit<AppNotification, "id" | "createdAt" | "read">
): AppNotification {
  const item: AppNotification = {
    ...n,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    read: false,
  };
  saveNotifications([item, ...getNotifications()]);
  return item;
}

export function markAllRead() {
  const items = getNotifications();
  if (items.every((n) => n.read)) return;
  saveNotifications(items.map((n) => ({ ...n, read: true })));
}

export function clearNotifications() {
  saveNotifications([]);
}

export function unreadCount(items = getNotifications()): number {
  return items.filter((n) => !n.read).length;
}

/** Assina mudanças (nesta aba e em outras abas). Retorna a função de cancelar. */
export function subscribeNotifications(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === FEED_KEY || e.key === PREFS_KEY) cb();
  };
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/* ---------------- Preferências ---------------- */

export function getPrefs(): NotificationPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    return { ...DEFAULT_PREFS, ...(raw && typeof raw === "object" ? raw : {}) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function setPrefs(patch: Partial<NotificationPrefs>) {
  localStorage.setItem(PREFS_KEY, JSON.stringify({ ...getPrefs(), ...patch }));
  emitChange();
}

/* ---------------- Notificação do sistema ---------------- */

export function systemNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/**
 * Mostra uma notificação do sistema operacional, se permitida.
 * Usa o service worker quando existe (obrigatório no Chrome do Android,
 * onde `new Notification()` não funciona) e cai para a API simples.
 */
export async function showSystemNotification(
  title: string,
  options: { body?: string; tag?: string; href?: string } = {}
): Promise<boolean> {
  if (!systemNotificationsSupported() || Notification.permission !== "granted") {
    return false;
  }
  const opts: NotificationOptions = {
    body: options.body,
    tag: options.tag,
    icon: "/coffee.svg",
    badge: "/coffee.svg",
    silent: true, // o som é tocado pelo app, conforme a preferência
    data: { href: options.href || "/" },
  };

  try {
    const reg =
      "serviceWorker" in navigator
        ? await navigator.serviceWorker.getRegistration()
        : undefined;
    if (reg) {
      await reg.showNotification(title, opts);
      return true;
    }
  } catch {
    /* cai para a API simples */
  }

  try {
    const n = new Notification(title, opts);
    n.onclick = () => {
      window.focus();
      if (options.href) window.location.assign(options.href);
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
