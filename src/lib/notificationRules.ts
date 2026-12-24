/**
 * Regras das notificações: dado o que está no banco e a hora, quais avisos
 * devem sair. Só funções puras (testes em notificationRules.test.ts); quem
 * busca os dados e entrega os avisos é o motor (notificationEngine.ts).
 */
import { addDaysIso, cleanTitle, isWorkday, normalizePriority, normalizeTime, parseIso, toIso } from "@/lib/tasks";
import type {
  AppNotification,
  NotificationAction,
  NotificationKind,
  NotificationPrefs,
  Snooze,
} from "@/lib/notificationCenter";

/** Aviso pronto para entregar. */
export type Draft = {
  /** Chaves do que está sendo avisado; cada uma só é avisada uma vez. */
  keys: string[];
  kind: NotificationKind;
  title: string;
  body?: string;
  href?: string;
  action?: NotificationAction;
};

export type TaskLite = {
  id: string;
  titulo: string | null;
  hora: string | null;
  data: string;
  completed: boolean;
  prioridade?: string | null;
};

export type GoalLite = { id: string; objective: string | null; target_date: string | null };

export type ShareLite = {
  id: string;
  requester_id: string;
  target_id: string;
  status: string;
  responded_at?: string | null;
};

export type PersonLite = { id: string; nome: string | null; aprovado?: boolean | null; created_at?: string | null };

/** Quem abre o sistema um pouco depois da hora ainda recebe o lembrete. */
const LATE_MIN = 15;

