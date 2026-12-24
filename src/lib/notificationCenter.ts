/**
 * Central de notificações: histórico do sino, preferências, o que já foi
 * avisado e envio para o sistema operacional.
 *
 * Tudo fica no navegador (localStorage), separado por pessoa: num computador
 * compartilhado, quem entra não vê os avisos de quem usou antes. Enquanto não
 * se sabe quem está logado (setNotificationUser), nada é lido nem gravado.
 */
import { useSyncExternalStore } from "react";

export type NotificationKind =
  | "reminder" // atividade com horário chegando
  | "briefing" // resumo da manhã
  | "wrapup" // fechamento do dia
  | "goal" // meta (OKR) perto do prazo
  | "share" // compartilhamento: pedido recebido ou resposta
  | "team" // gente nova na empresa
  | "billing" // teste grátis e pagamento
  | "sales" // contatos do site e empresas novas (dono da plataforma)
  | "system";

/** O que dá para resolver sem sair do aviso. */
export type NotificationAction =
  | { type: "task"; id: string; date: string; time: string | null; title: string }
  | { type: "share"; id: string };

export type NotificationStatus = "done" | "snoozed" | "accepted" | "declined";

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body?: string;
  /** Rota para abrir ao clicar (opcional). */
  href?: string;
  createdAt: number;
  read: boolean;
  action?: NotificationAction;
  /** O que gerou o aviso; o mesmo assunto não entra duas vezes no histórico. */
  key?: string;
  /** Como terminou, quando a pessoa resolveu pelo aviso (ou em outra tela). */
  status?: NotificationStatus;
  /** Complemento da situação. Ex.: "até 09:10". */
  statusNote?: string;
};

export type NotificationPrefs = {
  /** Lembrete antes de cada atividade com horário. */
  reminders: boolean;
  /** Minutos de antecedência (0 = na hora). */
  leadMin: number;
  briefing: boolean;
  /** "HH:MM": o resumo sai no primeiro acesso a partir deste horário. */
  briefingTime: string;
  wrapUp: boolean;
  /** "HH:MM" */
  wrapUpTime: string;
  goals: boolean;
  shareRequests: boolean;
  team: boolean;
  billing: boolean;
  sales: boolean;
  /** Tocar som nos avisos. */
  sound: boolean;
  /** Horário de silêncio: os avisos só ficam guardados no sino. */
  quiet: boolean;
  quietFrom: string;
  quietTo: string;
  quietWeekends: boolean;
  /** Silenciado até este momento (ms), pelo botão do sino. */
  mutedUntil: number | null;
};

export type Snooze = {
  taskId: string;
  date: string;
  time: string | null;
  title: string;
  /** Quando avisar de novo (ms). */
  at: number;
};

export const LEAD_OPTIONS = [0, 5, 10, 15, 30, 60] as const;
export const BRIEFING_TIMES = ["05:00", "06:00", "07:00", "08:00", "09:00"] as const;
export const WRAP_UP_TIMES = ["16:00", "16:30", "17:00", "17:30", "18:00", "19:00", "20:00", "21:00"] as const;

export const DEFAULT_PREFS: NotificationPrefs = {
  reminders: true,
  leadMin: 10,
  briefing: true,
  briefingTime: "07:00",
  wrapUp: true,
  wrapUpTime: "17:00",
  goals: true,
  shareRequests: true,
  team: true,
  billing: true,
  sales: true,
  sound: true,
  quiet: false,
  quietFrom: "19:00",
  quietTo: "07:00",
  quietWeekends: true,
  mutedUntil: null,
};

const PREFIX = "notif:v2:";
const MAX_ITEMS = 60;
/** Depois disso, o registro de "já avisado" não serve mais. */
const LOG_DAYS = 60;
const CHANGE_EVENT = "app-notifications-changed";

type Slot = "feed" | "prefs" | "log" | "snooze" | "seen";

/* ------------------------------------------------------------------ */
/* Pessoa logada                                                        */
/* ------------------------------------------------------------------ */

let scope: string | null = null;

function keyOf(slot: Slot): string | null {
  return scope ? `${PREFIX}${scope}:${slot}` : null;
}

