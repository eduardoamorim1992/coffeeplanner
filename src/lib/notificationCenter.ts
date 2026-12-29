/**
 * Central de notificações: histórico do sino, preferências, o que já foi
 * avisado e envio para o sistema operacional.
 *
 * Tudo fica no navegador (localStorage), separado por pessoa: num computador
 * compartilhado, quem entra não vê os avisos de quem usou antes. Enquanto não
 * se sabe quem está logado (setNotificationUser), nada é lido nem gravado.
 * Quem ativou os avisos no aparelho tem uma cópia no banco, mantida em dia por
 * notificationPush.ts.
 */
import { useSyncExternalStore } from "react";
import {
  DEFAULT_PREFS,
  parsePrefs,
  type NotificationAction,
  type NotificationKind,
  type NotificationPrefs,
} from "../../api/_lib/notificationRules";

export {
  BRIEFING_TIMES,
  DEFAULT_PREFS,
  LEAD_OPTIONS,
  WRAP_UP_TIMES,
  type NotificationAction,
  type NotificationKind,
  type NotificationPrefs,
} from "../../api/_lib/notificationRules";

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

export type Snooze = {
  taskId: string;
  date: string;
  time: string | null;
  title: string;
  /** Quando avisar de novo (ms). */
  at: number;
  /** O servidor já sabe (só para quem ativou os avisos em algum aparelho). */
  saved?: boolean;
};

const PREFIX = "notif:v2:";
const MAX_ITEMS = 60;
/** Depois disso, o registro de "já avisado" não serve mais. */
const LOG_DAYS = 60;
const CHANGE_EVENT = "app-notifications-changed";
const PREFS_EDITED = "app-notification-prefs-edited";

type Slot = "feed" | "prefs" | "log" | "snooze" | "seen" | "push";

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
  saveNotifications([item, ...getNotifications().filter((o) => !sameSubject(o, item))]);
  return item;
}

function sameSubject(a: AppNotification, b: AppNotification): boolean {
  if (b.action) return a.action?.type === b.action.type && a.action.id === b.action.id;
  return Boolean(b.key) && a.key === b.key;
}

/** Aviso que chegou por outro caminho: pelo aparelho ou por outra tela. */
export type RemoteNotice = {
  key: string;
  kind: NotificationKind | null;
  /** null = assunto resolvido sem aviso. */
  title: string | null;
  body: string | null;
  href: string | null;
  action: NotificationAction | null;
  /** Já apareceu dentro do sistema, em outro lugar. */
  na_tela: boolean;
  created_at: string;
};

