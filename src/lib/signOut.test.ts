/** Com a biblioteca do Supabase de verdade: é ela que limpa o navegador e avisa o resto do sistema. */
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const box = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase", () => ({
  get supabase() {
    return box.client;
  },
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { signOutHere } from "./signOut";

const KEY = "conta";
const store = new Map<string, string>();
let events: string[];
let asked: string[];
let reply: () => Response;
let deafen: () => void;

const refuse = (status: number, code: string) =>
  new Response(JSON.stringify({ code, message: code }), {
    status,
    headers: { "Content-Type": "application/json", "x-supabase-api-version": "2024-01-01" },
  });

/** Conta aberta, com o acesso valendo por mais `seconds` (negativo: já venceu). */
const keepSession = (seconds: number) =>
  store.set(
    KEY,
    JSON.stringify({
      access_token: "acesso",
      refresh_token: "renova",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + seconds,
      user: { id: "ana" },
    })
  );

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  toast.error.mockClear();
  reply = () => new Response(null, { status: 204 });
  events = [];
  asked = [];
  store.clear();
  keepSession(3600);
  const client = createClient("http://conta.exemplo", "anon", {
    auth: {
      storageKey: KEY,
      storage: {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => void store.set(k, v),
        removeItem: (k) => void store.delete(k),
      },
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: async (url) => {
        asked.push(String(url));
        return reply();
      },
    },
  });
  box.client = client;
  const { data } = client.auth.onAuthStateChange((event) => void events.push(event));
  deafen = () => data.subscription.unsubscribe();
  await vi.waitFor(() => expect(events).toContain("INITIAL_SESSION"));
  events = [];
});
afterEach(() => {
  deafen();
  vi.restoreAllMocks();
});

describe("sair da conta", () => {
  it("encerra só a sessão deste aparelho, e o resto do sistema fica sabendo", async () => {
    expect(await signOutHere()).toBe(true);
    expect(asked).toEqual(["http://conta.exemplo/auth/v1/logout?scope=local"]);
    expect(store.size).toBe(0);
    // É por este evento que o aparelho sai da lista de avisos.
    expect(events).toEqual(["SIGNED_OUT"]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  // As versões novas da biblioteca limpam o navegador antes de falar com o servidor. Se este
  // teste falhar numa atualização, sem internet a pessoa já sai, e o aviso virou mentira.
  it("sem internet, a conta continua aberta, e a pessoa fica sabendo", async () => {
    reply = () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await signOutHere()).toBe(false);
    expect(store.has(KEY)).toBe(true);
    expect(events).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith("Não foi possível sair", { description: "Confira a internet e tente de novo." });
  });

  it("o servidor recusou o pedido: a conta continua aberta, e a pessoa fica sabendo", async () => {
    reply = () => refuse(429, "over_request_rate_limit");
    expect(await signOutHere()).toBe(false);
    expect(store.has(KEY)).toBe(true);
    expect(toast.error).toHaveBeenCalledOnce();
  });

  it.each([
    ["ainda vale", 3600, () => refuse(403, "session_not_found")],
    ["já venceu", -60, () => refuse(400, "refresh_token_not_found")],
  ])("a senha mudou em outro aparelho, e o acesso daqui %s: sai, sem dizer que falhou", async (_, seconds, answer) => {
    keepSession(seconds);
    reply = answer;
    expect(await signOutHere()).toBe(true);
    expect(store.size).toBe(0);
    expect(events).toEqual(["SIGNED_OUT"]);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