/** Define de quem são os avisos. Chamar com null ao sair da conta. */
export function setNotificationUser(userId: string | null): void {
  if (userId === scope) return;
  scope = userId;
  if (scope) migrateLegacy();
  emitChange();
}

export function getNotificationUser(): string | null {
  return scope;
}

function emitChange() {
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function readJson<T>(slot: Slot, fallback: T): T {
  const key = keyOf(slot);
  if (!key) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(slot: Slot, value: unknown): void {
  const key = keyOf(slot);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem espaço ou sem permissão: o aviso na tela continua funcionando */
  }
}

/**
 * Versão antiga: uma lista só para o navegador inteiro. As preferências passam
 * para a pessoa atual; o histórico é descartado, porque podia ser de outra.
 */
function migrateLegacy(): void {
  try {
    const prefsKey = keyOf("prefs");
    const oldPrefs = localStorage.getItem("notif:prefs:v1");
    if (prefsKey && oldPrefs && !localStorage.getItem(prefsKey)) {
      localStorage.setItem(prefsKey, oldPrefs);
    }
    // Lista antes de mexer: gravar e apagar muda a ordem das chaves.
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i));
    for (const k of keys) {
      if (!k) continue;
      // O resumo de hoje já apareceu? Então não aparece de novo.
      if (k.startsWith("briefing:")) {
        markDelivered(k);
        localStorage.removeItem(k);
      } else if (k.startsWith("reminded:") || k === "notif:feed:v1" || k === "notif:prefs:v1") {
        localStorage.removeItem(k);
      } else if (k === "notif:seen-shares:v1") {
        const ids = JSON.parse(localStorage.getItem(k) || "[]");
        if (Array.isArray(ids)) ids.forEach((id) => markDelivered(`share:${id}`));
        localStorage.removeItem(k);
      }
    }
  } catch {
    /* sem armazenamento */
  }
}

/* ------------------------------------------------------------------ */
/* Histórico                                                            */
/* ------------------------------------------------------------------ */

export function getNotifications(): AppNotification[] {
  const raw = readJson<unknown>("feed", []);
  return Array.isArray(raw) ? (raw as AppNotification[]) : [];
}

function saveNotifications(items: AppNotification[]) {
  writeJson("feed", items.slice(0, MAX_ITEMS));
  emitChange();
}

export function addNotification(
  n: Omit<AppNotification, "id" | "createdAt" | "read">,
  now = Date.now()
): AppNotification {
  const item: AppNotification = {
    ...n,
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
    read: false,
  };
  // Um aviso por atividade, pedido ou assunto: o novo substitui o anterior.
  const same = (o: AppNotification) =>
    n.action ? o.action?.type === n.action.type && o.action.id === n.action.id : Boolean(n.key) && o.key === n.key;
  saveNotifications([item, ...getNotifications().filter((o) => !same(o))]);
  return item;
}

export function markRead(id: string): void {
  const items = getNotifications();
  if (!items.some((n) => n.id === id && !n.read)) return;
  saveNotifications(items.map((n) => (n.id === id ? { ...n, read: true } : n)));
}

export function markAllRead(): void {
  const items = getNotifications();
  if (items.every((n) => n.read)) return;
  saveNotifications(items.map((n) => ({ ...n, read: true })));
}

export function removeNotification(id: string): void {
  saveNotifications(getNotifications().filter((n) => n.id !== id));
}

/** Limpa o histórico e devolve o que havia (para o "Desfazer"). */
export function clearNotifications(): AppNotification[] {
  const items = getNotifications();
  saveNotifications([]);
  return items;
}

/** Devolve avisos ao histórico, mantendo a ordem por data e sem repetir. */
export function restoreNotifications(items: AppNotification[]): void {
  const current = getNotifications();
  const have = new Set(current.map((n) => n.id));
  saveNotifications(
    [...current, ...items.filter((n) => !have.has(n.id))].sort((a, b) => b.createdAt - a.createdAt)
  );
}

/** Marca como resolvidos todos os avisos da mesma atividade ou do mesmo pedido. */
export function resolveNotifications(
  target: { type: NotificationAction["type"]; id: string },
  status: NotificationStatus | undefined,
  statusNote?: string
): void {
  const items = getNotifications();
  let changed = false;
  const next = items.map((n) => {
    if (n.action?.type !== target.type || n.action.id !== target.id) return n;
    if (n.status === status && n.statusNote === statusNote) return n;
    changed = true;
    return { ...n, status, statusNote, read: status ? true : n.read };
  });
  if (changed) saveNotifications(next);
}

