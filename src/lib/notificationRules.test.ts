import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));

import { DEFAULT_PREFS, type AppNotification } from "./notificationCenter";
import {
  assignedAlerts,
  billingAlerts,
  briefing,
  dueReminders,
  goalAlerts,
  groupByDay,
  isPast,
  isQuiet,
  justTypedKeys,
  lastWorkday,
  relativeTime,
  salesAlerts,
  shareAlerts,
  snoozedReminders,
  teamAlerts,
  tomorrowMorning,
  wrapUp,
  type AssignedLite,
  type TaskLite,
} from "./notificationRules";

// 23/12/2026 é uma quarta-feira.
const TODAY = "2026-12-23";
const at = (h: number, m = 0, day = 23) => new Date(2026, 11, day, h, m);
const task = (id: string, hora: string | null, extra: Partial<TaskLite> = {}): TaskLite => ({
  id,
  titulo: `Atividade ${id}`,
  hora,
  data: TODAY,
  completed: false,
  ...extra,
});
const never = (_key: string): boolean => false;

describe("lembrete das atividades", () => {
  const due = (tasks: TaskLite[], now: Date, leadMin = 10, sent = never) =>
    dueReminders({ tasks, now, leadMin, href: "/inicio", sent });

  it("sai na antecedência escolhida e não antes", () => {
    expect(due([task("a", "09:00")], at(8, 49))).toEqual([]);
    const [d] = due([task("a", "09:00:00")], at(8, 50));
    expect(d).toMatchObject({ kind: "reminder", title: "Atividade a", body: "Em 10 min, às 09:00" });
    expect(d.action).toEqual({ type: "task", id: "a", date: TODAY, time: "09:00", title: "Atividade a" });
  });

  it("'na hora' só avisa quando chega a hora", () => {
    expect(due([task("a", "09:00")], at(8, 59), 0)).toEqual([]);
    expect(due([task("a", "09:00")], at(9), 0)[0].body).toBe("Agora, às 09:00");
  });

  it("quem abre um pouco atrasado ainda recebe; depois de 15 min, não", () => {
    expect(due([task("a", "09:00")], at(9, 12))[0].body).toBe("Começou há 12 min, às 09:00");
    expect(due([task("a", "09:00")], at(9, 16))).toEqual([]);
  });

  it("ignora concluída, sem horário e já avisada", () => {
    const sent = (k: string) => k === `reminder:${TODAY}:c:09:00`;
    const rows = [task("a", "09:00", { completed: true }), task("b", null), task("c", "09:00")];
    expect(due(rows, at(8, 55), 10, sent)).toEqual([]);
  });

  it("mudou o horário: avisa de novo", () => {
    const sent = (k: string) => k === `reminder:${TODAY}:a:09:00`;
    expect(due([task("a", "10:00")], at(9, 55), 10, sent)).toHaveLength(1);
  });

  it("várias no mesmo horário viram um aviso só", () => {
    const out = due(["a", "b", "c", "d"].map((id) => task(id, "09:00")), at(9));
    expect(out).toHaveLength(1);
    expect(out[0].title).toBe("4 atividades às 09:00");
    expect(out[0].body).toBe("Agora, às 09:00: Atividade a, Atividade b, Atividade c e mais 1");
    expect(out[0].keys).toHaveLength(4);
    expect(out[0].action).toBeUndefined();
  });

  it("limpa o prefixo do calendário e mostra a prioridade alta", () => {
    const [d] = due([task("a", "09:00", { titulo: "[Outlook] Reunião", prioridade: "Alta" })], at(8, 50));
    expect(d.title).toBe("Reunião");
    expect(d.body).toBe("Em 10 min, às 09:00 · Prioridade alta");
  });

  it("acabou de criar em cima da hora: não avisa o que a pessoa acabou de digitar", () => {
    const before = [task("a", "09:00")];
    const after = [
      ...before,
      task("nova", "09:05"),
      task("longe", "15:00"),
      task("importada", "09:05", { titulo: "[Outlook] Reunião" }),
    ];
    expect(justTypedKeys(before, after, at(9), 10)).toEqual([`reminder:${TODAY}:nova:09:05`]);
  });

  it("adiado: só volta se ainda estiver pendente", () => {
    const s = (id: string) => ({ taskId: id, date: TODAY, time: "09:00", title: id, at: 1 });
    const rows = [task("a", "09:00"), task("b", "09:00", { completed: true })];
    const out = snoozedReminders([s("a"), s("b"), s("apagada")], rows, "/inicio");
    expect(out.map((d) => d.title)).toEqual(["Atividade a"]);
    expect(out[0].body).toBe("Lembrete adiado · marcada para as 09:00");
  });
});

