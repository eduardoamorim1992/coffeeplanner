import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { access_token: "tok" } } })),
    },
  },
}));

import { touchPresence } from "./presence";

describe("touchPresence", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  });

  it("envia no máximo uma vez a cada 15 minutos", async () => {
    const t0 = 1_700_000_000_000;
    await touchPresence(t0);
    await touchPresence(t0 + 5 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(1);

    await touchPresence(t0 + 16 * 60_000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("manda o token do usuário para /api/touch", async () => {
    await touchPresence(Date.now());
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("/api/touch");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });
});
