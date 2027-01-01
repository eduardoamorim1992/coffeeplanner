/**
 * A vila do café de quem está logado. Quem conta as atividades é o banco
 * (migração 20261231200000_vila.sql); aqui fica a última resposta dele, guardada
 * também no navegador, para a vila aparecer na hora ao abrir o Início.
 */
import { useSyncExternalStore } from "react";
import { diaEmSaoPaulo } from "../../../api/_lib/pricing";
import { rpcErrorMessage } from "@/lib/organization";
import { supabase } from "@/lib/supabase";
import { getMyProfile } from "@/lib/tasks";
import { stageAt } from "./steps";

export type Village = {
  userId: string;
  /** Atividades que já contaram. */
  points: number;
  /** O último dia em que alguma contou (AAAA-MM-DD, em Brasília) e quantas foram nele. */
  day: string | null;
  dayCount: number;
  /** A pessoa quer ver a vila no Início. */
  on: boolean;
};
/** `seen`: a última etapa que a pessoa viu neste aparelho. No começo, a que já estava aberta. */
type Saved = Village & { seen: number };

const KEY = "vila:v1";

function read(): Saved | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "null") as Saved | null;
    return v && typeof v.userId === "string" && Number.isInteger(v.points) ? v : undefined;
  } catch {
    return undefined;
  }
}

/** undefined: ainda não se sabe; null: não há vila para mostrar (o banco não tem ou não respondeu). */
let current: Saved | null | undefined = read();
const listeners = new Set<() => void>();

function save(next: Saved | null | undefined): void {
  current = next;
  try {
    if (next) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
  } catch {
    /* sem storage */
  }
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
export function useVillage(): Village | null | undefined {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

/** A vila aparece no Início? Some quando a pessoa a esconde ou quando não há como carregá-la. */
export const hasVillage = (v: Village | null | undefined): boolean => v === undefined || v?.on === true;

export const countedToday = (v: Village, now = new Date()): number => (v.day === diaEmSaoPaulo(now) ? v.dayCount : 0);

/** A etapa que a pessoa viu por último: a vila cresce na tela a partir dela. */
export const seenStage = (): number | null => current?.seen ?? null;
export function markSeen(stage: number): void {
  if (current && current.seen !== stage) save({ ...current, seen: stage });
}

/** A pessoa pediu menos movimento no aparelho: nada se mexe sozinho. */
export const wantsStill = (): boolean => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const STILL_KEY = "vila:parada";
function readMoving(): boolean {
  try {
    return localStorage.getItem(STILL_KEY) !== "1";
  } catch {
    return true;
  }
}
let moving = readMoving();
/** A vila se mexe? Quem prefere parada escolhe isso uma vez por aparelho. */
export const useVillageMoving = (): boolean => useSyncExternalStore(subscribe, () => moving, () => moving);
export function moveVillage(on: boolean): void {
  moving = on;
  try {
    if (on) localStorage.removeItem(STILL_KEY);
    else localStorage.setItem(STILL_KEY, "1");
  } catch {
    /* sem storage */
  }
  listeners.forEach((l) => l());
}

const growth = new Set<(from: number, to: number) => void>();
/** Chama `cb` quando algo abre com o sistema aberto. */
export function onVillageGrowth(cb: (from: number, to: number) => void): () => void {
  growth.add(cb);
  return () => void growth.delete(cb);
}

// Só a resposta da busca mais recente vale.
let request = 0;
/** A etapa já conferida no banco desde que a pessoa entrou. */
let checked: number | null = null;

export async function loadVillage(): Promise<void> {
  const mine = ++request;
  const me = await getMyProfile().catch(() => null);
  if (mine !== request) return;
  const { data, error } = me
    ? await supabase.from("vila").select("pontos, dia, no_dia, ligada").eq("user_id", me.id).maybeSingle()
    : { data: null, error: { code: "" } };
  if (mine !== request) return;
  if (!me || error) {
    // Sem conexão, continua o que já estava na tela; sem a tabela, não há vila.
    const missing = error?.code === "PGRST205" || error?.code === "42P01";
    if (missing || !current) save(null);
    return;
  }
  const same = current?.userId === me.id ? current : null;
  if (!same) checked = null;
  const points = Number(data?.pontos ?? 0);
  const stage = stageAt(points);
  save({
    userId: me.id,
    points,
    day: data?.dia ?? null,
    dayCount: Number(data?.no_dia ?? 0),
    on: data?.ligada !== false,
    seen: same?.seen ?? stage,
  });
  const from = checked;
  checked = stage;
  if (from !== null && stage > from && data?.ligada !== false) growth.forEach((cb) => cb(from, stage));
}

/** A pessoa saiu da conta. */
export function forgetVillage(): void {
  request++;
  checked = null;
  save(undefined);
}

/** Mostra ou esconde a vila, em todos os aparelhos da pessoa. */
export async function showVillage(on: boolean): Promise<void> {
  if (!current) return;
  request++;
  save({ ...current, on });
  const { error } = await supabase.rpc("vila_mostrar", { p_ligada: on });
  if (!error) return;
  if (current) save({ ...current, on: !on });
  throw new Error(rpcErrorMessage(error, "Não foi possível mudar a vila. Tente de novo."));
}
