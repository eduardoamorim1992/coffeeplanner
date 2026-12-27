/**
 * Avisos com o sistema fechado: inscreve este aparelho no serviço de avisos do
 * navegador e mantém a tela de acordo com o servidor (api/_lib/pushEngine.ts).
 *
 * Só é inscrito o aparelho em que a pessoa tocou em "Ativar". Quem grava a
 * chave do aviso no banco é quem mostra: com o sistema na frente, a tela; fora
 * isso, o servidor, que envia aos aparelhos ativados. Sem a migração no banco,
 * sem a chave no servidor ou num navegador que não recebe avisos, nada muda: os
 * avisos continuam saindo só com o sistema aberto.
 */
import { useSyncExternalStore } from "react";
import { logKey, logRows, type Draft } from "../../api/_lib/notificationRules";
import { supabase } from "@/lib/supabase";
import { getMyProfile } from "@/lib/tasks";
import {
  adoptPrefs,
  deliveredAfter,
  getPrefs,
  getPushMemo,
  importNotifications,
  markDelivered,
  mergeSnoozes,
  onPrefsEdited,
  setPushMemo,
  snoozeSaved,
  wasDelivered,
  type RemoteNotice,
  type Snooze,
} from "@/lib/notificationCenter";

export type PushDevice = {
  id: string;
  endpoint: string;
  aparelho: string;
  som: boolean;
  ultimo_erro: string | null;
  created_at: string;
};

export type PushState = {
  /**
   * - on: este aparelho recebe os avisos;
   * - invite: dá para ativar, e a pessoa ainda não decidiu;
   * - off: dá para ativar, mas a pessoa desligou aqui;
   * - failed: a pessoa ativou, mas o navegador não conseguiu se inscrever;
   * - no: aqui não dá.
   * null: ainda não se sabe.
   */
  here: "on" | "invite" | "off" | "failed" | "no" | null;
  hereId: string | null;
  /** Aparelhos ativados pela pessoa. Com algum, quem avisa fora da tela é o servidor. */
  devices: PushDevice[];
};

/** Aparelhos e escolhas mudam pouco. */
const SETTINGS_EVERY_MS = 15 * 60_000;
/** O que saiu em outro lugar e os lembretes adiados. */
const LOG_EVERY_MS = 3 * 60_000;
/** O servidor considera "em uso" por 100 segundos depois de cada sinal. */
const BEAT_EVERY_MS = 55_000;
const RETRY_MS = 60_000;
/** Na primeira vez, o navegador pode levar meio minuto para se inscrever. */
const PATIENCE_MS = 40_000;
const ASKING_MS = 60_000;
/** Folga na leitura do registro: uma gravação demorada pode aparecer depois de outra mais nova. */
const OVERLAP_MS = 2 * 60_000;

const NOTHING_YET: PushState = { here: null, hereId: null, devices: [] };
const SAVE = { onConflict: "user_id,key", ignoreDuplicates: true } as const;

let me: string | null = null;
let state: PushState = NOTHING_YET;
/** Desde quando a pessoa tem os avisos no aparelho (ms). */
let since: number | null = null;
let settingsAt = 0;
let logAt = 0;
let beatAt = 0;
/** O navegador não conseguiu se inscrever: não insiste até a pessoa pedir ou recarregar. */
let refused = false;

const listeners = new Set<() => void>();

function setState(patch: Partial<PushState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

export function getPushState(): PushState {
  return state;
}

export function usePush(): PushState {
  return useSyncExternalStore(subscribe, getPushState, getPushState);
}

/** Outra pessoa entrou (ou ninguém está logado): o que se sabia não vale mais. */
export function setPushUser(id: string | null): void {
  if (id === me) return;
  me = id;
  since = null;
  settingsAt = logAt = beatAt = 0;
  refused = false;
  setState(NOTHING_YET);
}

export function isPushActive(): boolean {
  return state.devices.length > 0;
}

/** Este aparelho é um dos ativados? */
export function isPushHere(): boolean {
  return state.here === "on";
}

/** Desde quando o servidor avisa esta pessoa. null = não avisa. */
export function pushSince(): number | null {
  return isPushActive() ? since : null;
}

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function within<T>(job: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, fail) => {
    const timer = window.setTimeout(() => fail(new Error("O navegador não respondeu.")), ms);
    job.then(ok, fail).finally(() => window.clearTimeout(timer));
  });
}

