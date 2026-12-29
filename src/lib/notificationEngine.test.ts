import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[]>,
  overdue: 0,
  context: null as unknown,
  calls: [] as string[],
  authCbs: [] as ((event: string, session: unknown) => void)[],
  session: { user: { id: "auth-1", email: "ana@exemplo.com" }, access_token: "t" } as unknown,
}));

vi.mock("@/lib/supabase", () => {
  // Consulta encadeada mínima: devolve o que o teste pôs na tabela.
  const query = (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "gte", "lte", "lt", "or", "order", "range"]) q[m] = () => q;
    // Estes filtram de verdade: é por eles que se sabe o que outra pessoa criou, e quando.
    let keep = (_r: Record<string, unknown>) => true;
    const where = (test: typeof keep) => {
      const before = keep;
      keep = (r) => before(r) && test(r);
      return q;
    };
    q.neq = (c: string, v: unknown) => where((r) => r[c] != null && r[c] !== v);
    q.gt = (c: string, v: string) => where((r) => r[c] != null && Date.parse(r[c] as string) > Date.parse(v));
    q.maybeSingle = async () => ({ data: db.tables[table]?.[0] ?? null, error: null });
    q.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => {
      db.calls.push(table);
      const data = ((db.tables[table] ?? []) as Record<string, unknown>[]).filter(keep);
      return Promise.resolve({ data, error: null, count: db.overdue }).then(ok, ko);
    };
    return q;
  };
  return {
    supabase: {
      from: query,
      rpc: async (name: string) => ({ data: name === "my_context" ? db.context : [], error: null }),
      auth: {
        getSession: async () => ({ data: { session: db.session } }),
        getUser: async () => ({ data: { user: (db.session as { user: unknown } | null)?.user ?? null } }),
        onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
          db.authCbs.push(cb);
          return { data: { subscription: { unsubscribe: () => db.authCbs.splice(db.authCbs.indexOf(cb), 1) } } };
        },
      },
    },
  };
});
vi.mock("@/lib/presence", () => ({ touchPresence: vi.fn() }));
vi.mock("@/lib/playNotificationChime", () => ({ playNotificationChime: vi.fn() }));

import { playNotificationChime } from "@/lib/playNotificationChime";
import { emitTasksChanged } from "@/lib/taskEvents";
import { canReceive, deliver, startNotificationEngine, syncTaskNotices } from "./notificationEngine";
import {
  DEFAULT_PREFS,
  addNotification,
  getNotifications,
  setNotificationUser,
  setPrefs,
  wasDelivered,
} from "./notificationCenter";
import type { Draft } from "./notificationRules";

const TODAY = "2026-12-23";
const ui = { active: vi.fn(() => true), show: vi.fn(), summary: vi.fn() };
const system = vi.fn();

function screen(opts: { focus: boolean; visible?: boolean; permission?: NotificationPermission }) {
  vi.spyOn(document, "hasFocus").mockReturnValue(opts.focus);
  Object.defineProperty(document, "visibilityState", { value: opts.visible === false ? "hidden" : "visible", configurable: true });
  const Fake = Object.assign(
    function (this: unknown, title: string, o: unknown) {
      system(title, o);
    },
    { permission: opts.permission ?? "default" }
  );
  vi.stubGlobal("Notification", Fake);
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 8, 50) });
  localStorage.clear();
  setNotificationUser(null);
  vi.clearAllMocks();
  ui.active.mockReturnValue(true);
  db.tables = { users: [{ id: "eu", role: "assistente", aprovado: true, nome: "Ana" }] };
  db.context = { profile_id: "eu", role: "assistente", organization: { id: "o", nome: "Acme", status: "ativa", plano: "cliente" } };
  db.overdue = 0;
  db.calls = [];
  screen({ focus: true });
  // O perfil fica guardado entre consultas; aqui cada teste tem o seu.
  db.authCbs.forEach((cb) => cb("SIGNED_IN", db.session));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const row = (id: string, hora: string | null, completed = false) => ({
  id,
  titulo: `Atividade ${id}`,
  hora,
  data: TODAY,
  completed,
  prioridade: "media",
});

