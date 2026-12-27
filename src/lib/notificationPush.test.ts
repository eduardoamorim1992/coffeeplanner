/** Tela e servidor de verdade, sobre um banco e um navegador simulados. */
import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));
vi.mock("../../api/_lib/supabaseAdmin", async () => {
  const { db } = await import("@/test/fakeDb");
  return { getSupabaseAdmin: () => db };
});
vi.mock("@/lib/presence", () => ({ touchPresence: vi.fn() }));
vi.mock("@/lib/playNotificationChime", () => ({ playNotificationChime: vi.fn() }));
const push = vi.hoisted(() => ({ sent: [] as [string, string][] }));
vi.mock("../../api/_lib/webPush", async (original) => ({
  ...(await original<typeof import("../../api/_lib/webPush")>()),
  sendPush: async (d: { endpoint: string }, m: { payload: string }) => {
    push.sent.push([d.endpoint, JSON.parse(m.payload).title]);
    return { status: "ok" };
  },
}));

import touch from "../../api/touch";
import { runNotices } from "../../api/_lib/pushEngine";
import { completeTask, followAnswer, snoozeTask } from "./notificationActions";
import {
  getNotifications,
  getPrefs,
  getPushMemo,
  setNotificationUser,
  setPrefs,
  setPushMemo,
  wasDelivered,
} from "./notificationCenter";
import { startNotificationEngine } from "./notificationEngine";
import {
  deviceName,
  disablePush,
  enablePush,
  forgetOtherDevices,
  getPushState,
  isPhone,
  removeDevice,
  setPushUser,
  syncPush,
  testPush,
} from "./notificationPush";
import { emitTasksChanged } from "./taskEvents";

const DAY = "2026-12-23";
const PHONE = "https://web.push.apple.com/celular";
const keys = {
  p256dh: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url"),
  auth: Buffer.alloc(16, 9).toString("base64url"),
};

/* ---------- navegador ---------- */

type Sub = { endpoint: string; options: { applicationServerKey: ArrayBuffer }; toJSON: () => unknown; unsubscribe: () => Promise<boolean> };
const browser = {
  sub: null as Sub | null,
  created: 0,
  shown: [] as string[],
  permission: "granted" as NotificationPermission,
  fails: false,
  /** Quanto demora para se inscrever (ms). */
  takes: 0,
  requests: [] as string[],
};
const registration = {
  pushManager: {
    getSubscription: async () => browser.sub,
    subscribe: async (o: { applicationServerKey: Uint8Array }) => {
      if (browser.takes) await new Promise((r) => setTimeout(r, browser.takes));
      if (browser.fails) throw new DOMException("push service error", "AbortError");
      const endpoint = `https://fcm.googleapis.com/fcm/send/pc-${++browser.created}`;
      browser.sub = {
        endpoint,
        options: { applicationServerKey: new Uint8Array(o.applicationServerKey).buffer },
        toJSON: () => ({ endpoint, keys }),
        unsubscribe: async () => {
          browser.sub = null;
          return true;
        },
      };
      return browser.sub;
    },
  },
  getNotifications: async () => [],
  showNotification: async (title: string) => void browser.shown.push(title),
};

/** `focus`: a janela do sistema está na frente; `visible`: a aba aparece. */
function look(focus: boolean, visible = focus) {
  vi.spyOn(document, "hasFocus").mockReturnValue(focus);
  Object.defineProperty(document, "visibilityState", { value: visible ? "visible" : "hidden", configurable: true });
}
async function leave() {
  look(false);
  window.dispatchEvent(new Event("blur"));
  document.dispatchEvent(new Event("visibilitychange"));
  await vi.advanceTimersByTimeAsync(2000);
}
async function comeBack() {
  look(true);
  window.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(100);
}

/* ---------- servidor ---------- */