/* ------------------------------------------------------------------ */
/* Servidor                                                             */
/* ------------------------------------------------------------------ */

type ServerError = Error & { status?: number };

async function call(acao: string, body: unknown): Promise<{ id?: string }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(`/api/touch?acao=${acao}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      // O teste demora de propósito: o pedido segue mesmo se a pessoa fechar o sistema.
      keepalive: true,
    });
  } catch {
    throw new Error("Sem conexão com o servidor. Confira a internet e tente de novo.");
  }
  const answer = (await res.json().catch(() => null)) as { id?: string; error?: string } | null;
  if (!res.ok || !answer) {
    const e: ServerError = new Error(answer?.error || "Não foi possível falar com o servidor de avisos.");
    e.status = res.status;
    throw e;
  }
  return answer;
}

/** Chave pública do servidor. null = os avisos no aparelho não estão ligados lá. Falha sem conexão. */
async function serverKey(): Promise<string | null> {
  const res = await fetch("/api/touch?acao=chave");
  const data = await res.json().catch(() => null);
  return typeof data?.chave === "string" ? data.chave : null;
}

function keyBytes(key: string): Uint8Array<ArrayBuffer> {
  const text = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

function usesKey(sub: PushSubscription, key: Uint8Array): boolean {
  const own = sub.options?.applicationServerKey;
  // Navegador que não informa a chave: vale a inscrição que existe.
  if (!own) return true;
  const mine = new Uint8Array(own);
  return mine.length === key.length && mine.every((b, i) => b === key[i]);
}

function isMissingTable(e: { code?: string; message?: string } | null): boolean {
  return e?.code === "PGRST205" || e?.code === "42P01" || /could not find the table/i.test(e?.message || "");
}

/* ------------------------------------------------------------------ */
/* Este aparelho                                                        */
/* ------------------------------------------------------------------ */

function isIpad(ua: string, touchPoints: number): boolean {
  // O iPad se apresenta como Mac, mas só ele tem tela de toque.
  return /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

/** Celular ou tablet recebe com tudo fechado. No computador, o navegador precisa estar aberto. */
export function isPhone(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): boolean {
  return /Android|iPhone|iPod/.test(ua) || isIpad(ua, touchPoints);
}

/** O Brave se apresenta como Chrome. No computador, ele vem com o serviço de avisos desligado. */
export function isBrave(): boolean {
  return "brave" in navigator;
}

/** "Chrome no Windows", "Chrome no Android", "iPhone". */
export function deviceName(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints): string {
  if (/iPhone|iPod/.test(ua)) return "iPhone";
  if (isIpad(ua, touchPoints)) return "iPad";
  const first = (list: [RegExp, string][]) => list.find(([test]) => test.test(ua))?.[1];
  const browser =
    (isBrave() ? "Brave" : null) ??
    first([
      [/Edg/, "Edge"],
      [/OPR\//, "Opera"],
      [/SamsungBrowser/, "Samsung Internet"],
      [/Firefox/, "Firefox"],
      [/Chrome/, "Chrome"],
      [/Safari/, "Safari"],
    ]) ?? "Navegador";
  const system = first([
    [/Android/, "Android"],
    [/Windows/, "Windows"],
    [/CrOS/, "Chromebook"],
    [/Macintosh/, "Mac"],
    [/Linux/, "Linux"],
  ]);
  return system ? `${browser} no ${system}` : browser;
}

async function register(userId: string, sub: PushSubscription): Promise<void> {
  const { keys } = sub.toJSON();
  const prefs = getPrefs();
  const aparelho = deviceName();
  const { id } = await call("ativar", {
    endpoint: sub.endpoint,
    p256dh: keys?.p256dh,
    auth: keys?.auth,
    aparelho,
    som: prefs.sound,
    fuso: Intl.DateTimeFormat().resolvedOptions().timeZone,
    prefs,
  });
  if (!id || me !== userId) return;
  setPushMemo({ id, endpoint: sub.endpoint });
  const row = { id, endpoint: sub.endpoint, aparelho, som: prefs.sound, ultimo_erro: null, created_at: new Date().toISOString() };
  setState({ here: "on", hereId: id, devices: [...state.devices.filter((d) => d.id !== id && d.endpoint !== sub.endpoint), row] });
}

/**
 * Inscreve o navegador, um pedido por vez. O de outra aba, ou o desta página
 * antes de ser recarregada, continua andando: um segundo trocaria o endereço que
 * o primeiro deixa no servidor.
 */
async function askBrowser(reg: ServiceWorkerRegistration, key: Uint8Array<ArrayBuffer>): Promise<PushSubscription> {
  while (Date.now() - (getPushMemo().askedAt ?? 0) < ASKING_MS) {
    await new Promise((r) => window.setTimeout(r, 1000));
    const sub = await reg.pushManager.getSubscription();
    if (sub) return sub;
  }
  setPushMemo({ askedAt: Date.now() });
  try {
    return await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  } finally {
    setPushMemo({ askedAt: undefined });
  }
}

const REMOVED = "aparelho-removido:";

/** A pessoa tirou este aparelho da lista, estando em outro? */
async function removedByHand(userId: string, id: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("notification_log")
    .select("key")
    .eq("user_id", userId)
    .eq("key", REMOVED + id)
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** Deixa a inscrição deste aparelho como deve estar. `asked`: a pessoa acabou de tocar em "Ativar". */
async function settleHere(userId: string, asked: boolean): Promise<void> {
  const cannot = (here: "no" | "failed" = "no") => setState({ here, hereId: null });
  if (!pushSupported()) return cannot();
  // O service worker é registrado depois que a página carrega (no servidor local, nunca).
  const reg = await within(navigator.serviceWorker.ready, 8000).catch(() => null);
  const key = reg ? await serverKey() : null;
  if (me !== userId) return;
  if (!reg || !key) return cannot();

  const memo = getPushMemo();
  let sub = await reg.pushManager.getSubscription();
  const wanted = memo.choice === "on" && Notification.permission === "granted";
  const mine = state.devices.find((d) => d.id === memo.id);
  if (mine && (!wanted || mine.endpoint !== sub?.endpoint)) {
    // O navegador só tem um endereço por vez: o que ele deixou antes no servidor não recebe mais nada.
    await supabase.from("notification_devices").delete().eq("id", mine.id);
    setState({ devices: state.devices.filter((d) => d !== mine) });
  }
  if (!wanted) {
    // Desligado aqui, permissão retirada, ou uma inscrição que sobrou de outra pessoa.
    if (sub) await forgetThisDevice();
    const here = Notification.permission === "denied" ? "no" : memo.choice === "off" ? "off" : "invite";
    return setState({ here, hereId: null });
  }

  const row = state.devices.find((d) => d.endpoint === sub?.endpoint);
  if (!asked && !row && memo.id && (await removedByHand(userId, memo.id))) {
    setPushMemo({ choice: "off" });
    await forgetThisDevice();
    return setState({ here: "off", hereId: null });
  }

  const bytes = keyBytes(key);
  // Recusada pelo serviço, apagada pelo servidor ou feita com uma chave antiga: precisa de outra.
  const spent = sub && (row?.ultimo_erro || (!row && memo.endpoint === sub.endpoint) || !usesKey(sub, bytes));
  if (sub && row && !spent) {
    if (row.som !== getPrefs().sound) await register(userId, sub);
    return setState({ here: "on", hereId: row.id });
  }
  if (refused && !asked && (!sub || spent)) return cannot("failed");
  try {
    if (spent) {
      await forgetThisDevice();
      setState({ devices: state.devices.filter((d) => d !== row) });
      sub = null;
    }
    if (!sub) {
      const asking = askBrowser(reg, bytes);
      sub = await within(asking, PATIENCE_MS).catch((e) => {
        // Passou do prazo. Quando o navegador terminar, o aparelho entra sozinho.
        asking.then(() => refresh(userId)).catch(() => {});
        throw e;
      });
    }
  } catch (e) {
    // Janela anônima, serviço de avisos desligado no navegador (o Brave vem assim) ou bloqueado na rede.
    console.warn("Avisos com o sistema fechado: o navegador não se inscreveu.", e);
    refused = true;
    return cannot("failed");
  }
  try {
    await register(userId, sub);
  } catch (e) {
    const { status } = e as ServerError;
    if (status !== 400 && status !== 503) throw e;
    refused = true;
    cannot();
  }
}

let settling: Promise<unknown> = Promise.resolve();

/** Uma conferência por vez: duas inscrições ao mesmo tempo se atropelam. */
function settle(userId: string, asked = false): Promise<void> {
  const next = settling.then(() => (me === userId ? settleHere(userId, asked) : undefined));
  settling = next.catch(() => {});
  return next;
}

/** Tira este aparelho dos avisos: ao sair da conta ou quando a pessoa desliga. */
export async function forgetThisDevice(): Promise<void> {
  if (!pushSupported()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!reg || !sub) return;
    // Num computador compartilhado, os avisos de quem saiu não ficam na tela.
    for (const n of await reg.getNotifications()) n.close();
    await Promise.allSettled([
      fetch("/api/touch?acao=desativar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
        keepalive: true,
      }),
      sub.unsubscribe(),
    ]);
  } catch {
    /* se sobrar no servidor, o próximo envio é recusado e ele apaga */
  }
}

/* ------------------------------------------------------------------ */
/* Em dia com o servidor                                                */
/* ------------------------------------------------------------------ */

async function savePrefs(userId: string): Promise<void> {
  if (me !== userId) return;
  const prefs = getPrefs();
  const { error } = await supabase.from("notification_prefs").update({ prefs }).eq("user_id", userId);
  if (error) throw error;
  // Mudou de novo enquanto salvava: continua pendente.
  if (me === userId && JSON.stringify(getPrefs()) === JSON.stringify(prefs)) setPushMemo({ unsaved: false });
}

/** Lê aparelhos e escolhas. false = o banco ainda não tem os avisos no aparelho. */
async function load(userId: string): Promise<boolean> {
  const [prefs, devices] = await Promise.all([
    supabase.from("notification_prefs").select("prefs, fuso, created_at").eq("user_id", userId).maybeSingle(),
    supabase
      .from("notification_devices")
      .select("id, endpoint, aparelho, som, ultimo_erro, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ]);
  if (me !== userId) return false;
  if (isMissingTable(prefs.error)) {
    setState({ here: "no", hereId: null, devices: [] });
    return false;
  }
  if (prefs.error || devices.error) throw prefs.error || devices.error;

  const row = prefs.data as { prefs: unknown; fuso: string; created_at: string } | null;
  const list = (devices.data as PushDevice[] | null) ?? [];
  since = row ? new Date(row.created_at).getTime() : null;
  setState({ devices: list });
  // Sem aparelho ativado, as escolhas continuam sendo só deste navegador.
  if (!row || list.length === 0) return true;
  if (getPushMemo().unsaved) await savePrefs(userId);
  else adoptPrefs(row.prefs);
  const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Só quem está com a tela na frente sabe em que lugar a pessoa está.
  if (fuso && fuso !== row.fuso && document.hasFocus()) {
    await supabase.from("notification_prefs").update({ fuso }).eq("user_id", userId);
  }
  return true;
}

/** Lê tudo de novo e acerta a inscrição deste aparelho. */
async function refresh(userId: string, asked = false): Promise<void> {
  if (await load(userId)) await settle(userId, asked);
}

/** Lê o registro e os adiados. `skip`: avisos que esta tela está mostrando agora. */
async function pull(userId: string, skip: ReadonlySet<string> = new Set()): Promise<void> {
  const from = getPushMemo().readAt ?? Date.now() - 12 * 3_600_000;
  const [log, snoozes] = await Promise.all([
    supabase
      .from("notification_log")
      .select("key, kind, title, body, href, action, na_tela, created_at")
      .eq("user_id", userId)
      .gt("created_at", new Date(from - OVERLAP_MS).toISOString())
      .order("created_at", { ascending: true })
      .limit(200),
    supabase.from("notification_snoozes").select("task_id, avisar_em").eq("user_id", userId),
  ]);
  if (log.error || snoozes.error) throw log.error || snoozes.error;
  if (me !== userId) return;

  const rows = (log.data as RemoteNotice[] | null) ?? [];
  importNotifications(rows.filter((r) => !skip.has(r.key)), getPushMemo().sentAt);
  if (rows.length > 0) setPushMemo({ readAt: new Date(rows[rows.length - 1].created_at).getTime() });

  const later = ((snoozes.data as { task_id: string; avisar_em: string }[] | null) ?? []).map((s) => ({
    taskId: s.task_id,
    at: new Date(s.avisar_em).getTime(),
  }));
  // Adiado sem conexão, ou antes de ativar os avisos: o servidor ainda não sabe.
  for (const s of mergeSnoozes(later)) if (s.at > Date.now()) saveSnooze(s);
}

/** A cada ciclo do motor. Nunca falha: sem resposta, vale o que já se sabia. */
export async function syncPush(userId: string): Promise<void> {
  setPushUser(userId);
  try {
    if (Date.now() - settingsAt > SETTINGS_EVERY_MS) {
      settingsAt = Date.now() - SETTINGS_EVERY_MS + RETRY_MS;
      const ready = await load(userId);
      settingsAt = Date.now();
      // Sem esperar: o serviço de avisos do navegador pode demorar.
      if (ready) {
        settle(userId).catch(() => {
          settingsAt = Date.now() - SETTINGS_EVERY_MS + RETRY_MS;
        });
      }
    }
    if (isPushActive() && Date.now() - logAt > LOG_EVERY_MS) {
      logAt = Date.now() - LOG_EVERY_MS + RETRY_MS;
      await pull(userId);
      logAt = Date.now();
    }
  } catch {
    /* sem conexão: tenta de novo em um minuto */
  }
}

/** Chegou um aviso, ou a pessoa voltou: lê o registro no próximo ciclo. */
export function wakePush(settings = false): void {
  logAt = 0;
  if (settings && Date.now() - settingsAt > 5 * 60_000) settingsAt = 0;
}

/** Conta ao servidor o que esta tela avisou (ou resolveu sem avisar), para ele não repetir. */
export async function reportDelivered(userId: string): Promise<void> {
  if (!isPushActive()) return;
  const now = Date.now() - 1;
  const { sentAt = 0 } = getPushMemo();
  const keys = deliveredAfter(sentAt);
  if (keys.length === 0 && now - sentAt < 5 * 60_000) return;
  for (let i = 0; i < keys.length; i += 200) {
    const rows = keys.slice(i, i + 200).map((k) => logKey(userId, k));
    const { error } = await supabase.from("notification_log").upsert(rows, SAVE);
    if (error) return; // fica para o próximo ciclo
  }
  if (me === userId) setPushMemo({ sentAt: now });
}

/** Saiu nesta aba, mas os aparelhos ativados ainda precisam tocar: não conta ao servidor. */
export function keepFromServer(keys: string[]): void {
  if (keys.length > 0) markDelivered(keys, getPushMemo().sentAt);
}

/**
 * Pede a vez de mostrar estes avisos. Devolve os que são desta tela; os outros
 * já saíram em outro lugar e entram no sino. Sem conexão, mostra assim mesmo.
 */
export async function claimNotices(userId: string, drafts: Draft[], onScreen: boolean): Promise<Draft[]> {
  if (drafts.length === 0) return [];
  const { data, error } = await supabase
    .from("notification_log")
    .upsert(drafts.flatMap((d) => logRows(userId, d, onScreen)), SAVE)
    .select("key");
  if (error) return drafts;
  const saved = new Set(((data as { key: string }[] | null) ?? []).map((r) => r.key));
  const mine = drafts.filter((d) => d.keys.some((k) => saved.has(k)));
  if (mine.length < drafts.length) {
    await pull(userId, saved).catch(() => {});
    // Avisado há dias, em outro aparelho: não vem na leitura, mas também não se repete.
    const lost = drafts.filter((d) => !mine.includes(d)).flatMap((d) => d.keys);
    keepFromServer(lost.filter((k) => !wasDelivered(k)));
  }
  return mine;
}

/** Diz ao servidor que a pessoa está com o sistema na frente (os outros aparelhos não tocam) ou que parou. */
export function beat(on: boolean): void {
  if (!isPushActive()) return;
  const now = Date.now();
  if (on ? now - beatAt < BEAT_EVERY_MS : beatAt === 0) return;
  beatAt = on ? now : 0;
  void supabase.rpc("notification_in_use", { p_on: on }).then(
    () => {},
    () => {}
  );
}

/* ------------------------------------------------------------------ */
/* Adiados                                                              */
/* ------------------------------------------------------------------ */

export function saveSnooze(s: Pick<Snooze, "taskId" | "at">): void {
  if (!me || !isPushActive()) return;
  void supabase
    .from("notification_snoozes")
    .upsert({ user_id: me, task_id: s.taskId, avisar_em: new Date(s.at).toISOString() }, { onConflict: "user_id,task_id" })
    .then(({ error }) => {
      if (!error) snoozeSaved(s);
    });
}

/** Tira do servidor. Sem `until`, tira de qualquer jeito (a atividade foi concluída). */
export function clearSnooze(taskId: string, until?: number): void {
  if (!me || !isPushActive()) return;
  let q = supabase.from("notification_snoozes").delete().eq("user_id", me).eq("task_id", taskId);
  if (until !== undefined) q = q.lte("avisar_em", new Date(until).toISOString());
  void q.then(() => {});
}

/* ------------------------------------------------------------------ */
/* Para as telas                                                        */
/* ------------------------------------------------------------------ */

/** Liga os avisos neste aparelho. false = aqui não dá, e o sistema avisa só aberto. */
export async function enablePush(): Promise<boolean> {
  const id = me ?? (await getMyProfile())?.id;
  if (!id) return false;
  setPushUser(id);
  refused = false;
  setPushMemo({ choice: "on" });
  await refresh(id, true);
  if (!isPushHere()) return false;
  settingsAt = Date.now();
  logAt = 0;
  beat(true);
  return true;
}

/** Desliga neste aparelho. Os avisos voltam a sair aqui só com o sistema aberto. */
export async function disablePush(): Promise<void> {
  setPushMemo({ choice: "off" });
  const id = state.hereId;
  setState({ here: "off", hereId: null, devices: state.devices.filter((d) => d.id !== id) });
  await forgetThisDevice();
}

/** Tira outro aparelho da lista. Se ele abrir o sistema depois, não volta sozinho. */
export async function removeDevice(id: string): Promise<void> {
  if (!me) return;
  const mark = await supabase.from("notification_log").upsert(logKey(me, REMOVED + id), SAVE);
  const { error } = mark.error ? mark : await supabase.from("notification_devices").delete().eq("id", id);
  if (error) throw new Error("Não foi possível remover o aparelho. Tente de novo.");
  setState({ devices: state.devices.filter((d) => d.id !== id) });
}

/**
 * A senha mudou, e os outros aparelhos perderam o acesso: param também de
 * receber. Quem entrar de novo neles volta para a lista. Retorna quantos saíram.
 */
export async function forgetOtherDevices(): Promise<number> {
  const userId = me ?? (await getMyProfile())?.id;
  if (!userId) throw new Error("Perfil não encontrado.");
  const { id } = getPushMemo();
  let others = supabase.from("notification_devices").delete().eq("user_id", userId);
  if (id) others = others.neq("id", id);
  const { data, error } = await others.select("id");
  if (error && !isMissingTable(error)) throw error;
  setState({ devices: state.devices.filter((d) => d.id === id) });
  return data?.length ?? 0;
}

/** Aviso de teste pelo mesmo caminho dos avisos de verdade. Chega em cinco segundos. */
export async function testPush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  try {
    await call("teste", { endpoint: sub?.endpoint ?? "" });
  } catch (e) {
    // Aparelho recusado ou fora da lista: confere já, e ele se inscreve de novo.
    settingsAt = 0;
    throw e;
  }
}

/** Leva ao servidor as escolhas feitas aqui. Retorna a função de parar. */
export function watchPrefs(): () => void {
  let saving: Promise<unknown> = Promise.resolve();
  return onPrefsEdited(() => {
    const id = me;
    if (!id || !isPushActive()) return;
    setPushMemo({ unsaved: true });
    // Uma de cada vez e com o estado atual: a última escolha é a que fica.
    saving = saving
      .then(() => savePrefs(id))
      .then(() => settle(id))
      .catch(() => {}); // vai na próxima conferência
  });
}
