import crypto from "node:crypto";

/**
 * Envio de avisos aos aparelhos (Web Push), sem pacote externo:
 * criptografia da RFC 8291 e identificação do servidor da RFC 8292 (VAPID).
 *
 * A chave do servidor não é cadastrada em lugar nenhum: é calculada a partir da
 * SUPABASE_SERVICE_ROLE_KEY, sempre igual, e dela não se chega ao segredo. Se o
 * segredo do Supabase for trocado, ela muda junto, e cada aparelho se inscreve
 * de novo sozinho quando a pessoa abre o sistema.
 */

export type PushDevice = { endpoint: string; p256dh: string; auth: string };

export type PushMessage = {
  /** Conteúdo já em texto (JSON). Até 3993 bytes. */
  payload: string;
  /** Por quantos segundos o serviço guarda o aviso se o aparelho estiver desligado. */
  ttl: number;
  /** "high" acorda o celular na hora. */
  urgency?: "normal" | "high";
};

/**
 * - ok: o serviço aceitou;
 * - gone: o aparelho não existe mais (saiu, desinstalou, tirou a permissão);
 * - retry: falha passageira do serviço ou da rede;
 * - refused: o serviço recusou, e tentar de novo não resolve.
 */
export type PushResult = { status: "ok" | "gone" | "retry" | "refused"; detail?: string };

const MAX_PAYLOAD = 3993;
const RECORD_SIZE = 4096;
const TIMEOUT_MS = 10_000;

/**
 * Serviços de envio dos navegadores: Google (Chrome, Android), Mozilla, Microsoft
 * (Edge) e Apple. O endereço vem do navegador da pessoa; sem esta lista, daria
 * para fazer o servidor chamar qualquer endereço.
 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/,
  /^([a-z0-9-]+\.)+notify\.windows\.com$/,
  /^([a-z0-9-]+\.)*push\.apple\.com$/,
];

function b64url(data: Buffer): string {
  return data.toString("base64url");
}

function bytes(v: unknown): Buffer {
  return Buffer.from(typeof v === "string" ? v : "", "base64url");
}

/** Confere o que o navegador mandou. null = não é uma inscrição válida. */
export function parseDevice(raw: unknown): PushDevice | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const endpoint = typeof r.endpoint === "string" ? r.endpoint : "";
  if (endpoint.length > 1000 || /\s/.test(endpoint)) return null;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || !PUSH_HOSTS.some((h) => h.test(url.hostname))) return null;
  const key = bytes(r.p256dh);
  const auth = bytes(r.auth);
  if (key.length !== 65 || key[0] !== 4 || auth.length !== 16) return null;
  return { endpoint, p256dh: b64url(key), auth: b64url(auth) };
}

/* ------------------------------------------------------------------ */
/* Criptografia do conteúdo (RFC 8291)                                  */
/* ------------------------------------------------------------------ */

function hkdf(secret: Buffer, salt: Buffer, info: Buffer | string, size: number): Buffer {
  return Buffer.from(crypto.hkdfSync("sha256", secret, salt, info, size));
}