describe("onde o aviso aparece", () => {
  const draft = (n: number): Draft => ({ keys: [`k${n}`], kind: "system", title: `Aviso ${n}` });
  beforeEach(() => setNotificationUser("ana"));

  it("sistema na frente: na tela, com som, e nada de notificação do sistema", async () => {
    screen({ focus: true, permission: "granted" });
    expect(await deliver([draft(1)], ui, DEFAULT_PREFS)).toBe(0);
    expect(ui.show).toHaveBeenCalledTimes(1);
    expect(playNotificationChime).toHaveBeenCalledTimes(1);
    expect(system).not.toHaveBeenCalled();
    expect(getNotifications()).toHaveLength(1);
  });

  it("em segundo plano: só a notificação do sistema", async () => {
    screen({ focus: false, visible: false, permission: "granted" });
    expect(await deliver([draft(1)], ui, DEFAULT_PREFS)).toBe(0);
    expect(system).toHaveBeenCalledWith("Aviso 1", expect.objectContaining({ tag: "k1", silent: false }));
    expect(ui.show).not.toHaveBeenCalled();
    expect(playNotificationChime).not.toHaveBeenCalled();
  });

  it("em segundo plano e sem permissão: conta como perdido", async () => {
    screen({ focus: false, visible: false });
    expect(await deliver([draft(1), draft(2)], ui, DEFAULT_PREFS)).toBe(2);
    expect(ui.show).not.toHaveBeenCalled();
    expect(getNotifications()).toHaveLength(2);
  });

  it("não repete, respeita o som desligado e o silêncio", async () => {
    await deliver([draft(1)], ui, { ...DEFAULT_PREFS, sound: false });
    await deliver([draft(1)], ui, DEFAULT_PREFS);
    expect(ui.show).toHaveBeenCalledTimes(1);
    expect(playNotificationChime).not.toHaveBeenCalled();

    await deliver([draft(2)], ui, { ...DEFAULT_PREFS, mutedUntil: Date.now() + 1000 });
    expect(ui.show).toHaveBeenCalledTimes(1);
    expect(getNotifications().map((n) => n.title)).toEqual(["Aviso 2", "Aviso 1"]);
  });

  it("muitos de uma vez: mostra dois e resume o resto", async () => {
    await deliver([1, 2, 3, 4, 5].map(draft), ui, DEFAULT_PREFS);
    expect(ui.show).toHaveBeenCalledTimes(2);
    expect(ui.summary).toHaveBeenCalledWith("Mais 3 avisos no sino");
    expect(getNotifications()).toHaveLength(5);
  });

  it("no celular, mostra um e resume o resto", async () => {
    vi.stubGlobal("innerWidth", 390);
    await deliver([1, 2, 3].map(draft), ui, DEFAULT_PREFS);
    vi.unstubAllGlobals();
    expect(ui.show).toHaveBeenCalledTimes(1);
    expect(ui.summary).toHaveBeenCalledWith("Mais 2 avisos no sino");
  });
});