async function api(url: string, init: RequestInit = {}) {
  if (db.offline) throw new TypeError("Failed to fetch");
  const acao = new URL(url, "https://coffeplanner.online").searchParams.get("acao") ?? "";
  browser.requests.push(acao);
  let status = 200;
  let body: unknown;
  const res = {
    statusCode: 200,
    setHeader: () => res,
    status: (n: number) => ((status = n), res),
    json: (v: unknown) => ((body = v), res),
    send: () => res,
    end: () => res,
  };
  const { Authorization } = (init.headers ?? {}) as Record<string, string>;
  await touch(
    { method: init.method ?? "GET", headers: { authorization: Authorization }, query: { acao }, body: init.body ? JSON.parse(String(init.body)) : null },
    res as never
  );
  return new Response(status === 204 ? null : JSON.stringify(body ?? null), { status });
}

const table = (name: string) => db.tables[name] ?? [];
const prefsOf = (user = "ana") => table("notification_prefs").find((p) => p.user_id === user);

/** O relógio do banco, que na produção é a função notification_tick: chama quem tem aparelho e não está em uso. */
async function serverTick(completo = false) {
  push.sent = [];
  const free = table("notification_prefs").filter((p) => !p.pausado_ate || Date.parse(p.pausado_ate as string) <= Date.now());
  const pessoas = free.map((p) => p.user_id).filter((id) => table("notification_devices").some((d) => d.user_id === id));
  const id = crypto.randomUUID();
  db.tables.notification_runs = [{ id, completo, pessoas, started_at: null, created_at: new Date().toISOString() }];
  await runNotices(id);
  return push.sent;
}

/* ---------- cenário ---------- */

const task = (id: string, hora: string | null, more = {}) => ({
  id, user_id: "ana", data: DAY, hora, titulo: `Atividade ${id}`, completed: false, prioridade: "media", ...more,
});
const phone = (more = {}) => ({
  id: "celular", user_id: "ana", endpoint: PHONE, ...keys, aparelho: "iPhone", som: true, ultimo_erro: null, created_at: "2026-12-02T00:00:00Z", ...more,
});
const signIn = (who: "ana" | "bia") => {
  db.signal("SIGNED_IN", { access_token: "tok", user: { id: `auth-${who}`, email: `${who}@x.com` } });
  setNotificationUser(`auth-${who}`);
};
/** Fecha a página e abre de novo: a memória some, o navegador lembra. */
const reload = () => setPushUser(null);
const settle = () => vi.advanceTimersByTimeAsync(10);
/** Outra aba: o mesmo navegador e o mesmo banco, com a memória separada. */
async function otherTab() {
  vi.resetModules();
  vi.doMock("@/test/fakeDb", () => ({ db }));
  (await import("./notificationCenter")).setNotificationUser("auth-ana");
  return import("./notificationPush");
}
async function sync(user = "ana") {
  await syncPush(user);
  await settle();
}