export function unreadCount(items = getNotifications()): number {
  return items.filter((n) => !n.read).length;
}

/** Avisos que chegaram depois da última vez que o sino foi aberto (número no sino). */
export function unseenCount(items = getNotifications(), seenAt = getSeenAt()): number {
  return items.filter((n) => !n.read && n.createdAt > seenAt).length;
}

export function getSeenAt(): number {
  const v = Number(readJson<unknown>("seen", 0));
  return Number.isFinite(v) ? v : 0;
}

export function markSeen(now = Date.now()): void {
  writeJson("seen", now);
  emitChange();
}

/** Assina mudanças (nesta aba e em outras abas). Retorna a função de cancelar. */
export function subscribeNotifications(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith(PREFIX)) cb();
  };
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

/* ------------------------------------------------------------------ */
/* Preferências                                                         */
/* ------------------------------------------------------------------ */

function timeOr(v: unknown, fallback: string): string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback;
}

export function getPrefs(): NotificationPrefs {
  const raw = readJson<Partial<NotificationPrefs> | null>("prefs", null);
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PREFS };
  const flag = (k: keyof NotificationPrefs) =>
    typeof raw[k] === "boolean" ? (raw[k] as boolean) : (DEFAULT_PREFS[k] as boolean);
  return {
    reminders: flag("reminders"),
    leadMin: (LEAD_OPTIONS as readonly number[]).includes(raw.leadMin as number)
      ? (raw.leadMin as number)
      : DEFAULT_PREFS.leadMin,
    briefing: flag("briefing"),
    briefingTime: timeOr(raw.briefingTime, DEFAULT_PREFS.briefingTime),
    wrapUp: flag("wrapUp"),
    wrapUpTime: timeOr(raw.wrapUpTime, DEFAULT_PREFS.wrapUpTime),
    goals: flag("goals"),
    shareRequests: flag("shareRequests"),
    team: flag("team"),
    billing: flag("billing"),
    sales: flag("sales"),
    sound: flag("sound"),
    quiet: flag("quiet"),
    quietFrom: timeOr(raw.quietFrom, DEFAULT_PREFS.quietFrom),
    quietTo: timeOr(raw.quietTo, DEFAULT_PREFS.quietTo),
    quietWeekends: flag("quietWeekends"),
    mutedUntil: typeof raw.mutedUntil === "number" ? raw.mutedUntil : null,
  };
}

export function setPrefs(patch: Partial<NotificationPrefs>): void {
  writeJson("prefs", { ...getPrefs(), ...patch });
  emitChange();
}

/* ------------------------------------------------------------------ */
/* O que já foi avisado                                                 */
/* ------------------------------------------------------------------ */

function readLog(): Record<string, number> {
  const raw = readJson<unknown>("log", {});
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, number>) : {};
}

export function wasDelivered(key: string): boolean {
  return key in readLog();
}

export function markDelivered(keys: string | string[], now = Date.now()): void {
  const log = readLog();
  for (const k of Array.isArray(keys) ? keys : [keys]) log[k] = now;
  const limit = now - LOG_DAYS * 86_400_000;
  for (const k of Object.keys(log)) {
    if (log[k] < limit && !k.startsWith("since:")) delete log[k];
  }
  writeJson("log", log);
}

/**
 * Marco inicial de um assunto ("a partir de quando" avisar). Na primeira vez é
 * agora: quem já estava na empresa antes não vira uma enxurrada de avisos.
 */
export function sinceMark(name: string, now = Date.now()): number {
  const key = `since:${name}`;
  const log = readLog();
  if (typeof log[key] === "number") return log[key];
  markDelivered(key, now);
  return now;
}

/* ------------------------------------------------------------------ */
/* Adiados                                                              */
/* ------------------------------------------------------------------ */

function readSnoozes(): Snooze[] {
  const raw = readJson<unknown>("snooze", []);
  return Array.isArray(raw) ? (raw as Snooze[]).filter((s) => s && typeof s.at === "number") : [];
}