export function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** "08:30" → 510; vazio ou inválido → null. */
export function parseMinutes(hora: string | null | undefined): number | null {
  const t = normalizeTime(hora);
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function titleOf(t: Pick<TaskLite, "titulo">): string {
  return cleanTitle(t.titulo).trim() || "Atividade";
}

/** "A, B, C e mais 2" */
export function listTitles(titles: string[], max = 3): string {
  if (titles.length <= max) return titles.join(", ");
  return `${titles.slice(0, max).join(", ")} e mais ${titles.length - max}`;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/* ------------------------------------------------------------------ */
/* Silêncio                                                             */
/* ------------------------------------------------------------------ */

/** Está no horário de silêncio (ou silenciado pelo sino)? */
export function isQuiet(
  prefs: Pick<NotificationPrefs, "quiet" | "quietFrom" | "quietTo" | "quietWeekends" | "mutedUntil">,
  now: Date = new Date()
): boolean {
  if (prefs.mutedUntil && prefs.mutedUntil > now.getTime()) return true;
  if (!prefs.quiet) return false;
  const day = now.getDay();
  if (prefs.quietWeekends && (day === 0 || day === 6)) return true;
  const from = parseMinutes(prefs.quietFrom);
  const to = parseMinutes(prefs.quietTo);
  if (from === null || to === null || from === to) return false;
  const min = minutesOfDay(now);
  // Das 19:00 às 07:00 atravessa a meia-noite.
  return from < to ? min >= from && min < to : min >= from || min < to;
}

/** Amanhã às 06:00: até quando vale o "silenciar até amanhã". */
export function tomorrowMorning(now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6, 0, 0, 0).getTime();
}

/* ------------------------------------------------------------------ */
/* Atividades                                                           */
/* ------------------------------------------------------------------ */

function whenText(diff: number, hora: string): string {
  if (diff === 0) return `Agora, às ${hora}`;
  if (diff < 0) return `Começou há ${-diff} min, às ${hora}`;
  return `${diff === 60 ? "Em 1 hora" : `Em ${diff} min`}, às ${hora}`;
}

export function reminderKey(t: Pick<TaskLite, "id" | "data" | "hora">): string {
  return `reminder:${t.data}:${t.id}:${normalizeTime(t.hora) ?? ""}`;
}

/** Já está na hora de lembrar desta atividade? */
function isDue(t: TaskLite, min: number, leadMin: number): boolean {
  if (t.completed) return false;
  const at = parseMinutes(t.hora);
  if (at === null) return false;
  const diff = at - min;
  return diff <= leadMin && diff >= -LATE_MIN;
}

/**
 * Lembretes que não fazem sentido: a pessoa acabou de criar (ou de mudar o
 * horário de) uma atividade que já está em cima da hora. Reuniões importadas
 * do calendário ficam de fora, porque ninguém acabou de digitá-las.
 */
export function justTypedKeys(before: TaskLite[], after: TaskLite[], now: Date, leadMin: number): string[] {
  const known = new Set(before.map(reminderKey));
  const min = minutesOfDay(now);
  return after
    .filter((t) => isDue(t, min, leadMin) && !known.has(reminderKey(t)))
    .filter((t) => !/^\[(Outlook|ICS)\]/.test(t.titulo || ""))
    .map(reminderKey);
}

/**
 * Lembretes de atividades com horário. Várias no mesmo horário viram um aviso
 * só, para não tocar três vezes seguidas.
 */
export function dueReminders(opts: {
  tasks: TaskLite[];
  now: Date;
  leadMin: number;
  href: string;
  sent: (key: string) => boolean;
}): Draft[] {
  const min = minutesOfDay(opts.now);
  const byTime = new Map<string, TaskLite[]>();
  for (const t of opts.tasks) {
    const hora = normalizeTime(t.hora);
    if (hora === null || !isDue(t, min, opts.leadMin) || opts.sent(reminderKey(t))) continue;
    byTime.set(hora, [...(byTime.get(hora) ?? []), t]);
  }

  return [...byTime.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([hora, group]): Draft => {
      const when = whenText((parseMinutes(hora) as number) - min, hora);
      if (group.length > 1) {
        return {
          keys: group.map(reminderKey),
          kind: "reminder",
          title: `${group.length} atividades às ${hora}`,
          body: `${when}: ${listTitles(group.map(titleOf))}`,
          href: opts.href,
        };
      }
      const t = group[0];
      const alta = normalizePriority(t.prioridade) === "alta";
      return {
        keys: [reminderKey(t)],
        kind: "reminder",
        title: titleOf(t),
        body: alta ? `${when} · Prioridade alta` : when,
        href: opts.href,
        action: { type: "task", id: t.id, date: t.data, time: hora, title: titleOf(t) },
      };
    });
}

/** Lembretes adiados que venceram (só os que ainda estão pendentes hoje). */
export function snoozedReminders(due: Snooze[], tasks: TaskLite[], href: string): Draft[] {
  const pending = new Map(tasks.filter((t) => !t.completed).map((t) => [t.id, t]));
  return due.flatMap((s): Draft[] => {
    const t = pending.get(s.taskId);
    if (!t) return [];
    const hora = normalizeTime(t.hora);
    return [
      {
        keys: [`snooze:${s.taskId}:${s.at}`],
        kind: "reminder",
        title: titleOf(t),
        body: hora ? `Lembrete adiado · marcada para as ${hora}` : "Lembrete adiado",
        href,
        action: { type: "task", id: t.id, date: t.data, time: hora, title: titleOf(t) },
      },
    ];
  });
}

/** Já deu a hora do dia escolhida nas preferências? */
export function isPast(time: string, now: Date): boolean {
  const at = parseMinutes(time);
  return at !== null && minutesOfDay(now) >= at;
}

/** Resumo da manhã: uma vez por dia, no primeiro acesso. */
export function briefing(opts: {
  tasks: TaskLite[];
  overdue: number;
  now: Date;
  /** Como foi o último dia útil da equipe (para gestores). */
  team?: { total: number; done: number; label: string } | null;
}): Draft | null {
  const iso = toIso(opts.now);
  const pending = opts.tasks.filter((t) => !t.completed);
  const team = opts.team && opts.team.total > 0 ? opts.team : null;
  if (pending.length === 0) {
    // Fim de semana ou feriado sem nada marcado: deixa a pessoa em paz.
    if (!isWorkday(iso) || (opts.overdue === 0 && !team)) return null;
  }

  const min = minutesOfDay(opts.now);
  const next = pending
    .filter((t) => (parseMinutes(t.hora) ?? -1) >= min)
    .sort((a, b) => (parseMinutes(a.hora) as number) - (parseMinutes(b.hora) as number))[0];

  const parts: string[] = [];
  if (next) parts.push(`Próxima às ${normalizeTime(next.hora)}: ${titleOf(next)}.`);
  if (pending.length > 0 && opts.overdue > 0) {
    parts.push(`${plural(opts.overdue, "atrasada", "atrasadas")} de dias anteriores.`);
  }
  if (team) parts.push(`Equipe ${team.label}: ${team.done} de ${team.total} concluídas.`);

  return {
    keys: [`briefing:${iso}`],
    kind: "briefing",
    title:
      pending.length > 0
        ? `${plural(pending.length, "atividade", "atividades")} para hoje`
        : opts.overdue > 0
          ? `${plural(opts.overdue, "atividade atrasada", "atividades atrasadas")}`
          : "Resumo da equipe",
    body: parts.join(" ") || undefined,
    href: pending.length > 0 || opts.overdue > 0 ? "/inicio" : "/equipe",
  };
}

/** Fechamento do dia: só quando sobrou alguma coisa. */
export function wrapUp(opts: { tasks: TaskLite[]; now: Date }): Draft | null {
  const pending = opts.tasks.filter((t) => !t.completed);
  if (pending.length === 0) return null;
  const total = opts.tasks.length;
  return {
    keys: [`wrapup:${toIso(opts.now)}`],
    kind: "wrapup",
    title: `${pending.length === 1 ? "Falta 1" : `Faltam ${pending.length}`} de ${plural(total, "atividade", "atividades")} de hoje`,
    body: listTitles(pending.map(titleOf)),
    href: "/inicio",
  };
}

/** Último dia útil antes de `iso`, com o nome usado no resumo ("ontem", "na sexta-feira"). */
export function lastWorkday(iso: string): { iso: string; label: string } {
  let d = addDaysIso(iso, -1);
  while (!isWorkday(d)) d = addDaysIso(d, -1);
  const weekday = parseIso(d).toLocaleDateString("pt-BR", { weekday: "long" });
  return { iso: d, label: d === addDaysIso(iso, -1) ? "ontem" : `na ${weekday}` };
}

/* ------------------------------------------------------------------ */
/* Metas                                                                */
/* ------------------------------------------------------------------ */

function daysBetween(fromIso: string, toIsoDate: string): number {
  return Math.round((parseIso(toIsoDate).getTime() - parseIso(fromIso).getTime()) / 86_400_000);
}

/** Meta a 7 dias, na véspera, no dia e logo depois do prazo. */
export function goalAlerts(goals: GoalLite[], todayIso: string, href: string): Draft[] {
  return goals.flatMap((g): Draft[] => {
    const target = (g.target_date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return [];
    const d = daysBetween(todayIso, target);
    if (d > 7 || d < -7) return [];
    const bucket = d < 0 ? "vencida" : d === 0 ? "hoje" : d === 1 ? "vespera" : "semana";
    return [
      {
        keys: [`goal:${g.id}:${target}:${bucket}`],
        kind: "goal",
        title:
          d < 0 ? "Meta passou do prazo" : d === 0 ? "Meta vence hoje" : d === 1 ? "Meta vence amanhã" : `Meta vence em ${d} dias`,
        body: (g.objective || "").trim() || undefined,
        href,
      },
    ];
  });
}

/* ------------------------------------------------------------------ */
/* Pessoas, plano e vendas                                              */
/* ------------------------------------------------------------------ */

/** Pedidos recebidos e respostas aos pedidos feitos. */
export function shareAlerts(opts: {
  rows: ShareLite[];
  meId: string;
  names: Map<string, string | null>;
  /** Respostas anteriores a este momento (ms) não são novidade. */
  since: number;
}): Draft[] {
  return opts.rows.flatMap((r): Draft[] => {
    if (r.target_id === opts.meId && r.status === "pending") {
      const quem = opts.names.get(r.requester_id) || "Um colega";
      return [
        {
          keys: [`share:${r.id}`],
          kind: "share",
          title: `${quem} quer acompanhar sua agenda`,
          body: "Se você aceitar, a pessoa vê suas atividades, mas não altera nada.",
          href: "/compartilhamentos",
          action: { type: "share", id: r.id },
        },
      ];
    }
    if (r.requester_id === opts.meId && (r.status === "approved" || r.status === "rejected")) {
      const at = r.responded_at ? new Date(r.responded_at).getTime() : NaN;
      if (Number.isNaN(at) || at <= opts.since) return [];
      const quem = opts.names.get(r.target_id) || "Um colega";
      const ok = r.status === "approved";
      return [
        {
          keys: [`share-answer:${r.id}:${r.status}`],
          kind: "share",
          // O mesmo aviso serve para quem recusou e para quem parou de compartilhar.
          title: ok ? `${quem} liberou a agenda para você` : `${quem} não está compartilhando a agenda com você`,
          body: ok ? "Toque para abrir. Você vê as atividades, mas não altera." : undefined,
          href: ok ? `/user/${r.target_id}` : "/compartilhamentos",
        },
      ];
    }
    return [];
  });
}

/** Para o admin: quem pediu acesso e quem entrou na empresa. */
export function teamAlerts(people: PersonLite[], meId: string, since: number): Draft[] {
  return people.flatMap((p): Draft[] => {
    if (p.id === meId) return [];
    const nome = (p.nome || "").trim() || "Uma pessoa";
    if (p.aprovado === false) {
      return [
        {
          // Aprovar não gera outro aviso ("entrou na equipe") da mesma pessoa.
          keys: [`approval:${p.id}`, `joined:${p.id}`],
          kind: "team",
          title: "Cadastro esperando aprovação",
          body: `${nome} pediu acesso ao sistema.`,
          href: "/admin/users?aba=aprovacoes",
        },
      ];
    }
    const at = p.created_at ? new Date(p.created_at).getTime() : NaN;
    if (Number.isNaN(at) || at <= since) return [];
    return [
      {
        keys: [`joined:${p.id}`],
        kind: "team",
        title: `${nome} entrou na equipe`,
        body: "Abra a agenda para acompanhar as atividades.",
        href: `/user/${p.id}`,
      },
    ];
  });
}

function dayWord(end: Date, now: Date): string {
  const d = daysBetween(toIso(now), toIso(end));
  return d <= 0 ? "hoje" : d === 1 ? "amanhã" : `em ${d} dias`;
}

/** Para o admin: fim do teste grátis e pagamento atrasado. */
export function billingAlerts(
  org: {
    plano: string;
    trialEndsAt: string | null;
    pagoAte?: string | null;
    assinaturaStatus?: string | null;
  } | null,
  now: Date = new Date()
): Draft[] {
  if (!org) return [];
  const t = now.getTime();
  const ms = (iso: string | null | undefined) => (iso ? new Date(iso).getTime() : NaN);
  const out: Draft[] = [];

  if (org.assinaturaStatus === "atrasada") {
    const ate = ms(org.pagoAte);
    out.push({
      keys: [`billing:atrasada:${org.pagoAte ?? ""}`],
      kind: "billing",
      title: "Pagamento em atraso",
      body:
        ate > t
          ? `Pague a fatura até ${new Date(ate).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} para a equipe não perder o acesso.`
          : "Pague a fatura para a equipe voltar a usar o sistema.",
      href: "/configuracoes?aba=plano",
    });
  }

  const end = ms(org.trialEndsAt);
  const paid = ms(org.pagoAte) > t;
  if (org.plano === "teste" && !paid && end > t && end - t <= 3 * 86_400_000) {
    const last = end - t <= 86_400_000;
    out.push({
      keys: [`billing:teste:${org.trialEndsAt}:${last ? "1" : "3"}`],
      kind: "billing",
      title: `O teste grátis termina ${dayWord(new Date(end), now)}`,
      body:
        org.assinaturaStatus === "pendente"
          ? "Pague a primeira fatura para a equipe continuar usando."
          : "Assine para a equipe continuar usando. Os dados ficam guardados.",
      href: "/configuracoes?aba=plano",
    });
  }
  return out;
}

/** Para o dono da plataforma: contatos do site e empresas que começaram o teste. */
export function salesAlerts(opts: {
  leads: { id: string; created_at: string; nome: string; empresa: string; plano?: string | null; status: string }[];
  orgs: { id: string; nome: string; createdAt: string; adminNome: string | null }[];
  since: number;
}): Draft[] {
  const isNew = (iso: string) => new Date(iso).getTime() > opts.since;
  return [
    ...opts.leads
      .filter((l) => l.status === "novo" && isNew(l.created_at))
      .map((l): Draft => ({
        keys: [`lead:${l.id}`],
        kind: "sales",
        title: `Novo contato pelo site: ${l.nome}`,
        body: [l.empresa, l.plano ? `interesse: ${l.plano}` : ""].filter(Boolean).join(" · ") || undefined,
        href: "/admin/users?aba=contatos",
      })),
    ...opts.orgs
      .filter((o) => isNew(o.createdAt))
      .map((o): Draft => ({
        keys: [`org:${o.id}`],
        kind: "sales",
        title: "Nova empresa no teste grátis",
        body: o.adminNome ? `${o.nome} · ${o.adminNome}` : o.nome,
        href: "/admin/users?aba=empresas",
      })),
  ];
}

/* ------------------------------------------------------------------ */
/* Lista do sino                                                        */
/* ------------------------------------------------------------------ */

export type DayGroup = { label: string; items: AppNotification[] };

/** Separa o histórico em "Hoje", "Ontem", "Últimos 7 dias" e "Antes". */
export function groupByDay(items: AppNotification[], now: Date = new Date()): DayGroup[] {
  const today = toIso(now);
  const labels = ["Hoje", "Ontem", "Últimos 7 dias", "Antes"];
  const groups: AppNotification[][] = [[], [], [], []];
  for (const n of items) {
    const d = daysBetween(toIso(new Date(n.createdAt)), today);
    groups[d <= 0 ? 0 : d === 1 ? 1 : d <= 7 ? 2 : 3].push(n);
  }
  return groups.map((list, i) => ({ label: labels[i], items: list })).filter((g) => g.items.length > 0);
}

/** "agora", "há 5 min", "há 2 h", "16:20" (ontem), "12/12". */
export function relativeTime(ts: number, now: Date = new Date()): string {
  const d = new Date(ts);
  const days = daysBetween(toIso(d), toIso(now));
  if (days === 1) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (days > 1) return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const min = Math.floor((now.getTime() - ts) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h`;
}
