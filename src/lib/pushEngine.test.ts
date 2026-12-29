import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("../../api/_lib/supabaseAdmin", async () => {
  const { db } = await import("@/test/fakeDb");
  return { getSupabaseAdmin: () => db };
});
const push = vi.hoisted(() => ({
  sent: [] as { to: string; payload: Record<string, unknown>; ttl: number; urgency?: string }[],
  answer: {} as Record<string, "ok" | "gone" | "retry" | "refused">,
}));
vi.mock("../../api/_lib/webPush", async (original) => ({
  ...(await original<typeof import("../../api/_lib/webPush")>()),
  sendPush: async (d: { endpoint: string }, m: { payload: string; ttl: number; urgency?: string }) => {
    const status = push.answer[d.endpoint] ?? "ok";
    if (status === "ok") push.sent.push({ to: d.endpoint, payload: JSON.parse(m.payload), ttl: m.ttl, urgency: m.urgency });
    return { status, detail: status === "ok" ? undefined : `motivo ${status}` };
  },
}));

import { signState } from "../../api/_lib/auth";
import { DEFAULT_PREFS } from "../../api/_lib/notificationRules";
import { answerNotice, forgetDevice, registerDevice, runNotices, testDevice, wallClock } from "../../api/_lib/pushEngine";

const RUN = "00000000-0000-4000-8000-000000000001";
const DAY = "2026-12-23"; // quarta-feira
/** Horário de São Paulo. */
const at = (time: string, day = DAY) => vi.setSystemTime(new Date(`${day}T${time}:00-03:00`));
const PHONE = "https://fcm.googleapis.com/fcm/send/celular";
const PC = "https://updates.push.services.mozilla.com/wpush/v2/computador";

const table = (name: string) => db.tables[name] ?? [];
const task = (id: string, hora: string | null, more = {}) => ({
  id, user_id: "ana", data: DAY, hora, titulo: `Atividade ${id}`, completed: false, prioridade: "media", ...more,
});
const device = (endpoint: string, user = "ana", more = {}) => ({
  id: `d-${endpoint.slice(-6)}`, user_id: user, endpoint, p256dh: "k", auth: "a", som: true, ...more,
});
const prefs = (user: string, more = {}, since = "2026-12-01T12:00:00Z") => ({
  user_id: user, prefs: { ...DEFAULT_PREFS, briefing: false, wrapUp: false, ...more }, fuso: "America/Sao_Paulo", created_at: since,
});