/** Adia o lembrete de uma atividade (um por atividade: o último vale). */
export function addSnooze(s: Snooze): void {
  writeJson("snooze", [...readSnoozes().filter((x) => x.taskId !== s.taskId), s]);
}

export function removeSnooze(taskId: string): void {
  writeJson("snooze", readSnoozes().filter((x) => x.taskId !== taskId));
}

/** Tira da lista e devolve os adiados que já venceram. */
export function takeDueSnoozes(now = Date.now()): Snooze[] {
  const all = readSnoozes();
  const due = all.filter((s) => s.at <= now);
  if (due.length > 0) writeJson("snooze", all.filter((s) => s.at > now));
  return due;
}

/* ------------------------------------------------------------------ */
/* Para usar nas telas                                                  */
/* ------------------------------------------------------------------ */

export type NotificationState = {
  items: AppNotification[];
  prefs: NotificationPrefs;
  unread: number;
  unseen: number;
};

let cacheKey = "";
let cacheState: NotificationState = { items: [], prefs: { ...DEFAULT_PREFS }, unread: 0, unseen: 0 };

/** Retrato estável: só muda quando o armazenamento muda (exigência do useSyncExternalStore). */
export function notificationSnapshot(): NotificationState {
  const read = (slot: Slot) => {
    const k = keyOf(slot);
    try {
      return k ? localStorage.getItem(k) || "" : "";
    } catch {
      return "";
    }
  };
  const key = [scope ?? "", read("feed"), read("prefs"), read("seen")].join("\u0000");
  if (key !== cacheKey) {
    cacheKey = key;
    const items = getNotifications();
    cacheState = { items, prefs: getPrefs(), unread: unreadCount(items), unseen: unseenCount(items) };
  }
  return cacheState;
}

export function useNotificationCenter(): NotificationState {
  return useSyncExternalStore(subscribeNotifications, notificationSnapshot, notificationSnapshot);
}

/* ------------------------------------------------------------------ */
/* Notificação do sistema operacional                                   */
/* ------------------------------------------------------------------ */

export function systemNotificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

/** Clique numa notificação do sistema, repassado para o app aberto. */
export type SystemClick = {
  action: "open" | "complete" | "snooze";
  href?: string;
  task?: Extract<NotificationAction, { type: "task" }>;
};

export const SYSTEM_CLICK_EVENT = "app-system-notification-click";

/** `actions` existe nas notificações do service worker, mas não no tipo do DOM. */
type SwNotificationOptions = NotificationOptions & { actions?: { action: string; title: string }[] };

/**
 * Mostra uma notificação do sistema operacional, se permitida.
 * Usa o service worker quando existe (obrigatório no Chrome do Android, onde
 * `new Notification()` não funciona; e só ele aceita botões) e cai para a API
 * simples.
 */
export async function showSystemNotification(
  title: string,
  options: {
    body?: string;
    tag?: string;
    href?: string;
    /** Sem som do sistema. */
    silent?: boolean;
    task?: Extract<NotificationAction, { type: "task" }>;
  } = {}
): Promise<boolean> {
  if (!systemNotificationsSupported() || Notification.permission !== "granted") {
    return false;
  }
  const opts: SwNotificationOptions = {
    body: options.body,
    tag: options.tag,
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    lang: "pt-BR",
    silent: options.silent ?? false,
    data: { href: options.href || "/", task: options.task },
  };

  try {
    const reg =
      "serviceWorker" in navigator
        ? await navigator.serviceWorker.getRegistration()
        : undefined;
    if (reg) {
      const withActions = options.task
        ? {
            ...opts,
            actions: [
              { action: "complete", title: "Concluir" },
              { action: "snooze", title: "Lembrar em 10 min" },
            ],
          }
        : opts;
      await reg.showNotification(title, withActions);
      return true;
    }
  } catch {
    /* cai para a API simples */
  }

  try {
    const n = new Notification(title, opts);
    n.onclick = () => {
      window.focus();
      const detail: SystemClick = { action: "open", href: options.href, task: options.task };
      window.dispatchEvent(new CustomEvent(SYSTEM_CLICK_EVENT, { detail }));
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