describe("resumo da manhã", () => {
  it("conta o dia, mostra a próxima e o que ficou para trás", () => {
    const d = briefing({
      tasks: [task("a", "08:00"), task("b", "10:00"), task("c", null), task("d", "07:00", { completed: true })],
      overdue: 1,
      now: at(9),
    });
    expect(d).toMatchObject({
      keys: [`briefing:${TODAY}`],
      title: "3 atividades para hoje",
      body: "Próxima às 10:00: Atividade b. 1 atrasada de dias anteriores.",
      href: "/inicio",
    });
  });

  it("gestor vê como foi a equipe", () => {
    const d = briefing({ tasks: [], overdue: 0, now: at(9), team: { total: 30, done: 12, label: "ontem" } });
    expect(d).toMatchObject({ title: "Resumo da equipe", body: "Equipe ontem: 12 de 30 concluídas.", href: "/equipe" });
  });

  it("não aparece sem ter o que dizer, nem no fim de semana ou feriado vazio", () => {
    expect(briefing({ tasks: [], overdue: 0, now: at(9) })).toBeNull();
    expect(briefing({ tasks: [], overdue: 4, now: at(9, 0, 26) })).toBeNull();
    expect(briefing({ tasks: [], overdue: 4, now: at(9, 0, 25) })).toBeNull(); // Natal
    expect(briefing({ tasks: [task("a", null)], overdue: 0, now: at(9, 0, 25) })?.title).toBe("1 atividade para hoje");
    expect(briefing({ tasks: [], overdue: 4, now: at(9) })?.title).toBe("4 atividades atrasadas");
  });

  it("o último dia útil pula fim de semana e feriado", () => {
    expect(lastWorkday(TODAY)).toEqual({ iso: "2026-12-22", label: "ontem" });
    expect(lastWorkday("2026-12-21")).toEqual({ iso: "2026-12-18", label: "na sexta-feira" });
    // Segunda depois do Natal (sexta): o último dia de trabalho foi a quinta.
    expect(lastWorkday("2026-12-28")).toEqual({ iso: "2026-12-24", label: "na quinta-feira" });
  });
});

describe("fechamento do dia", () => {
  it("diz o que falta e se cala quando está tudo concluído", () => {
    const done = task("a", null, { completed: true });
    expect(wrapUp({ tasks: [done, task("b", null)], now: at(17) })).toMatchObject({
      title: "Falta 1 de 2 atividades de hoje",
      body: "Atividade b",
    });
    expect(wrapUp({ tasks: [done], now: at(17) })).toBeNull();
    expect(wrapUp({ tasks: [], now: at(17) })).toBeNull();
  });

  it("respeita o horário escolhido", () => {
    expect(isPast("17:00", at(16, 59))).toBe(false);
    expect(isPast("17:00", at(17))).toBe(true);
    expect(isPast("", at(17))).toBe(false);
  });
});

describe("silêncio", () => {
  const p = { ...DEFAULT_PREFS, quiet: true, quietFrom: "19:00", quietTo: "07:00", quietWeekends: true };
  it("atravessa a meia-noite", () => {
    expect(isQuiet(p, at(18, 59))).toBe(false);
    expect(isQuiet(p, at(19))).toBe(true);
    expect(isQuiet(p, at(6, 59))).toBe(true);
    expect(isQuiet(p, at(7))).toBe(false);
  });
  it("fim de semana inteiro, se escolhido", () => {
    expect(isQuiet(p, at(12, 0, 26))).toBe(true);
    expect(isQuiet({ ...p, quietWeekends: false }, at(12, 0, 26))).toBe(false);
  });
  it("silenciado pelo sino vale mesmo sem horário de silêncio", () => {
    const now = at(12);
    expect(isQuiet({ ...p, quiet: false, mutedUntil: now.getTime() + 1 }, now)).toBe(true);
    expect(isQuiet({ ...p, quiet: false, mutedUntil: now.getTime() }, now)).toBe(false);
  });
  it("'até amanhã' termina às 6h do dia seguinte", () => {
    expect(new Date(tomorrowMorning(at(22)))).toEqual(at(6, 0, 24));
  });
});

