import { beforeEach, describe, expect, it, vi } from "vitest";

/* Outlook no servidor: não duplica reuniões e só conecta no navegador que pediu. */

const m = vi.hoisted(() => ({ insert: vi.fn(), upsert: vi.fn(), fetchTasksFrom: vi.fn(), events: vi.fn() }));

vi.mock("../../api/_lib/supabaseAdmin", () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: { access_token: "a", token_expires_at: "2999-01-01T00:00:00Z" },
            error: null,
          }),
        }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
      insert: async (v: unknown) => {
        m.insert(v);
        return { error: null };
      },
      upsert: async (v: unknown) => {
        m.upsert(v);
        return { error: null };
      },
    }),
  }),
}));
vi.mock("../../api/_lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/_lib/auth")>()),
  requireUser: async () => ({ appId: "u1" }),
}));
vi.mock("../../api/_lib/tasks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/_lib/tasks")>()),
  fetchTasksFrom: m.fetchTasksFrom,
}));
vi.mock("../../api/_lib/msGraph", () => ({
  buildAuthorizeUrl: (state: string) => `https://ms/?state=${state}`,
  exchangeCodeForTokens: async () => ({ access_token: "a", expires_in: 3600 }),
  fetchCalendarEvents: m.events,
  refreshTokens: vi.fn(),
}));

import authUrl from "../../api/outlook/auth-url";
import callback from "../../api/outlook/callback";
import sync from "../../api/outlook/sync";

type Handler = (...args: Parameters<typeof sync>) => Promise<unknown>;
async function chamar(h: Handler, req: Record<string, unknown>) {
  const res = {
    statusCode: 0,
    body: {} as Record<string, unknown>,
    headers: {} as Record<string, string>,
    status(c: number) {
      res.statusCode = c;
      return res;
    },
    json(b: Record<string, unknown>) {
      res.body = b;
      return res;
    },
    setHeader(k: string, v: string) {
      res.headers[k] = v;
      return res;
    },
    end: () => res,
  };
  await h({ headers: {}, query: {}, ...req } as never, res as never);
  return res;
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  vi.stubEnv("OUTLOOK_STATE_SECRET", "segredo-de-teste");
  vi.stubEnv("MS_CLIENT_ID", "cid");
  vi.stubEnv("MS_REDIRECT_URI", "https://site.test/api/outlook/callback");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("sincronizar", () => {
  beforeEach(() => m.events.mockResolvedValue([{ title: "Daily", date: "2027-01-04", time: "09:00" }]));

  it("reconhece a reunião já importada, mesmo com segundos no horário", async () => {
    m.fetchTasksFrom.mockResolvedValue([{ data: "2027-01-04", hora: "09:00:00", titulo: "[Outlook] Daily" }]);
    expect((await chamar(sync, { method: "POST" })).body).toEqual({ inserted: 0, total: 1 });
    expect(m.insert).not.toHaveBeenCalled();
  });

  it("sem conseguir ler a agenda, não importa nada", async () => {
    m.fetchTasksFrom.mockRejectedValue(new Error("fora"));
    expect((await chamar(sync, { method: "POST" })).statusCode).toBe(500);
    expect(m.insert).not.toHaveBeenCalled();
  });
});

describe("conectar", () => {
  async function pedir() {
    const r = await chamar(authUrl, { method: "GET", headers: { host: "www.site.test" } });
    return { cookie: r.headers["Set-Cookie"], state: new URL(String(r.body.url)).searchParams.get("state")! };
  }

  it("aceita a volta no navegador que pediu, com ou sem www", async () => {
    const { cookie, state } = await pedir();
    expect(cookie).toMatch(/HttpOnly; SameSite=Lax; Secure; Domain=site\.test$/);
    const r = await chamar(callback, { query: { code: "c", state }, headers: { cookie: cookie.split(";")[0] } });
    expect(r.headers.Location).toContain("outlook=conectado");
    expect(m.upsert).toHaveBeenCalled();
  });

  it("recusa o link aberto em outro navegador", async () => {
    const { state } = await pedir();
    const r = await chamar(callback, { query: { code: "c", state } });
    expect(r.headers.Location).toContain("outlook=erro");
    expect(m.upsert).not.toHaveBeenCalled();
  });
});