/** Traz para o sino o que ainda não está nele. `markedAt`: ver markDelivered. */
export function importNotifications(rows: RemoteNotice[], markedAt = Date.now()): void {
  const fresh = rows.filter((r) => !wasDelivered(r.key));
  if (fresh.length === 0) return;
  markDelivered(fresh.map((r) => r.key), markedAt);
  let items = getNotifications();
  for (const r of fresh) {
    if (!r.title) continue;
    const item: AppNotification = {
      id: `r-${r.key}`,
      kind: r.kind ?? "system",
      title: r.title,
      body: r.body ?? undefined,
      href: r.href ?? undefined,
      action: r.action ?? undefined,
      key: r.key,
      createdAt: new Date(r.created_at).getTime(),
      read: r.na_tela,
    };
    if (items.some((o) => sameSubject(o, item) && o.createdAt >= item.createdAt)) continue;
    items = [item, ...items.filter((o) => !sameSubject(o, item))];
  }
  saveNotifications(items.sort((a, b) => b.createdAt - a.createdAt));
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

export function getPrefs(): NotificationPrefs {
  return parsePrefs(readJson<unknown>("prefs", null));
}

export function setPrefs(patch: Partial<NotificationPrefs>): void {
  writeJson("prefs", { ...getPrefs(), ...patch });
  emitChange();
  window.dispatchEvent(new Event(PREFS_EDITED));
}

/** A pessoa mudou uma escolha nesta aba. Retorna a função de cancelar. */
export function onPrefsEdited(cb: () => void): () => void {
  window.addEventListener(PREFS_EDITED, cb);
  return () => window.removeEventListener(PREFS_EDITED, cb);
}

/** Escolhas feitas em outro aparelho. O som é deste aqui e não muda. */
export function adoptPrefs(saved: unknown): void {
  const mine = getPrefs();
  const next = { ...parsePrefs(saved), sound: mine.sound };
  if (JSON.stringify(next) === JSON.stringify(mine)) return;
  writeJson("prefs", next);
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

/** O que foi avisado aqui depois de `after`, para contar ao servidor. */
export function deliveredAfter(after: number): string[] {
  return Object.entries(readLog())
    .filter(([k, at]) => at > after && /^(reminder|snooze|briefing|wrapup|task|goal|share|share-answer|approval|joined|billing|lead|org):/.test(k))
    .map(([k]) => k);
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

/** Adiados que já venceram. Continuam na lista até o aviso sair (dropSnoozes). */
export function dueSnoozes(now = Date.now()): Snooze[] {
  return readSnoozes().filter((s) => s.at <= now);
}

/** Tira da lista os que já foram tratados. Se a pessoa adiou de novo, o novo fica. */
export function dropSnoozes(done: Pick<Snooze, "taskId" | "at">[]): void {
  if (done.length === 0) return;
  writeJson("snooze", readSnoozes().filter((s) => !done.some((d) => d.taskId === s.taskId && d.at === s.at)));
}

/** O servidor recebeu este adiamento. */
export function snoozeSaved(done: Pick<Snooze, "taskId" | "at">): void {
  writeJson("snooze", readSnoozes().map((s) => (s.taskId === done.taskId && s.at === done.at ? { ...s, saved: true } : s)));
}

/** Passa a valer a lista do servidor. Os que ele ainda não conhece continuam aqui e são devolvidos. */
export function mergeSnoozes(rows: { taskId: string; at: number }[]): Snooze[] {
  const mine = readSnoozes();
  const unknown = mine.filter((s) => !s.saved && !rows.some((r) => r.taskId === s.taskId && r.at === s.at));
  const skip = new Set(unknown.map((s) => s.taskId));
  const known = rows.filter((r) => !skip.has(r.taskId)).map((r) => ({ ...r, date: "", time: null, title: "", saved: true }));
  if (mine.length + known.length > 0) writeJson("snooze", [...unknown, ...known]);
  return unknown;
}

/* ------------------------------------------------------------------ */
/* Avisos no aparelho (notificationPush.ts)                             */
/* ------------------------------------------------------------------ */

/** O que este navegador lembra sobre os avisos no aparelho, por pessoa. */
export type PushMemo = {
  /** O que a pessoa escolheu neste navegador. Sem escolha, ele não é inscrito. */
  choice?: "on" | "off";
  /** Inscrição que este navegador fez por último. */
  id?: string;
  endpoint?: string;
  /** O navegador está se inscrevendo, a pedido desta página ou de outra, desde este momento (ms). */
  askedAt?: number;
  /** Até quando o servidor já sabe o que foi avisado aqui (ms). */
  sentAt?: number;
  /** Até onde o registro do servidor já foi lido (ms). */
  readAt?: number;
  /** Escolhas mudadas aqui que ainda não chegaram ao servidor. */
  unsaved?: boolean;
};

export function getPushMemo(): PushMemo {
  const raw = readJson<PushMemo | null>("push", null);
  return raw && typeof raw === "object" ? raw : {};
}

export function setPushMemo(patch: Partial<PushMemo>): void {
  writeJson("push", { ...getPushMemo(), ...patch });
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

/** Existem nas notificações, mas não no tipo do DOM. */
type SwNotificationOptions = NotificationOptions & { renotify?: boolean; actions?: { action: string; title: string }[] };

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
    // O segundo teste aparece de novo, em vez de só trocar o primeiro na lista de avisos.
    renotify: options.tag === "teste",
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