describe("atividades que o gestor criou para mim", () => {
  const FIRST = "2026-12-23T11:00:00.123456+00:00";
  const LATER = "2026-12-23T11:20:00+00:00";
  const given = (titulo: string, data: string, extra: Partial<AssignedLite> = {}): AssignedLite => ({
    titulo,
    data,
    hora: null,
    criado_por: "rafael",
    criado_em: FIRST,
    ...extra,
  });
  const notices = (...tasks: AssignedLite[]) =>
    assignedAlerts({ tasks, names: new Map([["rafael", "Rafael Lima"]]), today: TODAY });

  it("uma: diz qual é e para quando, e abre o dia dela", () => {
    expect(notices(given("[Outlook] Fechar o caixa", "2026-12-24", { hora: "14:00:00" }))).toEqual([
      {
        keys: [`task:rafael:${Date.parse(FIRST)}`],
        kind: "task",
        title: "Rafael Lima adicionou uma atividade para você",
        body: "Fechar o caixa · amanhã às 14:00",
        href: "/tarefas?periodo=personalizado&de=2026-12-24&ate=2026-12-24",
      },
    ]);
    expect(notices(given("Fechar o caixa", TODAY))[0]).toMatchObject({ body: "Fechar o caixa · hoje", href: "/inicio" });
    expect(notices(given("Fechar o caixa", "2026-12-30"))[0].body).toMatch(/^Fechar o caixa · qua\., 30 de dez/);
  });

  it("a que se repete conta uma vez", () => {
    const days = ["2026-12-28", "2026-12-24", "2026-12-29"];
    expect(notices(...days.map((d) => given("Conferir o estoque", d, { hora: "09:00" })))).toMatchObject([
      {
        title: "Rafael Lima adicionou uma atividade para você",
        body: "Conferir o estoque · a partir de amanhã",
        // Só ela na lista, sem o resto do período.
        href: "/tarefas?periodo=personalizado&de=2026-12-24&ate=2026-12-29&q=Conferir+o+estoque",
      },
    ]);
  });

  it("o endereço cabe no que o banco guarda, mesmo com um nome enorme", () => {
    const [d] = notices(...["2026-12-24", "2026-12-25"].map((dia) => given("Conferência ".repeat(24), dia)));
    expect(d.href).toBe("/tarefas?periodo=personalizado&de=2026-12-24&ate=2026-12-25");
  });

  it("várias, mesmo criadas uma por uma, viram um aviso só", () => {
    const all = notices(
      given("D", "2026-12-24", { criado_em: LATER }),
      given("A", "2026-12-24", { hora: "08:00" }),
      given("C", "2026-12-24", { hora: "10:00" }),
      given("B", "2026-12-24", { hora: "09:00" })
    );
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      title: "Rafael Lima adicionou 4 atividades para você",
      body: "A, B, C e mais 1 · amanhã",
      href: "/tarefas?periodo=personalizado&de=2026-12-24&ate=2026-12-24",
      // A primeira continua na frente quando chega outra.
      keys: [`task:rafael:${Date.parse(FIRST)}`, `task:rafael:${Date.parse(LATER)}`],
    });
  });

  it("cada gestor tem o seu aviso, e sem o nome fica 'Seu gestor'", () => {
    expect(notices(given("A", TODAY), given("B", TODAY, { criado_por: "elisa" })).map((d) => d.title)).toEqual([
      "Rafael Lima adicionou uma atividade para você",
      "Seu gestor adicionou uma atividade para você",
    ]);
    expect(notices()).toEqual([]);
  });
});

describe("metas", () => {
  it("avisa na semana, na véspera, no dia e depois do prazo, uma vez cada", () => {
    const g = (target_date: string | null) => ({ id: "g", objective: "Vender mais", target_date });
    const title = (d: string | null) => goalAlerts([g(d)], TODAY, "/x")[0]?.title;
    expect(title("2026-12-31")).toBeUndefined();
    expect(title("2026-12-30")).toBe("Meta vence em 7 dias");
    expect(title("2026-12-24")).toBe("Meta vence amanhã");
    expect(title(TODAY)).toBe("Meta vence hoje");
    expect(title("2026-12-22")).toBe("Meta passou do prazo");
    expect(title("2026-12-01")).toBeUndefined();
    expect(title(null)).toBeUndefined();
    const key = (today: string) => goalAlerts([g("2026-12-30")], today, "/x")[0].keys[0];
    expect(key(TODAY)).toBe(key("2026-12-26"));
    expect(key(TODAY)).not.toBe(key("2026-12-29"));
  });
});

describe("compartilhamentos", () => {
  const base = { id: "r", requester_id: "bia", target_id: "eu", status: "pending", responded_at: null };
  const names = new Map([["bia", "Bia"]]);
  it("pedido recebido dá para responder no próprio aviso", () => {
    const [d] = shareAlerts({ rows: [base], meId: "eu", names, since: 0 });
    expect(d).toMatchObject({ title: "Bia quer acompanhar sua agenda", action: { type: "share", id: "r" } });
  });
  it("resposta ao meu pedido só é novidade se for recente", () => {
    const mine = { ...base, requester_id: "eu", target_id: "bia", status: "approved", responded_at: "2026-12-23T12:00:00Z" };
    const since = Date.parse("2026-12-23T11:00:00Z");
    expect(shareAlerts({ rows: [mine], meId: "eu", names, since })[0]).toMatchObject({
      title: "Bia liberou a agenda para você",
      href: "/user/bia",
    });
    expect(shareAlerts({ rows: [mine], meId: "eu", names, since: since + 7_200_000 })).toEqual([]);
    expect(shareAlerts({ rows: [{ ...mine, status: "pending" }], meId: "eu", names, since })).toEqual([]);
  });
});

