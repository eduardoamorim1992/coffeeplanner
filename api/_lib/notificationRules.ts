/**
 * Regras das notificações: dado o que está no banco e a hora, quais avisos
 * devem sair. Só funções puras, usadas pelas telas (src/lib/notificationEngine.ts)
 * e pelo servidor, que avisa com o sistema fechado (pushEngine.ts).
 * Testes em src/lib/notificationRules.test.ts.
 */
import { billingAccess, type BillingInfo } from "./pricing.js";
import {
  addDaysIso,
  cleanTitle,
  daysBetween,
  isWorkday,
  normalizePriority,
  normalizeTime,
  parseIso,
  relativeDayLabel,
  toIso,
} from "./tasks.js";

/* ------------------------------------------------------------------ */
/* Tipos e preferências                                                 */
/* ------------------------------------------------------------------ */

export type NotificationKind =
  | "reminder" // atividade com horário chegando
  | "briefing" // resumo da manhã
  | "wrapup" // fechamento do dia
  | "task" // atividade que o gestor criou na minha agenda
  | "goal" // meta nova ou perto do prazo
  | "share" // compartilhamento: pedido recebido ou resposta
  | "team" // gente nova na empresa
  | "billing" // teste grátis e pagamento
  | "sales" // contatos do site e empresas novas (dono da plataforma)
  | "system";

/** O que dá para resolver sem sair do aviso. */
export type NotificationAction =
  | { type: "task"; id: string; date: string; time: string | null; title: string }
  | { type: "share"; id: string };