describe("motor", () => {
  const start = async () => {
    const stop = startNotificationEngine(ui);
    await vi.advanceTimersByTimeAsync(50);
    return stop;
  };
  const titles = () => ui.show.mock.calls.map(([n]) => n.title);

  it("avisa uma vez, mesmo com vários ciclos", async () => {
    setNotificationUser("auth-1");
    setPrefs({ briefing: false });
    db.tables.atividades = [row("a", "09:00:00"), row("b", "15:00:00")];
    const stop = await start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(titles()).toEqual(["Atividade a"]);
    stop();
  });

  it("resumo da manhã sai uma vez e só depois do horário escolhido", async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 6, 0));
    db.tables.atividades = [row("a", "15:00")];
    db.overdue = 2;
    const stop = await start();
    expect(titles()).toEqual([]);
    vi.setSystemTime(new Date(2026, 11, 23, 7, 0));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(titles()).toEqual(["1 atividade para hoje"]);
    stop();
  });

  it("primeiro acesso no fim do dia: só o fechamento", async () => {
    vi.setSystemTime(new Date(2026, 11, 23, 18, 0));
    db.tables.atividades = [row("a", null), row("b", null, true)];
    const stop = await start();
    expect(titles()).toEqual(["Falta 1 de 2 atividades de hoje"]);
    expect(wasDelivered(`briefing:${TODAY}`)).toBe(true);
    stop();
  });

  it("não lembra da atividade que a pessoa acabou de criar em cima da hora", async () => {
    setNotificationUser("auth-1");
    setPrefs({ briefing: false });
    db.tables.atividades = [];
    const stop = await start();
    db.tables.atividades = [row("nova", "08:55")];
    emitTasksChanged();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(titles()).toEqual([]);
    stop();
  });

  describe("o gestor criou uma atividade para mim", () => {
    const given = (id: string, data: string, hora: string | null = null) => ({
      ...row(id, hora),
      data,
      criado_por: "rafael",
      criado_em: new Date().toISOString(),
    });
    const changed = vi.fn();
    beforeEach(() => {
      setNotificationUser("auth-1");
      setPrefs({ briefing: false });
      db.tables.users.push({ id: "rafael", nome: "Rafael" });
      db.tables.atividades = [];
      window.addEventListener("tasks:changed", changed);
    });
    afterEach(() => {
      window.removeEventListener("tasks:changed", changed);
      Reflect.deleteProperty(navigator, "serviceWorker");
    });

    it("um aviso só, uma vez, e a tela aberta busca de novo", async () => {
      const stop = await start();
      db.tables.atividades = [given("x", "2026-12-28"), given("y", "2026-12-29")];
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      expect(titles()).toEqual(["Rafael adicionou 2 atividades para você"]);
      expect(changed).toHaveBeenCalledTimes(1);
      // Chegou outra: o aviso fala só dela.
      db.tables.atividades.push(given("z", "2026-12-30"));
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(titles().slice(1)).toEqual(["Rafael adicionou uma atividade para você"]);
      expect(getNotifications()[0].body).toContain("Atividade z");
      expect(changed).toHaveBeenCalledTimes(2);
      stop();
    });

    it("desligado em Configurações, não avisa", async () => {
      setPrefs({ assigned: false });
      const stop = await start();
      db.tables.atividades = [given("x", "2026-12-28")];
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      expect(titles()).toEqual([]);
      stop();
    });

    it("começa daqui a pouco: o lembrete sai mesmo assim", async () => {
      const worker = new EventTarget();
      Object.defineProperty(navigator, "serviceWorker", { value: worker, configurable: true });
      const stop = await start();
      db.tables.atividades = [given("já", TODAY, "08:58")];
      // O servidor avisou primeiro, com a tela aberta.
      worker.dispatchEvent(new MessageEvent("message", { data: { type: "push" } }));
      expect(changed).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(4 * 60_000);
      expect(titles()).toEqual(["Atividade já", "Rafael adicionou uma atividade para você"]);
      stop();
    });
  });

  it("ao voltar, conta o que chegou enquanto a pessoa estava fora", async () => {
    setNotificationUser("auth-1");
    setPrefs({ briefing: false });
    db.tables.atividades = [row("a", "09:00")];
    screen({ focus: false, visible: false });
    const stop = await start();
    expect(ui.show).not.toHaveBeenCalled();
    screen({ focus: true });
    window.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(50);
    expect(ui.summary).toHaveBeenCalledWith("1 aviso enquanto você estava fora");
    stop();
  });

  it("se outra aba está em uso, quem avisa é ela", async () => {
    db.tables.atividades = [row("a", "09:00")];
    screen({ focus: false, visible: false, permission: "granted" });
    localStorage.setItem("notif:tab-in-use", String(Date.now()));
    const stop = await start();
    expect(system).not.toHaveBeenCalled();
    // A outra aba fechou: esta assume.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(system).toHaveBeenCalled();
    stop();
  });

  it("fora do sistema (login, site) não avisa nem consulta", async () => {
    ui.active.mockReturnValue(false);
    db.tables.atividades = [row("a", "09:00")];
    const stop = await start();
    expect(db.calls).toEqual([]);
    expect(ui.show).not.toHaveBeenCalled();
    // Entrou: confere na hora, sem esperar o próximo ciclo.
    ui.active.mockReturnValue(true);
    stop.wake();
    await vi.advanceTimersByTimeAsync(50);
    expect(ui.show).toHaveBeenCalled();
    stop();
  });

  it("ao sair da conta, para e esquece a pessoa", async () => {
    db.tables.atividades = [row("a", "15:00")];
    const stop = await start();
    ui.show.mockClear();
    db.authCbs.forEach((cb) => cb("SIGNED_OUT", null));
    await vi.advanceTimersByTimeAsync(10);
    db.tables.atividades = [row("a", "08:55")];
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(ui.show).not.toHaveBeenCalled();
    expect(getNotifications()).toEqual([]);
    stop();
  });

  it("admin sabe de cadastro pendente e do fim do teste", async () => {
    setNotificationUser("auth-1");
    setPrefs({ briefing: false });
    db.tables.users = [
      { id: "eu", role: "admin", aprovado: true, nome: "Ana" },
      { id: "p", nome: "Paula", aprovado: false, created_at: "2026-12-23T10:00:00Z" },
    ];
    db.context = {
      profile_id: "eu",
      role: "admin",
      organization: { id: "o", status: "ativa", plano: "teste", trial_ends_at: new Date(2026, 11, 24, 8, 0).toISOString() },
    };
    const stop = await start();
    expect(titles()).toEqual(["Cadastro esperando aprovação", "O teste grátis termina amanhã"]);
    stop();
  });
});