describe("equipe", () => {
  it("cadastro pendente avisa sempre; quem entrou, só se for novo", () => {
    const people = [
      { id: "eu", nome: "Eu", aprovado: true, created_at: "2026-12-23T12:00:00Z" },
      { id: "p", nome: "Paula", aprovado: false, created_at: "2026-01-01T00:00:00Z" },
      { id: "n", nome: "Nina", aprovado: true, created_at: "2026-12-23T12:00:00Z" },
      { id: "v", nome: "Vera", aprovado: true, created_at: "2026-01-01T00:00:00Z" },
    ];
    const out = teamAlerts(people, "eu", Date.parse("2026-12-20T00:00:00Z"));
    expect(out.map((d) => d.title)).toEqual(["Cadastro esperando aprovação", "Nina entrou na equipe"]);
    // Depois de aprovada, a Paula não gera outro aviso.
    expect(out[0].keys).toContain("joined:p");
  });
});

describe("plano", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const org = { plano: "teste", trialEndsAt: "2026-12-26T12:00:00Z", pagoAte: null, assinaturaStatus: null };
  it("teste grátis: avisa nos 3 últimos dias e na véspera", () => {
    expect(billingAlerts({ ...org, trialEndsAt: "2027-01-03T12:00:00Z" }, now)).toEqual([]);
    const three = billingAlerts(org, now);
    const one = billingAlerts({ ...org, trialEndsAt: "2026-12-24T11:00:00Z" }, now);
    expect(three[0].title).toBe("O teste grátis termina em 3 dias");
    expect(one[0].title).toBe("O teste grátis termina amanhã");
  });
  it("quem já pagou, é cliente ou já encerrou não recebe", () => {
    expect(billingAlerts({ ...org, pagoAte: "2027-01-20T12:00:00Z" }, now)).toEqual([]);
    expect(billingAlerts({ ...org, plano: "cliente" }, now)).toEqual([]);
    expect(billingAlerts({ ...org, trialEndsAt: "2026-12-20T12:00:00Z" }, now)).toEqual([]);
    expect(billingAlerts(null, now)).toEqual([]);
  });
  it("fatura em atraso", () => {
    const d = billingAlerts({ plano: "cliente", trialEndsAt: null, pagoAte: "2026-12-28T12:00:00Z", assinaturaStatus: "atrasada" }, now);
    expect(d[0].title).toBe("Pagamento em atraso");
    expect(d[0].body).toContain("28/12");
  });
});

it("vendas: só contatos novos e empresas criadas depois do marco", () => {
  const since = Date.parse("2026-12-23T00:00:00Z");
  const lead = { id: "l", nome: "Rui", empresa: "Acme", plano: "Equipe", status: "novo", created_at: "2026-12-23T10:00:00Z" };
  const org = { id: "o", nome: "Beta", adminNome: "Bia", createdAt: "2026-12-23T10:00:00Z" };
  const out = salesAlerts({
    leads: [lead, { ...lead, id: "l2", status: "convertido" }, { ...lead, id: "l3", created_at: "2026-12-01T00:00:00Z" }],
    orgs: [org, { ...org, id: "o2", createdAt: "2026-12-01T00:00:00Z" }],
    since,
  });
  expect(out.map((d) => d.title)).toEqual(["Novo contato pelo site: Rui", "Nova empresa no teste grátis"]);
});

describe("lista do sino", () => {
  const n = (createdAt: number): AppNotification => ({ id: String(createdAt), kind: "system", title: "x", createdAt, read: true });
  it("agrupa por dia de calendário, não por 24 horas", () => {
    const now = at(8);
    const g = groupByDay([n(at(7).getTime()), n(at(23, 0, 22).getTime()), n(at(9, 0, 18).getTime()), n(at(9, 0, 1).getTime())], now);
    expect(g.map((x) => [x.label, x.items.length])).toEqual([
      ["Hoje", 1],
      ["Ontem", 1],
      ["Últimos 7 dias", 1],
      ["Antes", 1],
    ]);
  });
  it("mostra a hora do jeito que se fala", () => {
    const now = at(12);
    expect(relativeTime(now.getTime() - 20_000, now)).toBe("agora");
    expect(relativeTime(at(11, 55).getTime(), now)).toBe("há 5 min");
    expect(relativeTime(at(9, 30).getTime(), now)).toBe("há 2 h");
    expect(relativeTime(at(16, 20, 22).getTime(), now)).toBe("16:20");
    expect(relativeTime(at(16, 20, 12).getTime(), now)).toBe("12/12");
  });
});
