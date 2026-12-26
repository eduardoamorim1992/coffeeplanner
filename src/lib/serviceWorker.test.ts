/** O service worker de verdade (public/sw.js), num navegador simulado. */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const source = readFileSync("public/sw.js", "utf8");

type Shown = { title: string; options: NotificationOptions & { actions?: { action: string }[]; data?: Record<string, unknown> } };
const shown: Shown[] = [];
const request = vi.fn();
const openWindow = vi.fn();
let pages: { focused: boolean; visibilityState: string; focus: () => void; postMessage: (m: unknown) => void }[] = [];
let handlers: Record<string, (e: unknown) => void> = {};

const page = (more = {}) => ({ focused: false, visibilityState: "hidden", focus: vi.fn(), postMessage: vi.fn(), ...more });

/** Dispara um evento e espera o que o service worker pediu para esperar. */
async function fire(type: string, event: Record<string, unknown>) {
  const jobs: unknown[] = [];
  handlers[type]({ ...event, waitUntil: (p: unknown) => jobs.push(p) });
  await Promise.all(jobs);
}
const push = (data: unknown) =>
  fire("push", {
    data: {
      json: () => {
        if (data === undefined) throw new Error("ilegível");
        return data;
      },
    },
  });
const click = async (action: string, data: unknown) => {
  const close = vi.fn();
  await fire("notificationclick", { action, notification: { close, data } });
  expect(close).toHaveBeenCalled();
};

const task = { type: "task", id: "a", date: "2026-12-23", time: "09:00", title: "Reunião" };

beforeEach(() => {
  shown.length = 0;
  pages = [];
  handlers = {};
  request.mockReset();
  openWindow.mockReset();
  const self = {
    addEventListener: (type: string, cb: (e: unknown) => void) => (handlers[type] = cb),
    registration: { showNotification: async (title: string, options: Shown["options"]) => void shown.push({ title, options }) },
    clients: { matchAll: async () => pages, openWindow, claim: vi.fn() },
    skipWaiting: vi.fn(),
  };
  new Function("self", "fetch", source)(self, request);
});

describe("aviso recebido", () => {
  it("mostra com os botões e conta às telas abertas", async () => {
    pages = [page()];
    await push({ title: "Reunião", body: "Às 09:00", tag: "reminder:a", href: "/inicio", silent: true, task, token: "passe" });
    expect(shown).toHaveLength(1);
    expect(shown[0].title).toBe("Reunião");
    expect(shown[0].options).toMatchObject({ body: "Às 09:00", tag: "reminder:a", silent: true, data: { href: "/inicio", task, token: "passe" } });
    expect(shown[0].options.actions?.map((a) => a.action)).toEqual(["complete", "snooze"]);
    expect(pages[0].postMessage).toHaveBeenCalledWith({ type: "push" });
  });

  it("aviso que não é de atividade não tem botões", async () => {
    await push({ title: "3 atividades para hoje", tag: "briefing" });
    expect(shown[0].options.actions).toEqual([]);
  });

  it("o segundo teste aparece mesmo com o primeiro ainda na lista; os outros avisos não tocam duas vezes", async () => {
    await push({ title: "Aviso de teste", tag: "teste" });
    await push({ title: "Reunião", tag: "reminder:a" });
    expect(shown.map((s) => (s.options as { renotify?: boolean }).renotify)).toEqual([true, false]);
  });

  it("nunca fica calado: conteúdo ilegível também aparece", async () => {
    await push(undefined);
    expect(shown[0]).toMatchObject({ title: "Coffe Planner", options: { body: "Você tem um aviso novo." } });
  });
});

describe("toque no aviso", () => {
  const data = { href: "/inicio", task, token: "passe" };
  const answers = (ok: boolean, body: unknown) => request.mockResolvedValue({ ok, json: async () => body });

  it("abre o sistema fechado na tela certa", async () => {
    await click("", data);
    expect(openWindow).toHaveBeenCalledWith("/inicio");
  });

  it("com o sistema aberto, leva para a tela que já existe", async () => {
    pages = [page(), page({ visibilityState: "visible" })];
    await click("", data);
    expect(pages[1].focus).toHaveBeenCalled();
    expect(pages[1].postMessage).toHaveBeenCalledWith({ type: "notification-click", action: "open", href: "/inicio", task });
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("endereço de fora não é aberto", async () => {
    await click("", { href: "https://exemplo.com" });
    expect(openWindow).toHaveBeenCalledWith("/app");
  });

  it.each([
    ["complete", "concluir"],
    ["snooze", "adiar"],
  ])("%s resolve no servidor, sem abrir nada", async (action, fazer) => {
    pages = [page()];
    answers(true, { ok: true, at: "2026-12-23T12:10:00Z" });
    await click(action, data);
    expect(request).toHaveBeenCalledWith("/api/touch?acao=aviso", expect.objectContaining({ method: "POST" }));
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ token: "passe", fazer });
    expect(pages[0].postMessage).toHaveBeenCalledWith({ type: "notice-answered", action, task, at: "2026-12-23T12:10:00Z" });
    expect(pages[0].focus).not.toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
    expect(shown).toEqual([]);
  });

  it("se não der certo, avisa em vez de fingir que concluiu", async () => {
    answers(false, { error: "Este aviso venceu." });
    await click("complete", data);
    expect(shown[0].title).toBe("A atividade não foi concluída");
    expect(shown[0].options.body).toContain("Reunião");

    request.mockRejectedValue(new TypeError("Failed to fetch"));
    await click("snooze", data);
    expect(shown[1].title).toBe("O lembrete não foi adiado");
  });

  it("aviso criado pela própria tela continua sendo resolvido por ela", async () => {
    pages = [page()];
    await click("complete", { href: "/inicio", task });
    expect(request).not.toHaveBeenCalled();
    expect(pages[0].postMessage).toHaveBeenCalledWith({ type: "notification-click", action: "complete", href: "/inicio", task });
  });
});