async function tick(completo = false, pessoas = ["ana"]) {
  push.sent = [];
  db.tables.notification_runs = [{ id: RUN, completo, pessoas, started_at: null, created_at: new Date().toISOString() }];
  return runNotices(RUN);
}
const titles = (to = PHONE) => push.sent.filter((s) => s.to === to).map((s) => s.payload.title);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "segredo-do-teste");
  vi.spyOn(console, "error").mockImplementation(() => {});
  at("08:50");
  push.sent = [];
  push.answer = {};
  db.reset();
  db.tables = {
    users: [
      { id: "ana", auth_id: "auth-ana", nome: "Ana", role: "assistente", aprovado: true, organization_id: "acme", created_at: "2026-01-01T00:00:00Z" },
    ],
    organizations: [{ id: "acme", nome: "Acme", status: "ativa", plano: "cliente", created_at: "2026-01-01T00:00:00Z" }],
    notification_prefs: [prefs("ana")],
    notification_devices: [device(PHONE), device(PC)],
    atividades: [task("a", "09:00:00")],
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("envio com o sistema fechado", () => {
  it("manda o lembrete a todos os aparelhos, uma vez, com os botões", async () => {
    expect((await tick()).status).toBe(204);
    expect(push.sent.map((s) => s.to).sort()).toEqual([PHONE, PC].sort());
    const { payload, ttl, urgency } = push.sent[0];
    expect(payload).toMatchObject({
      title: "Atividade a",
      tag: `reminder:${DAY}:a:09:00`,
      href: "/inicio",
      silent: false,
      task: { type: "task", id: "a" },
    });
    expect(typeof payload.token).toBe("string");
    // Vale até 15 minutos depois da hora marcada.
    expect(ttl).toBe(25 * 60);
    expect(urgency).toBe("high");
    expect(table("notification_log")[0]).toMatchObject({ user_id: "ana", title: "Atividade a", na_tela: false });

    await tick();
    expect(push.sent).toEqual([]);
  });

  it("uma chamada vale uma vez, e só se for recente", async () => {
    await tick();
    expect((await runNotices(RUN)).status).toBe(403);
    expect((await runNotices("não é um id")).status).toBe(403);
    db.tables.notification_runs = [{ id: RUN, completo: true, pessoas: ["ana"], started_at: null, created_at: "2026-12-23T00:00:00Z" }];
    expect((await runNotices(RUN)).status).toBe(403);
  });

  it("duas chamadas ao mesmo tempo não repetem", async () => {
    const run = (id: string) => ({ id, completo: false, pessoas: ["ana"], started_at: null, created_at: new Date().toISOString() });
    const other = RUN.replace(/1$/, "2");
    db.tables.notification_runs = [run(RUN), run(other)];
    await Promise.all([runNotices(RUN), runNotices(other)]);
    expect(push.sent).toHaveLength(2);
  });

  it("o que a tela já mostrou não sai de novo", async () => {
    db.tables.notification_log = [{ user_id: "ana", key: `reminder:${DAY}:a:09:00`, na_tela: true, created_at: new Date().toISOString() }];
    await tick();
    expect(push.sent).toEqual([]);
  });

  it("usa o fuso da pessoa", async () => {
    db.tables.notification_prefs = [{ ...prefs("ana"), fuso: "America/Manaus" }];
    await tick(); // lá são 07:50
    expect(push.sent).toEqual([]);
    at("09:50");
    await tick();
    expect(titles()).toEqual(["Atividade a"]);
  });

  it("silêncio e pausa: só o sino recebe", async () => {
    db.tables.notification_prefs = [prefs("ana", { quiet: true, quietFrom: "08:00", quietTo: "10:00" })];
    await tick();
    expect(push.sent).toEqual([]);
    expect(table("notification_log").map((r) => r.title)).toEqual(["Atividade a"]);

    db.tables.notification_log = [];
    db.tables.notification_prefs = [prefs("ana", { mutedUntil: Date.now() + 60_000 })];
    await tick();
    expect(push.sent).toEqual([]);
  });

  it("respeita o som de cada aparelho e os tipos desligados", async () => {
    db.tables.notification_devices = [device(PHONE), device(PC, "ana", { som: false })];
    await tick();
    expect(Object.fromEntries(push.sent.map((s) => [s.to, s.payload.silent]))).toEqual({ [PHONE]: false, [PC]: true });

    db.tables.notification_log = [];
    db.tables.notification_prefs = [prefs("ana", { reminders: false })];
    await tick();
    expect(push.sent).toEqual([]);
  });

  it.each([
    ["sem aprovação", { users: { aprovado: false } }],
    ["empresa suspensa", { organizations: { status: "suspensa" } }],
    ["teste encerrado", { organizations: { plano: "teste", trial_ends_at: "2026-12-20T00:00:00Z" } }],
    ["sem empresa", { users: { organization_id: null } }],
  ])("quem está sem acesso não recebe: %s", async (_nome, change: Record<string, Record<string, unknown>>) => {
    for (const [name, patch] of Object.entries(change)) Object.assign(table(name)[0], patch);
    await tick(true);
    expect(push.sent).toEqual([]);
    expect(table("notification_log")).toEqual([]);
    // Não volta a ser conferido a cada minuto.
    expect(table("notification_prefs")[0].pausado_ate).toBe(new Date(Date.now() + 15 * 60_000).toISOString());
  });

  it("resumo da manhã e fechamento no horário, uma vez, e não horas depois", async () => {
    db.tables.notification_prefs = [prefs("ana", { reminders: false, briefing: true, wrapUp: true })];
    at("07:00");
    await tick();
    expect(titles()).toEqual(["1 atividade para hoje"]);
    at("07:01");
    await tick();
    expect(push.sent).toEqual([]);
    at("17:00");
    await tick();
    expect(titles()).toEqual(["Falta 1 de 1 atividade de hoje"]);

    db.tables.notification_log = [];
    at("20:30");
    await tick();
    expect(push.sent).toEqual([]);
  });

  it("muitos de uma vez: dois e um resumo", async () => {
    db.tables.atividades = ["a", "b", "c", "d", "e"].map((id, i) => task(id, `09:0${i}`, { completed: false }));
    at("08:55");
    await tick();
    expect(titles()).toHaveLength(3);
    expect(titles()[2]).toBe("Mais 3 avisos");
    expect(table("notification_log")).toHaveLength(5);
  });

  it("aparelho que não existe mais sai da lista; os outros recebem", async () => {
    push.answer[PC] = "gone";
    await tick();
    expect(titles()).toEqual(["Atividade a"]);
    expect(table("notification_devices").map((d) => d.endpoint)).toEqual([PHONE]);
    expect(table("notification_log")).toHaveLength(1);
  });

  it("ninguém recebeu por falha passageira: tenta no minuto seguinte", async () => {
    push.answer = { [PHONE]: "retry", [PC]: "retry" };
    await tick();
    expect(table("notification_log")).toEqual([]);
    expect(table("notification_devices").map((d) => d.ultimo_erro)).toEqual(["motivo retry", "motivo retry"]);
    push.answer = {};
    await tick();
    expect(titles()).toEqual(["Atividade a"]);
  });

  it("todos os aparelhos saíram: o aviso fica para a tela", async () => {
    push.answer = { [PHONE]: "gone", [PC]: "gone" };
    await tick();
    expect(table("notification_devices")).toEqual([]);
    expect(table("notification_log")).toEqual([]);
  });

  it("adiado: avisa na hora e tira da lista só depois de enviar", async () => {
    db.tables.notification_log = [{ user_id: "ana", key: `reminder:${DAY}:a:09:00`, created_at: new Date().toISOString() }];
    db.tables.notification_snoozes = [
      { user_id: "ana", task_id: "a", avisar_em: new Date(Date.now() - 1000).toISOString() },
      { user_id: "ana", task_id: "b", avisar_em: new Date(Date.now() + 60_000).toISOString() },
    ];
    push.answer = { [PHONE]: "retry", [PC]: "retry" };
    await tick();
    expect(table("notification_snoozes")).toHaveLength(2);
    push.answer = {};
    await tick();
    expect(titles()).toEqual(["Atividade a"]);
    expect(table("notification_snoozes").map((s) => s.task_id)).toEqual(["b"]);
  });

  it("uma pessoa com problema não atrapalha as outras", async () => {
    db.tables.users.push({ id: "bia", auth_id: "auth-bia", nome: "Bia", role: "assistente", aprovado: true, organization_id: "acme" });
    db.tables.notification_prefs.push(prefs("bia"));
    db.tables.notification_devices.push(device("https://web.push.apple.com/bia", "bia"));
    db.tables.atividades = [task("ruim", "09:00", { titulo: { quebrado: true } }), task("b", "09:00", { user_id: "bia" })];
    await tick(false, ["ana", "bia"]);
    expect(titles("https://web.push.apple.com/bia")).toEqual(["Atividade b"]);
  });
});

describe("novidades (de 15 em 15 minutos)", () => {
  beforeEach(() => {
    Object.assign(db.tables.users[0], { role: "admin" });
    db.tables.atividades = [];
    db.tables.organizations.push({ id: "outra", nome: "Outra", status: "ativa", plano: "cliente", created_at: "2026-12-22T00:00:00Z" });
    db.tables.users.push(
      { id: "novo", nome: "Nino", aprovado: true, organization_id: "acme", created_at: "2026-12-22T00:00:00Z" },
      { id: "antigo", nome: "Abel", aprovado: true, organization_id: "acme", created_at: "2026-11-02T00:00:00Z" },
      { id: "de-fora", nome: "Fora", aprovado: true, organization_id: "outra", created_at: "2026-12-22T00:00:00Z" }
    );
  });

  it("só na conferência completa, e só da própria empresa", async () => {
    await tick(false);
    expect(push.sent).toEqual([]);
    await tick(true);
    expect(titles()).toEqual(["Nino entrou na equipe"]);
  });

  it("novidade com mais de 30 dias não volta depois que o registro vence", async () => {
    db.tables.notification_prefs = [prefs("ana", {}, "2026-10-01T00:00:00Z")];
    await tick(true);
    expect(titles()).toEqual(["Nino entrou na equipe"]);
  });

  it("pedido de compartilhamento de outra empresa fica fora", async () => {
    db.tables.users = db.tables.users.filter((u) => u.id !== "novo");
    db.tables.activity_share_requests = [
      { id: "s1", requester_id: "antigo", target_id: "ana", status: "pending" },
      { id: "s2", requester_id: "de-fora", target_id: "ana", status: "pending" },
    ];
    await tick(true);
    expect(titles()).toEqual(["Abel quer acompanhar sua agenda"]);
  });

  it("vendas: só para o dono da plataforma", async () => {
    db.tables.users = db.tables.users.filter((u) => u.id !== "novo");
    db.tables.leads = [{ id: "l1", nome: "Leo", empresa: "Loja", plano: null, status: "novo", created_at: "2026-12-22T00:00:00Z" }];
    await tick(true);
    expect(push.sent).toEqual([]);
    db.tables.platform_admins = [{ user_id: "ana" }];
    await tick(true);
    expect(titles()).toEqual(["Novo contato pelo site: Leo", "Nova empresa no teste grátis"]);
  });
});

describe("atividades que o gestor criou", () => {
  const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const given = (id: string, more = {}) =>
    task(id, null, { data: "2026-12-28", criado_por: "rafael", criado_em: ago(5), ...more });
  beforeEach(() => {
    db.tables.users.push({ id: "rafael", nome: "Rafael", role: "gerente", aprovado: true, organization_id: "acme", created_at: "2026-01-01T00:00:00Z" });
  });

  it("um aviso só, na conferência completa, sem repetir", async () => {
    db.tables.atividades = [given("a"), given("b", { criado_em: ago(1) })];
    await tick(false);
    expect(push.sent).toEqual([]);
    await tick(true);
    expect(titles()).toEqual(["Rafael adicionou 2 atividades para você"]);
    expect(push.sent[0].payload).toMatchObject({
      body: "Atividade a, Atividade b · seg., 28 de dez.",
      href: "/tarefas?periodo=personalizado&de=2026-12-28&ate=2026-12-28",
    });
    expect(push.sent[0].payload.token).toBeUndefined();
    await tick(true);
    expect(push.sent).toEqual([]);

    // Chegou outra: o aviso fala só dela.
    db.tables.atividades.push(given("c", { criado_em: ago(0) }));
    await tick(true);
    expect(titles()).toEqual(["Rafael adicionou uma atividade para você"]);
  });

  it("fica fora: a minha, a antiga sem autor, a concluída, a de dias atrás e a de quem desligou", async () => {
    db.tables.atividades = [
      given("minha", { criado_por: "ana" }),
      given("sem-autor", { criado_por: null, criado_em: null }),
      given("feita", { completed: true }),
      given("de-dias-atras", { criado_em: ago(40 * 60) }),
      given("de-outra-pessoa", { user_id: "bia" }),
    ];
    await tick(true);
    expect(push.sent).toEqual([]);

    db.tables.atividades = [given("nova")];
    db.tables.notification_prefs = [prefs("ana", { assigned: false })];
    await tick(true);
    expect(push.sent).toEqual([]);
  });

  it("não mostra o nome de quem não é mais da empresa", async () => {
    Object.assign(db.tables.users[1], { organization_id: "outra" });
    db.tables.atividades = [given("a")];
    await tick(true);
    expect(titles()).toEqual(["Seu gestor adicionou uma atividade para você"]);
  });

  it("banco sem a migração: os outros avisos saem e nada é registrado como erro", async () => {
    db.missing.add("atividades.criado_por").add("atividades.criado_em");
    db.tables.atividades = [task("a", "09:00")];
    await tick(true);
    expect(titles()).toEqual(["Atividade a"]);
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("aparelhos", () => {
  const user = { authId: "auth-ana", email: null, appId: "ana", nome: "Ana", role: "assistente", organizationId: "acme", multiOrg: true };
  const keys = {
    p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url"),
    auth: Buffer.alloc(16, 9).toString("base64url"),
  };
  const body = (endpoint = PHONE, more = {}) => ({ endpoint, ...keys, som: true, fuso: "America/Manaus", aparelho: "Chrome no Android", ...more });

  it("primeiro aparelho: guarda as escolhas e o fuso", async () => {
    db.tables.notification_devices = [];
    db.tables.notification_prefs = [];
    const r = await registerDevice(user, body(PHONE, { prefs: { leadMin: 5, inventado: 1 } }));
    expect(r.status).toBe(200);
    expect(table("notification_devices")).toMatchObject([{ user_id: "ana", endpoint: PHONE, aparelho: "Chrome no Android", som: true, ultimo_erro: null }]);
    expect((r.body as { id: string }).id).toBe(table("notification_devices")[0].id);
    expect(table("notification_prefs")[0]).toMatchObject({ fuso: "America/Manaus", prefs: { ...DEFAULT_PREFS, leadMin: 5 } });
    // Acabou de ativar: está com o sistema na frente.
    expect(table("notification_prefs")[0].pausado_ate).toBe(new Date(Date.now() + 100_000).toISOString());
  });

  it("com outro aparelho ativado, as escolhas do banco continuam", async () => {
    db.tables.notification_prefs = [prefs("ana", { leadMin: 30 })];
    await registerDevice(user, body("https://web.push.apple.com/novo", { prefs: { leadMin: 5 } }));
    expect(table("notification_prefs")[0].prefs).toMatchObject({ leadMin: 30 });
    expect(table("notification_devices")).toHaveLength(3);
  });

  it("o mesmo navegador com outra conta passa a ser de quem entrou", async () => {
    await registerDevice({ ...user, appId: "bia" }, body());
    expect(table("notification_devices").filter((d) => d.endpoint === PHONE)).toMatchObject([{ user_id: "bia" }]);
  });

  it("recusa endereço que não é de um serviço de avisos", async () => {
    for (const endpoint of ["https://exemplo.com/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.exemplo.com/x", ""]) {
      expect((await registerDevice(user, body(endpoint))).status).toBe(400);
    }
  });

  it("sem a migração no banco, responde que ainda não está ligado", async () => {
    db.missing.add("notification_devices").add("notification_prefs");
    expect((await registerDevice(user, body())).status).toBe(503);
    expect((await forgetDevice({ endpoint: PHONE })).status).toBe(204);
  });

  it("no máximo dez: os mais antigos saem", async () => {
    db.tables.notification_devices = Array.from({ length: 11 }, (_, i) =>
      device(`https://fcm.googleapis.com/n${i}`, "ana", { id: `n${i}`, created_at: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z` })
    );
    await registerDevice(user, body());
    const left = table("notification_devices").map((d) => d.endpoint);
    expect(left).toHaveLength(10);
    expect(left).toContain(PHONE);
    expect(left).not.toContain("https://fcm.googleapis.com/n0");
  });

  it("sair da conta tira só aquele aparelho", async () => {
    await forgetDevice({ endpoint: PHONE });
    expect(table("notification_devices").map((d) => d.endpoint)).toEqual([PC]);
    expect((await forgetDevice({})).status).toBe(400);
  });

  it("teste vai só para o aparelho que pediu, e só se for da pessoa", async () => {
    expect((await testDevice(user, { endpoint: PHONE }, 0)).status).toBe(200);
    expect(push.sent.map((s) => [s.to, s.payload.title])).toEqual([[PHONE, "Aviso de teste"]]);
    expect((await testDevice({ ...user, appId: "bia" }, { endpoint: PHONE }, 0)).status).toBe(404);
    push.answer[PHONE] = "retry";
    expect((await testDevice(user, { endpoint: PHONE }, 0)).status).toBe(502);
  });
});

describe("botões do aviso", () => {
  const token = async () => {
    await tick();
    return push.sent[0].payload.token as string;
  };

  it("concluir marca a atividade e tira o adiado", async () => {
    const t = await token();
    db.tables.notification_snoozes = [{ user_id: "ana", task_id: "a", avisar_em: new Date().toISOString() }];
    expect((await answerNotice({ token: t, fazer: "concluir" })).status).toBe(200);
    expect(table("atividades")[0].completed).toBe(true);
    expect(table("notification_snoozes")).toEqual([]);
  });

  it("adiar avisa de novo em 10 minutos", async () => {
    const r = await answerNotice({ token: await token(), fazer: "adiar" });
    expect(r.body).toEqual({ ok: true, at: new Date(Date.now() + 10 * 60_000).toISOString() });
    at("09:00");
    await tick();
    expect(titles()).toEqual(["Atividade a"]);
  });

  it("não aceita passe inventado, de outro tipo, vencido ou de quem perdeu o acesso", async () => {
    const t = await token();
    for (const bad of ["", "x", `${t}x`, signState({ u: "ana", a: "a" }), signState({ t: "aviso", u: "ana" })]) {
      expect((await answerNotice({ token: bad, fazer: "concluir" })).status).toBe(403);
    }
    expect((await answerNotice({ token: t, fazer: "excluir" })).status).toBe(400);
    db.tables.organizations[0].status = "suspensa";
    expect((await answerNotice({ token: t, fazer: "concluir" })).status).toBe(403);
    db.tables.organizations[0].status = "ativa";
    at("08:51", "2026-12-24");
    expect((await answerNotice({ token: t, fazer: "concluir" })).status).toBe(403);
    expect(table("atividades")[0].completed).toBe(false);
  });

  it("não conclui atividade que mudou de dono ou foi excluída", async () => {
    const t = await token();
    table("atividades")[0].user_id = "bia";
    expect((await answerNotice({ token: t, fazer: "concluir" })).status).toBe(404);
    expect(table("atividades")[0].completed).toBe(false);
  });
});

it("relógio de parede no fuso da pessoa", () => {
  const clock = (iso: string, zone: string) => {
    const d = wallClock(new Date(iso), zone);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
  };
  expect(clock("2026-12-23T11:50:00Z", "America/Sao_Paulo")).toEqual([2026, 12, 23, 8, 50]);
  expect(clock("2026-12-23T02:30:00Z", "America/Sao_Paulo")).toEqual([2026, 12, 22, 23, 30]);
  expect(clock("2026-12-23T03:00:00Z", "America/Sao_Paulo")).toEqual([2026, 12, 23, 0, 0]);
  expect(clock("2026-07-01T11:00:00Z", "Europe/Lisbon")).toEqual([2026, 7, 1, 12, 0]);
  expect(clock("2026-12-23T11:50:00Z", "Lugar/Nenhum")).toEqual([2026, 12, 23, 8, 50]);
});
