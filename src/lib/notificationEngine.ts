/**
 * Motor das notificações. Busca os dados, aplica as regras
 * (notificationRules.ts) e escolhe onde cada aviso aparece:
 *  - sistema na frente: aviso na tela;
 *  - sistema aberto em segundo plano: notificação do computador ou do celular;
 *  - silenciado: só no sino.
 * Todo aviso fica guardado no sino. Só funciona com o sistema aberto.
 */
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { playNotificationChime } from "@/lib/playNotificationChime";
import { touchPresence } from "@/lib/presence";
import {
  billingAccess,
  isMissingFunction,
  listPlatformOrganizations,
  mapContext,
  type OrgContext,
} from "@/lib/organization";
import { addDaysIso, fetchTasks, getMyProfile, onTasksChanged, summarizeTasks, toIso, todayIso } from "@/lib/tasks";
import {
  addNotification,
  getNotifications,
  getPrefs,
  markDelivered,
  removeNotification,
  resolveNotifications,
  setNotificationUser,
  showSystemNotification,
  sinceMark,
  takeDueSnoozes,
  wasDelivered,
  type AppNotification,
  type NotificationPrefs,
} from "@/lib/notificationCenter";
import {
  billingAlerts,
  briefing,
  dueReminders,
  goalAlerts,
  isPast,
  isQuiet,
  justTypedKeys,
  lastWorkday,
  salesAlerts,
  shareAlerts,
  snoozedReminders,
  teamAlerts,
  wrapUp,
  type Draft,
  type GoalLite,
  type PersonLite,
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

const HOME = "/inicio";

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

/** Pessoa sem acesso (aguardando aprovação, empresa suspensa ou sem pagamento) não recebe avisos. */
export function canReceive(me: Pick<UserRow, "aprovado" | "role">, org: OrgContext | null): boolean {
  if (me.aprovado === false && me.role !== "admin") return false;
  if (!org || org.isPlatformAdmin) return true;
  if (!org.organization || org.organization.status === "suspensa") return false;
  return billingAccess(org.organization) === "ok";
}

export function startNotificationEngine(ui: EngineUi): () => void {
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

  async function briefingDraft(s: Session, now: Date): Promise<Draft | null> {
    const iso = toIso(now);
    const { iso: workday, label } = lastWorkday(iso);
    const [late, managed] = await Promise.all([
      supabase
        .from("atividades")
        .select("id", { count: "exact", head: true })
        .eq("user_id", s.me.id)
        .eq("completed", false)
        .gte("data", addDaysIso(iso, -90))
        .lt("data", iso),
      supabase.from("user_managers").select("user_id").eq("manager_id", s.me.id),
    ]);
    if (late.error) throw late.error;
    const ids = ((managed.data as { user_id: string }[] | null) ?? []).map((r) => r.user_id);
    const team = summarizeTasks(await fetchTasks({ userIds: ids, from: workday, to: workday }));
    return briefing({
      tasks,
      overdue: late.count ?? 0,
      now,
      team: { total: team.total, done: team.completed, label },
    });
  }

  /** Resumo da manhã e fechamento: cada um é avaliado uma vez por dia. */
  async function dailyDrafts(s: Session, prefs: NotificationPrefs, now: Date): Promise<Draft[]> {
    const iso = toIso(now);
    const out: (Draft | null)[] = [];
    const closing = prefs.wrapUp && isPast(prefs.wrapUpTime, now);
    if (prefs.briefing && isPast(prefs.briefingTime, now) && !wasDelivered(`briefing:${iso}`)) {
      // Primeiro acesso só no fim do dia: o fechamento já diz tudo.
      const d = closing ? null : await briefingDraft(s, now);
      if (d) out.push(d);
      else markDelivered(`briefing:${iso}`);
    }
    if (closing && !wasDelivered(`wrapup:${iso}`)) {
      const d = wrapUp({ tasks, now });
      if (d) out.push(d);
      else markDelivered(`wrapup:${iso}`);
    }
    return out.filter((d): d is Draft => d !== null);
  }

  async function shareDrafts(s: Session, prefs: NotificationPrefs): Promise<Draft[]> {
    const since = sinceMark("shares");
    const { data, error } = await supabase
      .from("activity_share_requests")
      .select("id, requester_id, target_id, status, responded_at")
      .or(`target_id.eq.${s.me.id},requester_id.eq.${s.me.id}`);
    if (error) throw error;
    const rows = (data as ShareLite[] | null) ?? [];
    syncShareNotices(rows, s.me.id);
    if (!prefs.shareRequests) return [];

    const pick = (names: Map<string, string | null>) =>
      shareAlerts({ rows, meId: s.me.id, names, since }).filter((d) => !wasDelivered(d.keys[0]));
    if (pick(new Map()).length === 0) return [];
    // Só busca os nomes quando há o que avisar.
    const ids = [...new Set(rows.flatMap((r) => [r.requester_id, r.target_id]))].filter((id) => id !== s.me.id);
    const { data: people } = await supabase.from("users").select("id, nome").in("id", ids);
    return pick(new Map(((people as PersonLite[] | null) ?? []).map((p) => [p.id, p.nome])));
  }

  async function goalDrafts(s: Session): Promise<Draft[]> {
    const iso = todayIso();
    const { data, error } = await supabase
      .from("okrs")
      .select("id, objective, target_date, completed")
      .in("user_id", [...new Set([s.me.id, s.authId])])
      .gte("target_date", addDaysIso(iso, -7))
      .lte("target_date", addDaysIso(iso, 7));
    if (error) throw error;
    const open = ((data as (GoalLite & { completed: boolean | null })[] | null) ?? []).filter((g) => !g.completed);
    return goalAlerts(open, iso, `/user/${s.me.id}?ver=okrs`);
  }

  async function teamDrafts(s: Session): Promise<Draft[]> {
    const since = sinceMark("team");
    let q = supabase
      .from("users")
      .select("id, nome, aprovado, created_at")
      .or(`aprovado.eq.false,created_at.gt."${new Date(since).toISOString()}"`);
    // O dono da plataforma enxerga outras empresas; aqui só interessa a dele.
    if (s.org?.organization) q = q.eq("organization_id", s.org.organization.id);
    const { data, error } = await q;
    if (error) throw error;
    return teamAlerts((data as PersonLite[] | null) ?? [], s.me.id, since);
  }

  async function salesDrafts(s: Session): Promise<Draft[]> {
    const since = sinceMark("sales");
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    const [leads, orgs] = await Promise.all([
      fetch("/api/leads", { headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (Array.isArray(d?.leads) ? d.leads : []))
        .catch(() => []),
      listPlatformOrganizations().catch(() => []),
    ]);
    return salesAlerts({ leads, orgs: orgs.filter((o) => o.id !== s.org?.organization?.id), since });
  }

  async function slowDrafts(s: Session, prefs: NotificationPrefs): Promise<Draft[]> {
    const jobs: Promise<Draft[]>[] = [];
    if (prefs.goals) jobs.push(goalDrafts(s));
    if (s.me.role === "admin") {
      if (prefs.team) jobs.push(teamDrafts(s));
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
    const prefs = getPrefs();
    const drafts: Draft[] = [];

    if (tasksDay !== todayIso() || Date.now() - tasksAt > TASKS_EVERY_MS) {
      await loadToday(s);
      drafts.push(...(await shareDrafts(s, prefs).catch(() => [])));
    }
    drafts.push(...(await dailyDrafts(s, prefs, new Date()).catch(() => [])));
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

    if (stopped || session !== s) return;
    drafts.unshift(...reminders(), ...snoozedReminders(takeDueSnoozes(), tasks, HOME));
    missed += await deliver(drafts, ui, prefs);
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
    setNotificationUser(next?.id ?? null);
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
    void run();
  }
  const onLeave = () => markInUse(false);

  let debounce: number | undefined;
  const offTasks = onTasksChanged(() => {
    window.clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      changedHere = true;
      tasksAt = 0;
      void run();
    }, 400);
  });

  void supabase.auth.getSession().then(({ data }) => {
    if (!stopped && data.session) setUser(data.session.user);
  });
  const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
    // Fora do callback: o Supabase trava se for chamado de dentro dele.
    window.setTimeout(() => !stopped && setUser(s?.user ?? null), 0);
  });
  const timer = window.setInterval(() => void run(), TICK_MS);
  window.addEventListener("focus", onReturn);
  window.addEventListener("blur", onLeave);
  window.addEventListener("online", onReturn);
  document.addEventListener("visibilitychange", onReturn);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    window.clearTimeout(debounce);
    offTasks();
    sub.subscription.unsubscribe();
    window.removeEventListener("focus", onReturn);
    window.removeEventListener("blur", onLeave);
    window.removeEventListener("online", onReturn);
    document.removeEventListener("visibilitychange", onReturn);
  };
}