it("quem está sem acesso não recebe avisos", () => {
  const org = { id: "o", nome: "", status: "ativa" as const, plano: "teste" as const, trialEndsAt: "2026-01-01T00:00:00Z", createdAt: null };
  const ctx = (o: typeof org | null, isPlatformAdmin = false) => ({ profileId: "eu", role: "assistente", isPlatformAdmin, organization: o });
  const me = { aprovado: true, role: "assistente" };
  expect(canReceive(me, null)).toBe(true);
  expect(canReceive({ ...me, aprovado: false }, null)).toBe(false);
  expect(canReceive(me, ctx(null))).toBe(false);
  expect(canReceive(me, ctx(org))).toBe(false); // teste encerrado
  expect(canReceive(me, ctx({ ...org, plano: "cliente" as never }))).toBe(true);
  expect(canReceive(me, ctx(org, true))).toBe(true);
});

it("o sino acompanha o que mudou em outras telas", () => {
  setNotificationUser("ana");
  const add = (id: string) =>
    addNotification({ kind: "reminder", title: id, action: { type: "task", id, date: TODAY, time: "09:00", title: id } });
  add("feita");
  add("pendente");
  add("excluida");
  syncTaskNotices([row("feita", "09:00", true), row("pendente", "09:00")], TODAY);
  expect(getNotifications().map((n) => [n.title, n.status])).toEqual([
    ["pendente", undefined],
    ["feita", "done"],
  ]);
  // Reaberta em outra tela.
  syncTaskNotices([row("feita", "09:00"), row("pendente", "09:00")], TODAY);
  expect(getNotifications()[1].status).toBeUndefined();
});