/** Só o aparelho consegue ler o resultado. `fixed` existe para o teste com o exemplo da norma. */
export function encryptPayload(
  payload: string,
  device: Pick<PushDevice, "p256dh" | "auth">,
  fixed?: { privateKey: Buffer; salt: Buffer }
): Buffer {
  const text = Buffer.from(payload, "utf8");
  if (text.length > MAX_PAYLOAD) throw new Error("Aviso grande demais para enviar.");

  const theirs = bytes(device.p256dh);
  const pair = crypto.createECDH("prime256v1");
  if (fixed) pair.setPrivateKey(fixed.privateKey);
  else pair.generateKeys();
  const ours = pair.getPublicKey();
  const salt = fixed?.salt ?? crypto.randomBytes(16);

  const ikm = hkdf(
    pair.computeSecret(theirs),
    bytes(device.auth),
    Buffer.concat([Buffer.from("WebPush: info\0"), theirs, ours]),
    32
  );
  const key = hkdf(ikm, salt, "Content-Encoding: aes128gcm\0", 16);
  const nonce = hkdf(ikm, salt, "Content-Encoding: nonce\0", 12);

  const cipher = crypto.createCipheriv("aes-128-gcm", key, nonce);
  // 0x02 marca o fim do último (e único) bloco.
  const sealed = Buffer.concat([cipher.update(Buffer.concat([text, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);

  const header = Buffer.alloc(21);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(ours.length, 20);
  return Buffer.concat([header, ours, sealed]);
}

/* ------------------------------------------------------------------ */
/* Identificação do servidor (RFC 8292)                                 */
/* ------------------------------------------------------------------ */

type Vapid = { publicKey: string; sign: crypto.KeyObject };

let vapid: { from: string; value: Vapid } | null = null;

function getVapid(): Vapid | null {
  const from = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!from) return null;
  if (vapid?.from === from) return vapid.value;
  // Não mude este texto: ele faz parte da chave, e os aparelhos inscritos parariam de receber.
  const d = hkdf(Buffer.from(from), Buffer.alloc(0), "coffe-planner avisos v1", 32);
  const pair = crypto.createECDH("prime256v1");
  pair.setPrivateKey(d);
  const pub = pair.getPublicKey();
  const jwk = { kty: "EC", crv: "P-256", d: b64url(d), x: b64url(pub.subarray(1, 33)), y: b64url(pub.subarray(33)) };
  vapid = { from, value: { publicKey: b64url(pub), sign: crypto.createPrivateKey({ key: jwk, format: "jwk" }) } };
  return vapid.value;
}

/** Chave que o navegador usa para se inscrever. null = avisos no aparelho desligados neste servidor. */
export function pushPublicKey(): string | null {
  return getVapid()?.publicKey ?? null;
}

const TOKEN_HOURS = 12;
const tokens = new Map<string, { key: string; value: string; until: number }>();

/** Um passe por serviço, reaproveitado: a Apple recusa quem renova a toda hora. */
function authorization(v: Vapid, endpoint: string, now: number): string {
  const aud = new URL(endpoint).origin;
  const saved = tokens.get(aud);
  if (saved && saved.key === v.publicKey && saved.until > now) return saved.value;
  const part = (o: unknown) => b64url(Buffer.from(JSON.stringify(o)));
  const body = `${part({ typ: "JWT", alg: "ES256" })}.${part({
    aud,
    exp: Math.floor(now / 1000) + TOKEN_HOURS * 3600,
    sub: process.env.APP_BASE_URL?.startsWith("https://") ? process.env.APP_BASE_URL : "https://coffeplanner.online",
  })}`;
  const sig = crypto.sign("sha256", Buffer.from(body), { key: v.sign, dsaEncoding: "ieee-p1363" });
  const value = `vapid t=${body}.${b64url(sig)}, k=${v.publicKey}`;
  tokens.set(aud, { key: v.publicKey, value, until: now + (TOKEN_HOURS - 2) * 3_600_000 });
  return value;
}

/* ------------------------------------------------------------------ */
/* Envio                                                                */
/* ------------------------------------------------------------------ */

function errorName(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 200) : "erro desconhecido";
}

export async function sendPush(device: PushDevice, message: PushMessage): Promise<PushResult> {
  const v = getVapid();
  if (!v) return { status: "refused", detail: "sem SUPABASE_SERVICE_ROLE_KEY" };
  // Confere de novo: o endereço veio do banco.
  if (!parseDevice(device)) return { status: "refused", detail: "endereço de aparelho inválido" };

  let init: RequestInit;
  try {
    init = {
      method: "POST",
      headers: {
        Authorization: authorization(v, device.endpoint, Date.now()),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: String(Math.max(1, Math.round(message.ttl))),
        Urgency: message.urgency ?? "normal",
      },
      body: new Uint8Array(encryptPayload(message.payload, device)),
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    };
  } catch (e) {
    // Chave que não serve ou aviso grande demais: tentar de novo não resolve.
    return { status: "refused", detail: errorName(e) };
  }

  try {
    const r = await fetch(device.endpoint, init);
    if (r.ok) return { status: "ok" };
    const detail = `${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`.trim();
    if (r.status === 404 || r.status === 410) return { status: "gone", detail };
    if (r.status === 429 || r.status >= 500) return { status: "retry", detail };
    return { status: "refused", detail };
  } catch (e) {
    return { status: "retry", detail: errorName(e) };
  }
}
