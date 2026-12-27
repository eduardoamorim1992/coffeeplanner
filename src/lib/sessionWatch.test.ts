/** Com a biblioteca do Supabase de verdade: quem tira a conta do aparelho é ela. */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const box = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase", () => ({
  get supabase() {
    return box.client;
  },
}));
const toast = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { watchSession } from "./sessionWatch";

const KEY = "conta";
const ANA = { id: "ana", aud: "authenticated", email: "ana@exemplo.com", app_metadata: {}, user_metadata: {}, created_at: "" };

let store: Map<string, string>;
let session: "ativa" | "encerrada" | "sem internet";
const server = vi.fn(async () => {
  if (session === "sem internet") throw new TypeError("Failed to fetch");
  const headers = { "Content-Type": "application/json", "x-supabase-api-version": "2024-01-01" };
  return session === "ativa"
    ? new Response(JSON.stringify(ANA), { status: 200, headers })
    : new Response(JSON.stringify({ code: "session_not_found", message: "Session from session_id claim in JWT does not exist" }), {
        status: 403,
        headers,
      });
});
let exits: string[];
let stop: () => void;
let deafen: () => void;

const show = (state: "visible" | "hidden") => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Bloqueia o celular e abre de novo depois deste tempo. */
const lockFor = async (ms: number) => {
  show("hidden");
  await wait(ms);
  show("visible");
  await wait(0);
};

beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
  toast.info.mockClear();
  server.mockClear();
  session = "ativa";
  store = new Map([
    [
      KEY,
      JSON.stringify({
        access_token: "acesso",
        refresh_token: "renova",
        token_type: "bearer",
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: ANA,
      }),
    ],
  ]);
  const client: SupabaseClient = createClient("http://conta.exemplo", "anon", {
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
    global: { fetch: server },
  });
  box.client = client;
  exits = [];
  const { data } = client.auth.onAuthStateChange((event) => event === "SIGNED_OUT" && exits.push(event));
  deafen = () => data.subscription.unsubscribe();
  await wait(0);
  stop = watchSession();
});
afterEach(() => {
  stop();
  deafen();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a sessão acabou em outro aparelho", () => {
  it("ao abrir a tela, sai da conta e explica", async () => {
    session = "encerrada";
    await lockFor(60_000);
    expect(exits).toHaveLength(1);
    expect(store.has(KEY)).toBe(false);
    expect(toast.info).toHaveBeenCalledWith(
      "Este aparelho saiu da conta",
      expect.objectContaining({ description: "Se você trocou a senha, entre com a nova." })
    );
  });

  it("com a tela sempre na frente, sai em até 5 minutos", async () => {
    session = "encerrada";
    await wait(5 * 60_000);
    expect(exits).toHaveLength(1);
  });

  it("aberta logo depois de uma pergunta, sai em até 30 segundos", async () => {
    await lockFor(60_000);
    session = "encerrada";
    await lockFor(5_000);
    expect(exits).toHaveLength(0);
    await wait(30_000);
    expect(exits).toHaveLength(1);
  });

  it("sem internet não sai; quando ela volta, sai na hora", async () => {
    session = "sem internet";
    await lockFor(60_000);
    expect(exits).toHaveLength(0);
    expect(store.has(KEY)).toBe(true);
    session = "encerrada";
    window.dispatchEvent(new Event("online"));
    await wait(0);
    expect(exits).toHaveLength(1);
  });
});

describe("a sessão continua valendo", () => {
  it("nada muda, e trocar de janela toda hora não vira um pedido por troca", async () => {
    for (let i = 0; i < 60; i++) {
      await wait(1_000);
      window.dispatchEvent(new Event("focus"));
    }
    expect(server.mock.calls.length).toBeLessThanOrEqual(2);
    expect(store.has(KEY)).toBe(true);
    expect(exits).toHaveLength(0);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("escondida, não pergunta", async () => {
    show("hidden");
    await wait(60 * 60_000 - 120_000);
    expect(server).not.toHaveBeenCalled();
  });
});

it("sem conta, não pergunta ao servidor nem mostra aviso", async () => {
  store.clear();
  await lockFor(60_000);
  expect(server).not.toHaveBeenCalled();
  expect(toast.info).not.toHaveBeenCalled();
});