export type NotificationPrefs = {
  /** Lembrete antes de cada atividade com horário. */
  reminders: boolean;
  /** Minutos de antecedência (0 = na hora). */
  leadMin: number;
  briefing: boolean;
  /** "HH:MM": o resumo sai a partir deste horário. */
  briefingTime: string;
  wrapUp: boolean;
  /** "HH:MM" */
  wrapUpTime: string;
  /** Atividades que o gestor cria na minha agenda. */
  assigned: boolean;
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
  assigned: true,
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

function timeOr(v: unknown, fallback: string): string {
  return typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fallback;
}

/** Preferências guardadas (no navegador ou no banco), com o padrão no lugar do que faltar. */
export function parsePrefs(saved: unknown): NotificationPrefs {
  if (!saved || typeof saved !== "object") return { ...DEFAULT_PREFS };
  const raw = saved as Partial<NotificationPrefs>;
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
    assigned: flag("assigned"),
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

/** Linha de notification_log: o que já foi avisado, uma vez por assunto. */
export type LogRow = {
  user_id: string;
  key: string;
  kind: NotificationKind | null;
  title: string | null;
  body: string | null;
  href: string | null;
  action: NotificationAction | null;
  na_tela: boolean;
};

/** Só o registro, sem aviso para mostrar. */
export function logKey(userId: string, key: string): LogRow {
  return { user_id: userId, key, kind: null, title: null, body: null, href: null, action: null, na_tela: false };
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Aviso → linhas do registro. O conteúdo vai na primeira chave, nos tamanhos que o banco aceita. */
export function logRows(userId: string, d: Draft, onScreen = false): LogRow[] {
  return d.keys.map((key, i) => ({
    ...logKey(userId, key),
    na_tela: onScreen,
    ...(i === 0
      ? {
          kind: d.kind,
          title: cut(d.title, 200),
          body: d.body ? cut(d.body, 600) : null,
          href: d.href ?? null,
          action: d.action?.type === "task" ? { ...d.action, title: cut(d.action.title, 200) } : (d.action ?? null),
        }
      : {}),
  }));
}

export type TaskLite = {
  id: string;
  titulo: string | null;
  hora: string | null;
  data: string;
  completed: boolean;
  prioridade?: string | null;
};

/** Atividade que outra pessoa criou na minha agenda. */
export type AssignedLite = Pick<TaskLite, "titulo" | "data" | "hora"> & { criado_por: string; criado_em: string };

export type GoalLite = { id: string; objective: string | null; target_date: string | null };

export type ShareLite = {
  id: string;
  requester_id: string;
  target_id: string;
  status: string;
  responded_at?: string | null;
};

export type PersonLite = { id: string; nome: string | null; aprovado?: boolean | null; created_at?: string | null };

/** Empresa da pessoa, no que interessa aos avisos. null = banco sem multiempresa. */
export type CompanyAccess = {
  isPlatformAdmin: boolean;
  organization: (BillingInfo & { status: string }) | null;
} | null;

/** Quem abre o sistema um pouco depois da hora ainda recebe o lembrete. */
export const LATE_MIN = 15;

/** "Lembrar em 10 min". */
export const SNOOZE_MIN = 10;

/** Pessoa sem acesso (aguardando aprovação, empresa suspensa ou sem pagamento) não recebe avisos. */
export function canReceive(me: { aprovado?: boolean | null; role?: string | null }, org: CompanyAccess): boolean {
  if (me.aprovado === false && me.role !== "admin") return false;
  if (!org || org.isPlatformAdmin) return true;
  if (!org.organization || org.organization.status === "suspensa") return false;
  return billingAccess(org.organization) === "ok";
}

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

/**
 * Está no horário de silêncio (ou silenciado pelo sino)? O servidor roda em
 * outro fuso, por isso passa `local`: a hora no relógio da pessoa.
 */
export function isQuiet(
  prefs: Pick<NotificationPrefs, "quiet" | "quietFrom" | "quietTo" | "quietWeekends" | "mutedUntil">,
  now: Date = new Date(),
  local: Date = now
): boolean {
  if (prefs.mutedUntil && prefs.mutedUntil > now.getTime()) return true;
  if (!prefs.quiet) return false;
  const day = local.getDay();
  if (prefs.quietWeekends && (day === 0 || day === 6)) return true;
  const from = parseMinutes(prefs.quietFrom);
  const to = parseMinutes(prefs.quietTo);
  if (from === null || to === null || from === to) return false;
  const min = minutesOfDay(local);
  // Das 19:00 às 07:00 atravessa a meia-noite.
  return from < to ? min >= from && min < to : min >= from || min < to;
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
export function isDue(t: TaskLite, min: number, leadMin: number): boolean {
  if (t.completed) return false;
  const at = parseMinutes(t.hora);
  if (at === null) return false;
  const diff = at - min;
  return diff <= leadMin && diff >= -LATE_MIN;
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
export function snoozedReminders(
  due: { taskId: string; at: number }[],
  tasks: TaskLite[],
  href: string
): Draft[] {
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

/** O maior endereço que o banco guarda em um aviso. */
const MAX_HREF = 300;

/** O banco grava a mesma hora em tudo o que foi criado de uma vez: a atividade e as repetições dela. */
export function assignedKey(t: Pick<AssignedLite, "criado_por" | "criado_em">): string {
  return `task:${t.criado_por}:${Date.parse(t.criado_em)}`;
}

/** Atividades que o gestor criou para mim: um aviso só, mesmo que ele tenha criado uma por uma. */
export function assignedAlerts(opts: { tasks: AssignedLite[]; names: Map<string, string | null>; today: string }): Draft[] {
  const byAuthor = new Map<string, AssignedLite[]>();
  for (const t of opts.tasks) byAuthor.set(t.criado_por, [...(byAuthor.get(t.criado_por) ?? []), t]);

  return [...byAuthor].map(([author, group]): Draft => {
    // As sem horário vão para o fim do dia.
    const tasks = [...group].sort((a, b) => a.data.localeCompare(b.data) || (a.hora || "99").localeCompare(b.hora || "99"));
    const [from, to] = [tasks[0].data, tasks[tasks.length - 1].data];
    const day = relativeDayLabel(from, opts.today).toLowerCase();
    const hora = tasks.length === 1 ? normalizeTime(tasks[0].hora) : null;
    // A que se repete conta uma vez.
    const titles = [...new Set(tasks.map(titleOf))];
    const quem = (opts.names.get(author) || "").trim() || "Seu gestor";
    let href = `/tarefas?periodo=personalizado&de=${from}&ate=${to}`;
    // A que se repete abre já procurada pelo nome, sem se misturar com o resto do período.
    const search = `&${new URLSearchParams({ q: titles[0] })}`;
    if (titles.length === 1 && from !== to && href.length + search.length <= MAX_HREF) href += search;
    if (from === opts.today && to === opts.today) href = "/inicio";
    return {
      // A mais antiga na frente: chegando outra antes de o aviso sair, a chave dele continua a mesma.
      keys: [...new Set(tasks.map(assignedKey))].sort(),
      kind: "task",
      title: `${quem} adicionou ${titles.length === 1 ? "uma atividade" : `${titles.length} atividades`} para você`,
      body: `${listTitles(titles)} · ${from !== to ? `a partir de ${day}` : hora ? `${day} às ${hora}` : day}`,
      href,
    };
  });
}

/** Já deu a hora do dia escolhida nas preferências? */
export function isPast(time: string, now: Date): boolean {
  const at = parseMinutes(time);
  return at !== null && minutesOfDay(now) >= at;
}

/** Resumo da manhã: uma vez por dia. */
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

/** Meta criada por outra pessoa (o gestor ou o admin) para mim. */
export function newGoalAlerts(opts: {
  goals: { id: string; objective: string | null; created_by: string | null }[];
  names: Map<string, string | null>;
  href: string;
}): Draft[] {
  return opts.goals.map((g) => ({
    keys: [`goal:${g.id}:nova`],
    kind: "goal",
    title: `${(opts.names.get(g.created_by ?? "") || "").trim() || "Seu gestor"} definiu uma meta para você`,
    body: (g.objective || "").trim() || undefined,
    href: opts.href,
  }));
}

/* ------------------------------------------------------------------ */
/* Pessoas, plano e vendas                                              */
/* ------------------------------------------------------------------ */

/**
 * Novidade mais velha que isto não interessa mais. Precisa ser menos do que os 60
 * dias do registro do que já foi avisado; senão, avisos antigos voltariam.
 */
export const NEWS_DAYS = 30;

/** Desde quando algo é novidade, dado o marco inicial da pessoa (ms). */
export function newsSince(mark: number, now = Date.now()): number {
  return Math.max(mark, now - NEWS_DAYS * 86_400_000);
}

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

/**
 * Para o admin: fim do teste grátis e pagamento atrasado. `local` converte um
 * instante para o relógio da pessoa (o servidor roda em outro fuso).
 */
export function billingAlerts(
  org: {
    plano: string;
    trialEndsAt: string | null;
    pagoAte?: string | null;
    assinaturaStatus?: string | null;
  } | null,
  now: Date = new Date(),
  local: (d: Date) => Date = (d) => d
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
          ? `Pague a fatura até ${local(new Date(ate)).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} para a equipe não perder o acesso.`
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
      title: `O teste grátis termina ${dayWord(local(new Date(end)), local(now))}`,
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