const ui = { active: () => true, show: vi.fn(), summary: vi.fn() };
const onScreen = () => ui.show.mock.calls.map(([n]) => n.title);
let stop: (() => void) | null = null;
async function open() {
  stop = startNotificationEngine(ui);
  await vi.advanceTimersByTimeAsync(100);
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 23, 8, 40) });
  localStorage.clear();
  db.reset();
  db.tables = {
    users: [
      { id: "ana", nome: "Ana", email: "ana@x.com", role: "assistente", aprovado: true, organization_id: "acme" },
      { id: "bia", nome: "Bia", email: "bia@x.com", role: "assistente", aprovado: true, organization_id: "acme" },
    ],
    organizations: [{ id: "acme", nome: "Acme", status: "ativa", plano: "cliente" }],
    atividades: [],
  };
  db.rpcs = {
    my_context: () => ({ profile_id: "ana", role: "assistente", organization: { id: "acme", nome: "Acme", status: "ativa", plano: "cliente" } }),
    notification_in_use: ({ p_on }) => {
      const row = prefsOf();
      if (row) row.pausado_ate = p_on ? new Date(Date.now() + 100_000).toISOString() : null;
    },
  };
  Object.assign(browser, { sub: null, created: 0, shown: [], permission: "granted", fails: false, takes: 0, requests: [] });
  push.sent = [];
  ui.show.mockClear();
  ui.summary.mockClear();
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "segredo");
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { get permission() { return browser.permission; } });
  vi.stubGlobal("fetch", api);
  Object.defineProperty(navigator, "serviceWorker", {
    value: Object.assign(new EventTarget(), { ready: Promise.resolve(registration), getRegistration: async () => registration }),
    configurable: true,
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  look(true);
  setNotificationUser(null);
  setPushUser(null);
  signIn("ana");
  setPrefs({ briefing: false, wrapUp: false });
});
afterEach(() => {
  stop?.();
  stop = null;
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("ativar neste aparelho", () => {
  it("sem tocar em Ativar, nada é inscrito, mesmo com a permissão já dada", async () => {
    await sync();
    expect(getPushState()).toMatchObject({ here: "invite", devices: [] });
    expect(browser.created).toBe(0);
    expect(table("notification_devices")).toEqual([]);
  });

  it("ativar inscreve o aparelho com as escolhas da pessoa", async () => {
    setPrefs({ leadMin: 30, sound: false });
    expect(await enablePush()).toBe(true);
    expect(table("notification_devices")).toMatchObject([{ user_id: "ana", endpoint: browser.sub?.endpoint, som: false }]);
    expect(prefsOf()?.prefs).toMatchObject({ leadMin: 30, briefing: false });
    expect(getPushState()).toMatchObject({ here: "on", hereId: table("notification_devices")[0].id });
  });

  it("recarregar a página não inscreve de novo", async () => {
    await enablePush();
    reload();
    await sync();
    expect(getPushState().here).toBe("on");
    expect(browser.created).toBe(1);
    expect(browser.requests.filter((r) => r === "ativar")).toHaveLength(1);
  });

  it("outra aba enquanto o navegador ainda se inscreve: um pedido só, um aparelho só", async () => {
    browser.takes = 30_000;
    const asking = enablePush();
    await vi.advanceTimersByTimeAsync(1000);
    const other = await otherTab();
    void other.syncPush("ana");
    await vi.advanceTimersByTimeAsync(35_000);
    expect(await asking).toBe(true);
    expect(other.getPushState().here).toBe("on");
    expect(browser.created).toBe(1);
    expect(table("notification_devices")).toHaveLength(1);
  });

  it("se o pedido da outra aba não der em nada, esta pede", async () => {
    browser.takes = 5000;
    browser.fails = true;
    const asking = enablePush();
    await vi.advanceTimersByTimeAsync(1000);
    const other = await otherTab();
    void other.syncPush("ana");
    await vi.advanceTimersByTimeAsync(4500);
    expect(await asking).toBe(false);
    browser.fails = false;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(other.getPushState().here).toBe("on");
    expect(browser.created).toBe(1);
  });

  it("o navegador trocou de endereço: o antigo sai da lista", async () => {
    await enablePush();
    await registration.pushManager.subscribe({ applicationServerKey: Buffer.from(browser.sub!.options.applicationServerKey) });
    reload();
    await sync();
    expect(table("notification_devices").map((d) => d.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/pc-2"]);
    expect(getPushState().devices).toHaveLength(1);
  });

  it("desativar tira o aparelho e não volta sozinho", async () => {
    await enablePush();
    await disablePush();
    expect(table("notification_devices")).toEqual([]);
    expect(browser.sub).toBeNull();
    reload();
    await sync();
    expect(getPushState().here).toBe("off");
    expect(browser.created).toBe(1);
  });

  it("removido por outro aparelho: não volta sozinho, só se a pessoa ativar", async () => {
    await enablePush();
    const id = getPushState().hereId as string;
    // No celular, a pessoa tira o computador da lista.
    reload();
    await sync();
    await removeDevice(id);
    expect(table("notification_devices")).toEqual([]);

    reload();
    await sync();
    expect(getPushState().here).toBe("off");
    expect(browser.sub).toBeNull();
    expect(await enablePush()).toBe(true);
  });

  it("apagado pelo servidor, com erro no envio ou com a chave trocada: inscreve de novo", async () => {
    await enablePush();
    db.tables.notification_devices = [];
    reload();
    await sync();
    expect(getPushState().here).toBe("on");
    expect(table("notification_devices").map((d) => d.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/pc-2"]);

    table("notification_devices")[0].ultimo_erro = "403 recusado";
    reload();
    await sync();
    expect(table("notification_devices").map((d) => d.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/pc-3"]);

    browser.sub!.options.applicationServerKey = new Uint8Array(65).buffer;
    reload();
    await sync();
    expect(table("notification_devices").map((d) => d.endpoint)).toEqual(["https://fcm.googleapis.com/fcm/send/pc-4"]);
  });

  it("outra pessoa no mesmo navegador não herda a inscrição", async () => {
    await enablePush();
    reload();
    signIn("bia");
    await sync("bia");
    expect(getPushState()).toMatchObject({ here: "invite", devices: [] });
    expect(browser.sub).toBeNull();
    expect(table("notification_devices")).toEqual([]);
  });

  it.each([true, false])("permissão retirada no navegador: o aparelho sai da lista (o navegador apagou a inscrição: %s)", async (erased) => {
    await enablePush();
    browser.permission = "denied";
    if (erased) browser.sub = null;
    reload();
    await sync();
    expect(getPushState()).toMatchObject({ here: "no", devices: [] });
    expect(table("notification_devices")).toEqual([]);
  });

  it("o teste chega neste aparelho cinco segundos depois", async () => {
    await enablePush();
    const sending = testPush();
    await vi.advanceTimersByTimeAsync(4000);
    expect(push.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(1500);
    await sending;
    expect(push.sent).toEqual([[browser.sub?.endpoint, "Aviso de teste"]]);
  });
});

describe("a senha mudou", () => {
  const ids = () => table("notification_devices").map((d) => d.id);
  beforeEach(() => {
    db.tables.notification_devices = [phone(), phone({ id: "da-bia", user_id: "bia", endpoint: `${PHONE}-bia` })];
  });

  it("só o aparelho em uso continua na lista; o de outra pessoa não muda", async () => {
    await enablePush();
    const { hereId } = getPushState();
    expect(await forgetOtherDevices()).toBe(1);
    expect(ids()).toEqual(["da-bia", hereId]);
    expect(getPushState()).toMatchObject({ here: "on", devices: [{ id: hereId }] });
  });

  it("trocada pelo link do e-mail, num navegador sem avisos: todos os da pessoa saem", async () => {
    expect(await forgetOtherDevices()).toBe(1);
    expect(ids()).toEqual(["da-bia"]);
  });

  it("quem entra com a senha nova no aparelho que saiu volta a receber, sem ativar de novo", async () => {
    await enablePush();
    await open();
    const { id } = getPushMemo();
    // A troca é feita em outro navegador da pessoa.
    setPushMemo({ id: "outro" });
    expect(await forgetOtherDevices()).toBe(2);
    setPushMemo({ id });
    db.signal("SIGNED_OUT", null);
    await vi.advanceTimersByTimeAsync(100);
    expect(browser.sub).toBeNull();
    signIn("ana");
    await vi.advanceTimersByTimeAsync(100);
    expect(getPushState().here).toBe("on");
    expect(table("notification_devices").filter((d) => d.user_id === "ana")).toHaveLength(1);
  });

  it("banco ainda sem a lista de aparelhos: não há o que tirar", async () => {
    db.missing.add("notification_devices");
    expect(await forgetOtherDevices()).toBe(0);
  });

  it("sem internet, não diz que tirou", async () => {
    await enablePush();
    db.offline = true;
    await expect(forgetOtherDevices()).rejects.toBeTruthy();
    expect(getPushState().devices).toHaveLength(2);
  });
});

describe("quando não dá para receber com o sistema fechado", () => {
  const same = async (here = "no") => {
    expect(await enablePush()).toBe(false);
    expect(getPushState()).toMatchObject({ here, devices: [] });
    // Os avisos com o sistema aberto continuam.
    db.tables.atividades = [task("a", "08:45")];
    look(false);
    await open();
    expect(browser.shown).toEqual(["Atividade a"]);
  };
  it("migração ainda não rodou", async () => {
    ["prefs", "devices", "log", "snoozes"].forEach((t) => db.missing.add(`notification_${t}`));
    await same();
  });
  it("servidor sem a chave", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    await same();
  });
  it("navegador sem o recurso", async () => {
    Reflect.deleteProperty(window, "PushManager");
    await same();
  });
  it("navegador que recusa, sem insistir a cada ciclo", async () => {
    browser.fails = true;
    await same("failed");
    browser.fails = false;
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(browser.created).toBe(0);
    expect(getPushState().here).toBe("failed");
  });
  it("navegador que recusava e foi ajustado: ao reabrir, o aparelho entra sozinho", async () => {
    browser.fails = true;
    await enablePush();
    browser.fails = false;
    reload();
    await sync();
    expect(getPushState().here).toBe("on");
    expect(table("notification_devices")).toHaveLength(1);
  });
  describe("navegador que passa do prazo para se inscrever", () => {
    /** Toca em "Ativar" num navegador que leva 50 segundos. Devolve depois de o prazo vencer. */
    async function slowly() {
      browser.takes = 50_000;
      const asking = enablePush();
      await vi.advanceTimersByTimeAsync(41_000);
      expect(await asking).toBe(false);
      expect(getPushState().here).toBe("failed");
    }

    it("o aparelho entra sozinho assim que ele termina", async () => {
      await slowly();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(getPushState().here).toBe("on");
      expect(browser.created).toBe(1);
      expect(table("notification_devices")).toHaveLength(1);
    });

    it("com outra aba aberta, as duas ficam com o mesmo aparelho", async () => {
      browser.takes = 50_000;
      void enablePush();
      await vi.advanceTimersByTimeAsync(1000);
      const other = await otherTab();
      void other.syncPush("ana");
      await vi.advanceTimersByTimeAsync(55_000);
      expect([getPushState().here, other.getPushState().here]).toEqual(["on", "on"]);
      expect(browser.created).toBe(1);
      expect(table("notification_devices")).toHaveLength(1);
    });

    it("se a pessoa desistiu nesse meio-tempo, não entra", async () => {
      await slowly();
      await disablePush();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(getPushState().here).toBe("off");
      expect(browser.sub).toBeNull();
      expect(table("notification_devices")).toHaveLength(0);
    });
  });

  it("sem internet, tenta de novo em um minuto", async () => {
    await enablePush();
    reload();
    db.offline = true;
    await sync();
    expect(getPushState().here).toBeNull();
    db.offline = false;
    await vi.advanceTimersByTimeAsync(61_000);
    await sync();
    expect(getPushState().here).toBe("on");
  });
});

describe("cada aviso sai uma vez", () => {
  beforeEach(() => {
    db.tables.atividades = [task("a", "09:00")];
    db.tables.notification_devices = [phone()];
    // O mesmo fuso de quem roda o teste: no GitHub não é o de São Paulo.
    const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
    db.tables.notification_prefs = [{ user_id: "ana", prefs: getPrefs(), fuso, created_at: "2026-12-02T00:00:00Z", pausado_ate: null }];
  });
  const at = (h: number, m: number) => vi.setSystemTime(new Date(2026, 11, 23, h, m));
  /** A pessoa mexe no sistema até esta hora. */
  const useUntil = async (h: number, m: number) => {
    const end = new Date(2026, 11, 23, h, m).getTime();
    while (Date.now() < end) {
      window.dispatchEvent(new Event("pointermove"));
      await vi.advanceTimersByTimeAsync(Math.min(20_000, end - Date.now()));
    }
  };

  it("com o sistema na frente: na tela, e nenhum aparelho toca", async () => {
    await enablePush();
    await open();
    await useUntil(8, 50);
    expect(await serverTick()).toEqual([]);
    await useUntil(8, 51);
    expect(onScreen()).toEqual(["Atividade a"]);
    expect(table("notification_log")).toMatchObject([{ key: `reminder:${DAY}:a:09:00`, na_tela: true }]);
    await leave();
    expect(await serverTick()).toEqual([]);
  });

  it("com o sistema fechado: em todos os aparelhos ativados", async () => {
    await enablePush();
    await open();
    await leave();
    stop?.();
    at(8, 50);
    expect((await serverTick()).map(([to]) => to).sort()).toEqual([browser.sub?.endpoint, PHONE].sort());
    expect(await serverTick()).toEqual([]);
  });

  it("ao sair, os aparelhos já tocam no minuto seguinte", async () => {
    await enablePush();
    await open();
    await useUntil(8, 49);
    await vi.advanceTimersByTimeAsync(40_000);
    window.dispatchEvent(new Event("pointermove"));
    await leave();
    at(8, 50);
    expect(await serverTick()).toHaveLength(2);
  });

  it("em segundo plano: a tela espera o servidor, e o aviso só entra no sino", async () => {
    await enablePush();
    await open();
    await leave();
    at(8, 50);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(browser.shown).toEqual([]);
    expect(await serverTick()).toHaveLength(2);
    navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "push" } }));
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(browser.shown).toEqual([]);
    expect(getNotifications()).toMatchObject([{ title: "Atividade a", read: false }]);
  });

  it("se o servidor falhar, a tela em segundo plano avisa sozinha", async () => {
    await enablePush();
    await open();
    await leave();
    at(8, 50);
    await vi.advanceTimersByTimeAsync(140_000);
    expect(browser.shown).toEqual([]);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(browser.shown).toEqual(["Atividade a"]);
    expect(await serverTick()).toEqual([]);
  });

  it("neste aparelho não ativado: a aba avisa como hoje, e o celular também toca", async () => {
    await open();
    await leave();
    at(8, 50);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(browser.shown).toEqual(["Atividade a"]);
    expect(await serverTick()).toEqual([[PHONE, "Atividade a"]]);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(browser.shown).toHaveLength(1);
    expect(getNotifications()).toHaveLength(1);
  });

  it("parada há mais de 3 minutos com o sistema aberto: os aparelhos tocam", async () => {
    await enablePush();
    await open();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(await serverTick()).toHaveLength(2);
    // Voltou a mexer: a tela volta a responder pelos avisos.
    window.dispatchEvent(new Event("pointerdown"));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(Date.parse(prefsOf()?.pausado_ate as string)).toBeGreaterThan(Date.now());
  });

  it("dois no mesmo instante, um deles acabou de sair no celular: só o outro aparece", async () => {
    db.tables.atividades = [task("a", "09:01"), task("adiada", null)];
    await enablePush();
    await open();
    await vi.advanceTimersByTimeAsync(55_000);
    snoozeTask({ type: "task", id: "adiada", date: DAY, time: null, title: "Atividade adiada" });
    await useUntil(8, 50);
    await vi.advanceTimersByTimeAsync(50_000);
    // Depois da última leitura do registro: só ao pedir a vez a tela descobre.
    table("notification_log").push({
      user_id: "ana", key: `reminder:${DAY}:a:09:01`, kind: "reminder", title: "Atividade a", na_tela: false, created_at: new Date().toISOString(),
    });
    await useUntil(8, 52);
    expect(onScreen()).toEqual(["Atividade adiada"]);
    expect(getNotifications().map((n) => n.title).sort()).toEqual(["Atividade a", "Atividade adiada"]);
  });

  it("atividade criada em cima da hora não vira aviso depois que a pessoa fecha", async () => {
    db.tables.atividades = [];
    await enablePush();
    await open();
    db.tables.atividades = [task("nova", "08:45")];
    emitTasksChanged();
    await vi.advanceTimersByTimeAsync(1000);
    await leave();
    expect(await serverTick()).toEqual([]);
  });

  it("novo aparelho: não repete o que já saiu e põe no sino", async () => {
    at(8, 50);
    await serverTick();
    look(false);
    await open();
    expect(browser.shown).toEqual([]);
    expect(getNotifications().map((n) => n.title)).toEqual(["Atividade a"]);
  });

  it("adiar na tela e fechar: o servidor lembra", async () => {
    await enablePush();
    await open();
    await useUntil(8, 51);
    expect(onScreen()).toEqual(["Atividade a"]);
    snoozeTask({ type: "task", id: "a", date: DAY, time: "09:00", title: "Atividade a" });
    await leave();
    stop?.();
    at(9, 0);
    expect(await serverTick()).toEqual([]);
    at(9, 2);
    expect(await serverTick()).toHaveLength(2);
    expect(table("notification_snoozes")).toEqual([]);
  });

  it("adiar e continuar usando: volta na tela e o servidor não repete", async () => {
    await enablePush();
    await open();
    await useUntil(8, 51);
    snoozeTask({ type: "task", id: "a", date: DAY, time: "09:00", title: "Atividade a" });
    await useUntil(9, 2);
    expect(onScreen()).toEqual(["Atividade a", "Atividade a"]);
    expect(table("notification_snoozes")).toEqual([]);
    await leave();
    expect(await serverTick()).toEqual([]);
    expect(table("notification_snoozes")).toEqual([]);
  });

  it("adiado sem internet, ou antes de ativar, chega ao servidor depois", async () => {
    db.tables.notification_devices = [];
    await open();
    snoozeTask({ type: "task", id: "a", date: DAY, time: "09:00", title: "Atividade a" });
    expect(table("notification_snoozes")).toEqual([]);
    await enablePush();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(table("notification_snoozes")).toMatchObject([{ user_id: "ana", task_id: "a" }]);
  });

  it("concluir na tela tira o adiado do servidor", async () => {
    await enablePush();
    await open();
    const t = { type: "task" as const, id: "a", date: DAY, time: "09:00", title: "Atividade a" };
    snoozeTask(t);
    await settle();
    expect(table("notification_snoozes")).toHaveLength(1);
    await completeTask(t);
    await settle();
    expect(table("notification_snoozes")).toEqual([]);
    expect(table("atividades")[0].completed).toBe(true);
  });

  it("botão do aviso tocado com a tela em segundo plano: o sino acompanha", async () => {
    await enablePush();
    await open();
    await leave();
    at(8, 50);
    await serverTick();
    navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: { type: "push" } }));
    await settle();
    const t = { type: "task" as const, id: "a", date: DAY, time: "09:00", title: "Atividade a" };
    followAnswer(t, new Date(2026, 11, 23, 9, 0).getTime());
    expect(getNotifications()[0]).toMatchObject({ status: "snoozed", statusNote: "09:00" });
    table("atividades")[0].completed = true;
    followAnswer(t);
    expect(getNotifications()[0].status).toBe("done");
  });

  it("silenciar vale na hora para os aparelhos, mesmo fechando em seguida", async () => {
    await enablePush();
    await open();
    setPrefs({ mutedUntil: new Date(2026, 11, 23, 9, 30).getTime() });
    await settle();
    await leave();
    stop?.();
    at(8, 50);
    expect(await serverTick()).toEqual([]);
    expect(table("notification_log")).toHaveLength(1); // no sino
  });

  it("escolhas mudadas em outro aparelho valem aqui; o som é de cada um", async () => {
    setPrefs({ sound: false });
    await enablePush();
    await open();
    prefsOf()!.prefs = { ...getPrefs(), leadMin: 30, sound: true };
    await leave();
    await vi.advanceTimersByTimeAsync(16 * 60_000);
    expect(getPrefs()).toMatchObject({ leadMin: 30, sound: false });
    // E o que muda aqui vai para lá.
    setPrefs({ leadMin: 5 });
    setPrefs({ leadMin: 15 });
    await settle();
    expect(prefsOf()?.prefs).toMatchObject({ leadMin: 15 });
  });

  it("escolha mudada sem internet não é desfeita pelo servidor", async () => {
    await enablePush();
    await open();
    db.offline = true;
    setPrefs({ leadMin: 60 });
    await settle();
    db.offline = false;
    reload();
    await sync();
    expect(getPrefs().leadMin).toBe(60);
    expect(prefsOf()?.prefs).toMatchObject({ leadMin: 60 });
  });

  it("sair da conta tira o aparelho; ao entrar de novo, ele volta", async () => {
    await enablePush();
    await open();
    db.signal("SIGNED_OUT", null);
    await vi.advanceTimersByTimeAsync(100);
    expect(browser.sub).toBeNull();
    expect(table("notification_devices").map((d) => d.id)).toEqual(["celular"]);
    db.signal("SIGNED_IN", { access_token: "tok", user: { id: "auth-ana", email: "ana@x.com" } });
    await vi.advanceTimersByTimeAsync(100);
    expect(getPushState().here).toBe("on");
    expect(table("notification_devices")).toHaveLength(2);
  });

  it("saiu, e a página recarregou antes de avisar o servidor: ao abrir sem conta, o aparelho sai da lista", async () => {
    await enablePush();
    db.signal("SIGNED_OUT", null);
    await open();
    expect(browser.sub).toBeNull();
    expect(table("notification_devices").map((d) => d.id)).toEqual(["celular"]);
  });

  it("aberto sem internet, com o acesso vencido: a conta continua aqui, e o aparelho na lista", async () => {
    await enablePush();
    vi.spyOn(db.auth, "getSession").mockResolvedValue({ data: { session: null }, error: new Error("Failed to fetch") } as never);
    await open();
    expect(browser.sub).not.toBeNull();
    expect(table("notification_devices")).toHaveLength(2);
  });

  it("ao voltar, o que saiu nos aparelhos já está no sino", async () => {
    await enablePush();
    await open();
    await leave();
    at(8, 50);
    await serverTick();
    await comeBack();
    expect(onScreen()).toEqual([]);
    expect(getNotifications().map((n) => n.title)).toEqual(["Atividade a"]);
    expect(wasDelivered(`reminder:${DAY}:a:09:00`)).toBe(true);
  });
});

it("nome do aparelho", () => {
  const ua = (s: string) => `Mozilla/5.0 (${s}`;
  const chrome = ") AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 ";
  expect(deviceName(ua(`Windows NT 10.0; Win64; x64${chrome}Safari/537.36`), 0)).toBe("Chrome no Windows");
  expect(deviceName(ua(`Windows NT 10.0; Win64; x64${chrome}Safari/537.36 Edg/159.0.0.0`), 0)).toBe("Edge no Windows");
  expect(deviceName(ua(`Linux; Android 10; K${chrome}Mobile Safari/537.36`), 5)).toBe("Chrome no Android");
  expect(deviceName(ua("X11; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0"), 0)).toBe("Firefox no Linux");
  expect(deviceName(ua("iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1"), 5)).toBe("iPhone");
  const mac = ua("Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.0 Safari/605.1.15");
  expect([deviceName(mac, 0), isPhone(mac, 0)]).toEqual(["Safari no Mac", false]);
  expect([deviceName(mac, 5), isPhone(mac, 5)]).toEqual(["iPad", true]);

  // O Brave se apresenta igual ao Chrome.
  Object.defineProperty(navigator, "brave", { value: {}, configurable: true });
  expect(deviceName(ua(`Windows NT 10.0; Win64; x64${chrome}Safari/537.36`), 0)).toBe("Brave no Windows");
  Reflect.deleteProperty(navigator, "brave");
});
