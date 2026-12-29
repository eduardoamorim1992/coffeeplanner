/**
 * Motor das notificações. Busca os dados, aplica as regras
 * (notificationRules.ts) e escolhe onde cada aviso aparece:
 *  - sistema na frente: aviso na tela;
 *  - sistema aberto em segundo plano: notificação do computador ou do celular;
 *  - silenciado: só no sino.
 * Todo aviso fica guardado no sino.
 *
 * Com o sistema fechado, quem avisa é o servidor, para quem ativou os avisos no
 * aparelho (notificationPush.ts). Para essas pessoas, em segundo plano a tela
 * dá a vez a ele, porque ele alcança também o celular.
 */
import type { User } from "@supabase/supabase-js";
import {
  assignedDrafts,
  dailyDrafts,
  fetchShares,
  goalDrafts,
  shareDrafts,
  teamDrafts,
} from "../../api/_lib/notificationData";
import { supabase } from "@/lib/supabase";
import { playNotificationChime } from "@/lib/playNotificationChime";
import { touchPresence } from "@/lib/presence";
import {
  isMissingFunction,
  listPlatformOrganizations,
  mapContext,
  type OrgContext,
} from "@/lib/organization";
import { emitTasksChanged, fetchTasks, getMyProfile, onTasksChanged, todayIso } from "@/lib/tasks";
import {
  addNotification,
  dropSnoozes,
  dueSnoozes,
  getNotifications,
  getPrefs,
  markDelivered,
  removeNotification,
  resolveNotifications,
  setNotificationUser,
  showSystemNotification,
  sinceMark,
  wasDelivered,
  type AppNotification,
  type NotificationPrefs,
} from "@/lib/notificationCenter";
import {
  beat,
  claimNotices,
  clearSnooze,
  forgetThisDevice,
  isPushActive,
  isPushHere,
  keepFromServer,
  pushSince,
  reportDelivered,
  setPushUser,
  syncPush,
  wakePush,
  watchPrefs,
} from "@/lib/notificationPush";
import {
  billingAlerts,
  canReceive,
  dueReminders,
  isQuiet,
  justTypedKeys,
  newsSince,
  salesAlerts,
  snoozedReminders,
  type Draft,
  type ShareLite,
  type TaskLite,
} from "@/lib/notificationRules";
import type { UserRow } from "@/types/db";

/** De quanto em quanto tempo conferir os horários (conta feita no navegador). */
const TICK_MS = 20_000;
/** De quanto em quanto tempo buscar as atividades de hoje e os pedidos. */
const TASKS_EVERY_MS = 3 * 60_000;
/** Metas, equipe, plano e vendas mudam devagar. */
const SLOW_EVERY_MS = 15 * 60_000;
/** Antes de avisar, confirma com o banco se a lista tiver mais que isto. */
const FRESH_MS = 30_000;
/** Mais avisos do que isto de uma vez viram um resumo. */
const MAX_AT_ONCE = 3;
/** No celular, três avisos tomam metade da tela. */
const MAX_AT_ONCE_PHONE = 2;
/** Sem mexer em nada por este tempo, a pessoa provavelmente não está olhando. */
const IDLE_MS = 3 * 60_000;
/** Em segundo plano, quanto esperar pelo servidor antes de a tela avisar por conta própria. */
const SERVER_FIRST_MS = 150_000;

const HOME = "/inicio";

export { canReceive };

/* ------------------------------------------------------------------ */
/* Várias abas: quem avisa é a que está em uso                          */
/* ------------------------------------------------------------------ */

const IN_USE_KEY = "notif:tab-in-use";

function inUse(): boolean {
  return document.visibilityState === "visible" && document.hasFocus();
}

function markInUse(value: boolean): void {
  try {
    if (value) localStorage.setItem(IN_USE_KEY, String(Date.now()));
    else localStorage.removeItem(IN_USE_KEY);
  } catch {
    /* sem armazenamento: cada aba avisa por si */
  }
}

