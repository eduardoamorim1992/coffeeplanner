import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encryptPayload, parseDevice, pushPublicKey, sendPush } from "../../api/_lib/webPush";

/** Exemplo da RFC 8291, seção 5 e apêndice A. */
const RFC = {
  text: "When I grow up, I want to be a watermelon",
  privateKey: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  devicePrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  header:
    "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  sealed: "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ",
};
const raw = (s: string) => Buffer.from(s, "base64url");

const device = (endpoint = "https://fcm.googleapis.com/fcm/send/abc") => ({
  endpoint,
  p256dh: RFC.p256dh,
  auth: RFC.auth,
});

/** O que o navegador faz ao receber: só ele tem a chave particular. */
function open(body: Buffer): string {
  const salt = body.subarray(0, 16);
  const theirs = body.subarray(21, 86);
  const me = crypto.createECDH("prime256v1");
  me.setPrivateKey(raw(RFC.devicePrivate));
  const kdf = (secret: Buffer, s: Buffer, info: Buffer | string, n: number) =>
    Buffer.from(crypto.hkdfSync("sha256", secret, s, info, n));
  const ikm = kdf(
    me.computeSecret(theirs),
    raw(RFC.auth),
    Buffer.concat([Buffer.from("WebPush: info\0"), raw(RFC.p256dh), theirs]),
    32
  );
  const d = crypto.createDecipheriv("aes-128-gcm", kdf(ikm, salt, "Content-Encoding: aes128gcm\0", 16), kdf(ikm, salt, "Content-Encoding: nonce\0", 12));
  d.setAuthTag(body.subarray(-16));
  const out = Buffer.concat([d.update(body.subarray(86, -16)), d.final()]);
  expect(out[out.length - 1]).toBe(2);
  return out.subarray(0, -1).toString("utf8");
}

describe("criptografia", () => {
  it("dá exatamente o resultado do exemplo da norma", () => {
    const body = encryptPayload(RFC.text, RFC, { privateKey: raw(RFC.privateKey), salt: raw(RFC.salt) });
    expect(body.toString("hex")).toBe(Buffer.concat([raw(RFC.header), raw(RFC.sealed)]).toString("hex"));
  });

  it("cada envio usa chave nova, e o aparelho consegue ler", () => {
    const a = encryptPayload("Reunião às 10:00 ☕", RFC);
    const b = encryptPayload("Reunião às 10:00 ☕", RFC);
    expect(a.equals(b)).toBe(false);
    expect(open(a)).toBe("Reunião às 10:00 ☕");
  });

  it("não envia além do limite do serviço", () => {
    expect(encryptPayload("a".repeat(3993), RFC)).toHaveLength(4096);
    expect(() => encryptPayload("a".repeat(3994), RFC)).toThrow();
  });
});

describe("endereço do aparelho", () => {
  it("aceita os serviços dos navegadores", () => {
    for (const host of [
      "fcm.googleapis.com",
      "updates.push.services.mozilla.com",
      "wns2-bl2p.notify.windows.com",
      "web.push.apple.com",
    ]) {
      expect(parseDevice(device(`https://${host}/x`))).not.toBeNull();
    }
  });

  it("recusa qualquer outro lugar", () => {
    for (const url of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://a@fcm.googleapis.com/x",
      "https://fcm.googleapis.com.exemplo.com/x",
      "https://exemplo.com/fcm.googleapis.com",
      "https://notify.windows.com.exemplo.com/x",
      "https://xpush.apple.com/x",
      "https://127.0.0.1/x",
      "https://localhost/x",
      "",
    ]) {
      expect(parseDevice(device(url)), url).toBeNull();
    }
  });

  it("recusa chaves fora do tamanho", () => {
    expect(parseDevice({ ...device(), auth: "abc" })).toBeNull();
    expect(parseDevice({ ...device(), p256dh: RFC.auth })).toBeNull();
    expect(parseDevice(null)).toBeNull();
  });
});

describe("envio", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "segredo-do-teste");
    vi.stubGlobal("fetch", fetchMock);
    // O jsdom não tem AbortSignal.timeout (o Node tem).
    vi.stubGlobal("AbortSignal", { timeout: () => undefined });
    fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 201 }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const send = (d = device()) => sendPush(d, { payload: "oi", ttl: 600, urgency: "high" });

  it("a chave sai do segredo do Supabase, sempre a mesma", () => {
    // Se este valor mudar, os aparelhos inscritos param de receber até a pessoa abrir o sistema.
    const key = "BFNyWMnH06SVqwcX7phl1hSTILPTVPVMqf8Q71aGvmslOIsWvvkftB96CRp11q_xQF_7oHu9Be3itJplqf-YmTk";
    expect(pushPublicKey()).toBe(key);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "outro-segredo");
    expect(pushPublicKey()).not.toBe(key);
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", " segredo-do-teste\n");
    expect(pushPublicKey()).toBe(key);
  });

  it("sem o segredo no servidor, fica desligado", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(pushPublicKey()).toBeNull();
    expect((await send()).status).toBe("refused");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("manda o conteúdo fechado e se identifica com um passe válido", async () => {
    expect(await send()).toEqual({ status: "ok" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://fcm.googleapis.com/fcm/send/abc");
    expect(init.headers).toMatchObject({ TTL: "600", Urgency: "high", "Content-Encoding": "aes128gcm" });
    expect(open(Buffer.from(init.body))).toBe("oi");

    const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(init.headers.Authorization) as RegExpExecArray;
    expect(k).toBe(pushPublicKey());
    const [h, p, s] = t.split(".");
    const pub = raw(k);
    const jwk = { kty: "EC", crv: "P-256", x: pub.subarray(1, 33).toString("base64url"), y: pub.subarray(33).toString("base64url") };
    const ok = crypto.verify(
      "sha256",
      Buffer.from(`${h}.${p}`),
      { key: crypto.createPublicKey({ key: jwk, format: "jwk" }), dsaEncoding: "ieee-p1363" },
      raw(s)
    );
    expect(ok).toBe(true);
    const claims = JSON.parse(raw(p).toString());
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.sub).toMatch(/^https:\/\//);
    const hours = (claims.exp - Date.now() / 1000) / 3600;
    expect(hours).toBeGreaterThan(1);
    expect(hours).toBeLessThan(24);
  });

  it("reaproveita o passe no mesmo serviço", async () => {
    await send();
    await send();
    await send(device("https://web.push.apple.com/abc"));
    const auth = fetchMock.mock.calls.map(([, init]) => init.headers.Authorization);
    expect(auth[0]).toBe(auth[1]);
    expect(auth[2]).not.toBe(auth[0]);
  });

  it("sabe o que fazer com cada resposta", async () => {
    const answer = async (status: number) => {
      fetchMock.mockResolvedValueOnce(new Response("motivo", { status }));
      return (await send()).status;
    };
    expect(await answer(404)).toBe("gone");
    expect(await answer(410)).toBe("gone");
    expect(await answer(429)).toBe("retry");
    expect(await answer(503)).toBe("retry");
    expect(await answer(403)).toBe("refused");
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await send()).status).toBe("retry");
  });
});