function anotherTabInUse(): boolean {
  if (inUse()) return false;
  try {
    return Date.now() - Number(localStorage.getItem(IN_USE_KEY) || 0) < TICK_MS * 2;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Entrega                                                              */
/* ------------------------------------------------------------------ */

export type EngineUi = {
  /** A tela atual é de dentro do sistema? (login, site etc. ficam de fora) */
  active: () => boolean;
  /** Aviso na tela. */
  show: (n: AppNotification) => void;
  /** Um aviso só para vários. */
  summary: (text: string) => void;
};

/**
 * Guarda no histórico e mostra os avisos novos. Devolve quantos a pessoa não
 * tinha como ver agora (sistema em segundo plano e notificações desligadas).
 */
export async function deliver(drafts: Draft[], ui: EngineUi, prefs: NotificationPrefs): Promise<number> {
  const fresh = drafts.filter((d) => !wasDelivered(d.keys[0]));
  if (fresh.length === 0) return 0;
  markDelivered(fresh.flatMap((d) => d.keys));
  const items = fresh.map(({ keys, ...d }) => addNotification({ ...d, key: keys[0] }));
  if (isQuiet(prefs)) return 0;

  const max = window.innerWidth < 768 ? MAX_AT_ONCE_PHONE : MAX_AT_ONCE;
  const shown = items.length > max ? items.slice(0, max - 1) : items;
  const rest = items.length - shown.length;

  const onScreen = () => {
    shown.forEach(ui.show);
    if (rest > 0) ui.summary(`Mais ${rest} avisos no sino`);
    if (prefs.sound) playNotificationChime();
  };
  if (inUse()) {
    onScreen();
    return 0;
  }

  // Em outra janela ou em outra aba: a notificação do sistema alcança a pessoa.
  const sent = await Promise.all(
    shown.map((n) =>
      showSystemNotification(n.title, {
        body: n.body,
        tag: n.key,
        href: n.href,
        silent: !prefs.sound,
        task: n.action?.type === "task" ? n.action : undefined,
      })
    )
  );
  if (sent.some(Boolean)) {
    if (rest > 0) void showSystemNotification(`Mais ${rest} avisos`, { tag: "resumo", href: HOME, silent: true });
    return 0;
  }
  if (document.visibilityState === "visible") {
    onScreen();
    return 0;
  }
  return items.length;
}

/* ------------------------------------------------------------------ */
/* Histórico em dia com o que mudou em outras telas                     */
/* ------------------------------------------------------------------ */

export function syncTaskNotices(tasks: TaskLite[], iso: string): void {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  for (const n of getNotifications()) {
    if (n.action?.type !== "task" || n.action.date !== iso) continue;
    const t = byId.get(n.action.id);
    const target = { type: "task" as const, id: n.action.id };
    if (!t) removeNotification(n.id); // excluída ou movida para outro dia
    else if (t.completed && n.status !== "done") resolveNotifications(target, "done");
    else if (!t.completed && n.status === "done") resolveNotifications(target, undefined);
  }
}

function syncShareNotices(rows: ShareLite[], meId: string): void {
  for (const r of rows) {
    if (r.target_id !== meId || r.status === "pending") continue;
    resolveNotifications({ type: "share", id: r.id }, r.status === "approved" ? "accepted" : "declined");
  }
}

/* ------------------------------------------------------------------ */
/* Motor                                                                */
/* ------------------------------------------------------------------ */

type Session = { authId: string; me: UserRow; org: OrgContext | null; at: number };

/** Direto do banco: não mexe no contexto que as telas estão usando. */
async function fetchContext(): Promise<OrgContext | null> {
  const { data, error } = await supabase.rpc("my_context");
  if (isMissingFunction(error)) return null; // banco sem multiempresa
  if (error) throw error;
  return mapContext(data);
}

/** Chamar para o motor parar. `wake` confere na hora, sem esperar o próximo ciclo. */
export type Engine = (() => void) & { wake: () => void };

export function startNotificationEngine(ui: EngineUi): Engine {
  let stopped = false;
  let user: User | null = null;
  let session: Session | null = null;
  let tasks: TaskLite[] = [];
  let tasksDay = "";
  let tasksAt = 0;
  let slowAt = 0;
  let missed = 0;
  let changedHere = false;
  let running = false;
  let queued = false;
  let lastInput = Date.now();
  /** Avisos que estão esperando o servidor: chave → desde quando. */
  const waiting = new Map<string, number>();

  /* ---------- dados ---------- */

  async function loadToday(s: Session): Promise<void> {
    const iso = todayIso();
    const next: TaskLite[] = await fetchTasks({ userIds: [s.me.id], from: iso, to: iso });
    if (changedHere && tasksDay === iso) {
      markDelivered(justTypedKeys(tasks, next, new Date(), getPrefs().leadMin));
    }
    changedHere = false;
    tasks = next;
    tasksDay = iso;
    tasksAt = Date.now();
    syncTaskNotices(next, iso);
  }

  /** Desde quando algo deste assunto é novidade. Em aparelho novo, vale o dia em que a pessoa ativou os avisos. */
  const since = (name: string) => newsSince(Math.min(sinceMark(name), pushSince() ?? Infinity));

  async function shares(s: Session, prefs: NotificationPrefs): Promise<Draft[]> {
    const from = since("shares");
    const rows = await fetchShares(supabase, s.me.id);
    syncShareNotices(rows, s.me.id);
    if (!prefs.shareRequests) return [];
    return shareDrafts(supabase, {
      meId: s.me.id,
      rows,
      since: from,
      isNew: (drafts) => drafts.filter((d) => !wasDelivered(d.keys[0])),
    });
  }

  async function assigned(s: Session, prefs: NotificationPrefs): Promise<Draft[]> {
    if (!prefs.assigned) return [];
    // O marco dos pedidos já existe em quem usa o sistema: um novo deixaria de fora o que chegou antes dele.
    return assignedDrafts(supabase, { meId: s.me.id, today: todayIso(), since: since("shares"), sent: wasDelivered });
  }

  /** As telas abertas buscam de novo o que chegou de fora. O motor já sabe, e nada disso foi digitado aqui. */
  let refreshing = false;
  function refreshScreens(): void {
    refreshing = true;
    emitTasksChanged();
    refreshing = false;
  }

  async function daily(s: Session, prefs: NotificationPrefs): Promise<Draft[]> {
    const { drafts, nothing } = await dailyDrafts(supabase, {
      meId: s.me.id,
      prefs,
      tasks,
      now: new Date(),
      done: wasDelivered,
    });
    if (nothing.length > 0) markDelivered(nothing);
    return drafts;
  }

  async function salesDrafts(s: Session): Promise<Draft[]> {
    const from = since("sales");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const [leads, orgs] = await Promise.all([
      fetch("/api/leads", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (Array.isArray(d?.leads) ? d.leads : []))
        .catch(() => []),
      listPlatformOrganizations().catch(() => []),
    ]);
    return salesAlerts({ leads, orgs: orgs.filter((o) => o.id !== s.org?.organization?.id), since: from });
  }

  async function slowDrafts(s: Session, prefs: NotificationPrefs): Promise<Draft[]> {
    const jobs: Promise<Draft[]>[] = [];
    if (prefs.goals) jobs.push(goalDrafts(supabase, { meId: s.me.id, today: todayIso(), since: since("goals") }));
    if (s.me.role === "admin") {
      if (prefs.team) {
        const organizationId = s.org?.organization?.id;
        jobs.push(teamDrafts(supabase, { meId: s.me.id, organizationId, since: since("team") }));
      }
      if (prefs.billing) jobs.push(Promise.resolve(billingAlerts(s.org?.organization ?? null)));
    }
    if (s.org?.isPlatformAdmin && prefs.sales) jobs.push(salesDrafts(s));
    // Um assunto que falhar não atrapalha os outros.
    const done = await Promise.allSettled(jobs);
    return done.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  }

  /* ---------- ciclo ---------- */

  /** Quem é a pessoa e a empresa dela; relê de tempos em tempos (cargo, pagamento). */
  async function identify(): Promise<Session | null> {
    const u = user;
    if (!u) return null;
    if (session && Date.now() - session.at < SLOW_EVERY_MS) return session;
    const [me, org] = await Promise.all([getMyProfile(), fetchContext()]);
    if (stopped || !me || user?.id !== u.id) return null;
    session = { authId: u.id, me, org, at: Date.now() };
    return session;
  }

  async function cycle(): Promise<void> {
    if (!user) return;
    if (document.visibilityState === "visible") void touchPresence();
    if (!ui.active()) return;
    if (inUse()) markInUse(true);
    if (anotherTabInUse() || navigator.onLine === false) return;

    const s = await identify();
    if (!s || !canReceive(s.me, s.org)) return;
    await syncPush(s.me.id);
    const server = isPushActive();
    const here = inUse() && (!server || Date.now() - lastInput < IDLE_MS);
    // Aparelho que não foi ativado continua avisando pela aba, além dos ativados.
    const alone = server && !here && !isPushHere();
    if (here) {
      beat(true);
      waiting.clear();
    }
    const prefs = getPrefs();
    const drafts: Draft[] = [];

    if (tasksDay !== todayIso() || Date.now() - tasksAt > TASKS_EVERY_MS) {
      await loadToday(s);
      drafts.push(...(await shares(s, prefs).catch(() => [])), ...(await assigned(s, prefs).catch(() => [])));
    }
    drafts.push(...(await daily(s, prefs).catch(() => [])));
    if (Date.now() - slowAt > SLOW_EVERY_MS) {
      slowAt = Date.now();
      drafts.push(...(await slowDrafts(s, prefs)));
    }

    const reminders = () =>
      prefs.reminders
        ? dueReminders({ tasks, now: new Date(), leadMin: prefs.leadMin, href: HOME, sent: wasDelivered })
        : [];
    // Vai avisar com uma lista de alguns minutos atrás? Confere antes.
    if (reminders().length > 0 && Date.now() - tasksAt > FRESH_MS) await loadToday(s);

    if (server) await reportDelivered(s.me.id);

    if (stopped || session !== s) return;
    const snoozed = dueSnoozes();
    drafts.unshift(...reminders(), ...snoozedReminders(snoozed, tasks, HOME));
    const fresh = drafts.filter((d) => !wasDelivered(d.keys[0]));
    const ready = server && !here && !alone ? fresh.filter((d) => serverHadTime(d.keys[0])) : fresh;
    const mine = server && !alone ? await claimNotices(s.me.id, ready, here) : ready;
    if (stopped || session !== s) return;
    missed += await deliver(mine, ui, prefs);
    if (mine.some((d) => d.kind === "task")) refreshScreens();
    if (alone) keepFromServer(mine.flatMap((d) => d.keys));

    const held = new Set(fresh.filter((d) => !ready.includes(d)).flatMap((d) => d.keys));
    const settled = snoozed.filter((z) => !held.has(`snooze:${z.taskId}:${z.at}`));
    dropSnoozes(settled);
    if (!alone) settled.forEach((z) => clearSnooze(z.taskId, z.at));
  }

  /** O servidor avisa na hora; se em dois minutos e meio não avisou, algo falhou e a tela assume. */
  function serverHadTime(key: string): boolean {
    const from = waiting.get(key) ?? Date.now();
    waiting.set(key, from);
    return Date.now() - from >= SERVER_FIRST_MS;
  }

  async function run(): Promise<void> {
    if (running) {
      queued = true;
      return;
    }
    running = true;
    try {
      do {
        queued = false;
        await cycle();
      } while (queued && !stopped);
    } catch {
      /* sem conexão: tenta no próximo ciclo */
    } finally {
      running = false;
    }
  }

  function setUser(next: User | null): void {
    if (next?.id === user?.id) return;
    user = next;
    session = null;
    tasks = [];
    tasksDay = "";
    tasksAt = slowAt = missed = 0;
    waiting.clear();
    setNotificationUser(next?.id ?? null);
    setPushUser(null);
    void run();
  }

  /* ---------- eventos ---------- */

  function onReturn(): void {
    if (!inUse() || !ui.active()) return;
    markInUse(true);
    if (missed > 0) {
      ui.summary(missed === 1 ? "1 aviso enquanto você estava fora" : `${missed} avisos enquanto você estava fora`);
      missed = 0;
    }
    if (Date.now() - tasksAt > 60_000) tasksAt = 0;
    if (Date.now() - slowAt > 5 * 60_000) slowAt = 0;
    lastInput = Date.now();
    wakePush(true);
    void run();
  }

  /** Parou de usar: os avisos passam a ir para os aparelhos sem esperar o sinal vencer. */
  let leaving: number | undefined;
  function onLeave(): void {
    if (inUse()) return;
    markInUse(false);
    window.clearTimeout(leaving);
    const away = () => !inUse() && !anotherTabInUse();
    // Trocar de janela rapidinho, ou passar para outra aba do sistema, não conta.
    // Escondido, o celular congela a página logo: aí não dá para esperar tanto.
    leaving = window.setTimeout(() => away() && beat(false), document.visibilityState === "hidden" ? 300 : 1500);
  }
  const onClose = () => !anotherTabInUse() && beat(false);
  const onInput = () => (lastInput = Date.now());
  const INPUTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

  function onWorker(e: MessageEvent): void {
    if (e.data?.type !== "push") return;
    refreshScreens();
    wakePush();
    void run();
  }

  let debounce: number | undefined;
  const offTasks = onTasksChanged(() => {
    if (refreshing) return;
    window.clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      changedHere = true;
      tasksAt = 0;
      void run();
    }, 400);
  });

  void supabase.auth.getSession().then(({ data, error }) => {
    if (stopped) return;
    if (data.session) setUser(data.session.user);
    // Saiu, e a página mudou antes de avisar o servidor. Com erro (sem internet), a conta continua aqui.
    else if (!error) void forgetThisDevice();
  });
  const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
    // Fora do callback: o Supabase trava se for chamado de dentro dele.
    window.setTimeout(() => {
      if (stopped) return;
      setUser(s?.user ?? null);
      // Saiu da conta, por qualquer caminho: este aparelho para de receber.
      if (event === "SIGNED_OUT") void forgetThisDevice();
    }, 0);
  });
  const offPrefs = watchPrefs();
  const timer = window.setInterval(() => void run(), TICK_MS);
  window.addEventListener("focus", onReturn);
  window.addEventListener("blur", onLeave);
  window.addEventListener("online", onReturn);
  document.addEventListener("visibilitychange", onReturn);
  document.addEventListener("visibilitychange", onLeave);
  window.addEventListener("pagehide", onClose);
  for (const name of INPUTS) window.addEventListener(name, onInput, { passive: true, capture: true });
  const worker = "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
  worker?.addEventListener("message", onWorker);

  const stop = () => {
    stopped = true;
    window.clearInterval(timer);
    window.clearTimeout(debounce);
    window.clearTimeout(leaving);
    offTasks();
    offPrefs();
    sub.subscription.unsubscribe();
    window.removeEventListener("focus", onReturn);
    window.removeEventListener("blur", onLeave);
    window.removeEventListener("online", onReturn);
    document.removeEventListener("visibilitychange", onReturn);
    document.removeEventListener("visibilitychange", onLeave);
    window.removeEventListener("pagehide", onClose);
    for (const name of INPUTS) window.removeEventListener(name, onInput, { capture: true });
    worker?.removeEventListener("message", onWorker);
  };
  return Object.assign(stop, { wake: () => void run() });
}
