/**
 * O que se mexe na vila. Cada peça percorre uma lista de quadros, e quem anima é
 * o próprio navegador: só mudam lugar, giro, tamanho e opacidade, sem redesenhar.
 */
import { P, type Box, type Piece, type Pt } from "./engine";

export type Frame = {
  /** Em que parte da volta, de 0 a 1. */
  at: number;
  /** Quanto saiu do lugar em que foi desenhada, na tela. */
  x?: number;
  y?: number;
  /** Tamanho na largura e na altura. */
  sx?: number;
  sy?: number;
  /** Giro em graus, no plano da parede. */
  turn?: number;
  /** Opacidade. */
  o?: number;
};
/** Um trecho do caminho: até que parte da volta ele vai e o espaço que ocupa. */
export type Leg = { until: number; b: Box };
export type Move = {
  frames: Frame[];
  /** Uma volta, em milissegundos. */
  ms: number;
  /** Em que parte da volta a peça passa pelo lugar em que foi desenhada: é dali que ela sai. */
  from?: number;
  /** Vai e volta, em vez de recomeçar. */
  swing?: boolean;
  /** Sai e chega devagar. */
  soft?: boolean;
  /** O ponto que não sai do lugar no giro e no tamanho, na tela. */
  pivot?: Pt;
  /** A parede em que a peça gira. */
  plane?: "L" | "R";
  /** Por onde ela passa, para saber quem fica na frente. Sem isso, só o lugar dela. */
  path?: Leg[];
  /** Carro, trem ou barco: divide o caminho com outros. */
  lane?: boolean;
  /** Ponteiro de relógio: a volta começa na hora certa. */
  clock?: boolean;
  /** Um movimento próprio enquanto percorre o caminho: dá passinhos ou gira como hélice. */
  beat?: "hop" | "whirl";
};

const along = (axis: "x" | "y", d: number) => {
  const [x, y] = axis === "x" ? P(d, 0) : P(0, d);
  return { x, y };
};
const side = (axis: "x" | "y") => (axis === "x" ? 0 : 1);
/** O espaço da peça esticado de um ponto a outro da rua. */
function stretch(b: Box, axis: "x" | "y", low: number, high: number): Box {
  const out: Box = [...b];
  out[side(axis)] = low;
  out[side(axis) + 3] = high;
  return out;
}

/* ------------------------------------------------------------------ */
/* Movimentos                                                          */
/* ------------------------------------------------------------------ */

/** Uma volta descrita por uma função: em 0, a peça está no lugar dela. */
export function loop(ms: number, at: (t: number) => Omit<Frame, "at">, { n = 24, ...rest }: { n?: number } & Partial<Move> = {}): Move {
  return { ms, frames: Array.from({ length: n + 1 }, (_, i) => ({ at: i / n, ...at(i / n) })), ...rest };
}

type Drive = {
  /** O tempo de atravessar e o de voltar a aparecer. */
  seconds: number;
  every: number;
  /** Onde a rua começa e acaba. */
  road?: Pt;
  /** O meio do cruzamento: antes dele, um lado da outra rua; depois, o outro. */
  cross?: number;
};
/** Quem passa pela rua: surge numa ponta, some na outra e demora a voltar. */
export function drive(car: Piece, axis: "x" | "y", dir: 1 | -1, { seconds, every, road = [0, 16], cross }: Drive): Piece {
  const at = car.b[side(axis)];
  const len = car.b[side(axis) + 3] - at;
  const [low, high] = [road[0] + 0.1, road[1] - 0.1 - len];
  const [start, end] = dir > 0 ? [low, high] : [high, low];
  const when = (c: number) => ((seconds / every) * (c - start)) / (end - start);
  const frame = (c: number, o: number): Frame => ({ at: when(c), ...along(axis, c - at), o });
  const fade = 0.8 * dir;
  const halves = cross === undefined ? [road] : dir > 0 ? [[road[0], cross], [cross, road[1]]] : [[cross, road[1]], [road[0], cross]];
  return {
    ...car,
    move: {
      ms: every * 1000,
      lane: true,
      frames: [frame(start, 0), frame(start + fade, 1), frame(end - fade, 1), frame(end, 0), { ...frame(end, 0), at: 1 }],
      from: when(at),
      path: halves.map(([a, b], i) => ({ until: i < halves.length - 1 ? when(cross - len / 2) : 1, b: stretch(car.b, axis, a, b) })),
    },
  };
}

/** Quem passeia: vai, espera um pouco e volta. */
export function walk(who: Piece, axis: "x" | "y", low: number, high: number, seconds: number, rest: Partial<Move> = {}): Piece {
  const at = (who.b[side(axis)] + who.b[side(axis) + 3]) / 2;
  const [a, b] = [along(axis, low - at), along(axis, high - at)];
  // Gente é fina: assim passa entre o poste e a parede sem dúvida de quem está na frente.
  const thin: Box = [...who.b];
  const other = side(axis === "x" ? "y" : "x");
  const middle = (who.b[other] + who.b[other + 3]) / 2;
  [thin[other], thin[other + 3]] = [middle - 0.06, middle + 0.06];
  return {
    ...who,
    move: {
      ms: seconds * 1000,
      frames: [{ at: 0, ...a }, { at: 0.06, ...a }, { at: 0.94, ...b }, { at: 1, ...b }],
      from: 0.06 + (0.88 * (at - low)) / (high - low),
      swing: true,
      beat: "hop",
      path: [{ until: 1, b: stretch(thin, axis, low - 0.1, high + 0.1) }],
      ...rest,
    },
  };
}

/** Bicho que vai até um ponto, vira, volta e vira de novo. `far`: quanto anda; negativo, anda para trás no eixo. */
export function trot(pet: Piece, axis: "x" | "y", far: number, seconds: number, pivot: Pt, rest: Partial<Move> = {}): Piece {
  const to = along(axis, far);
  const [low, high] = [pet.b[side(axis)], pet.b[side(axis) + 3]];
  return {
    ...pet,
    move: {
      ms: seconds * 1000, pivot,
      frames: [{ at: 0, sx: 1 }, { at: 0.44, ...to, sx: 1 }, { at: 0.5, ...to, sx: -1 }, { at: 0.94, sx: -1 }, { at: 1, sx: 1 }],
      path: [{ until: 1, b: stretch(pet.b, axis, low + Math.min(0, far), high + Math.max(0, far)) }],
      ...rest,
    },
  };
}

/** Gira sem parar numa parede. `ms` negativo gira para o outro lado. `home`: o ângulo em que foi desenhada. */
export const spin = (ms: number, pivot: Pt, plane: "L" | "R" = "L", home = 0, rest: Partial<Move> = {}): Move => ({
  ms: Math.abs(ms),
  frames: [{ at: 0, turn: -home }, { at: 1, turn: (ms < 0 ? -360 : 360) - home }],
  pivot,
  plane,
  ...rest,
});

/** Fumaça: sobe, cresce e some. */
export const rise = (ms: number, from: number, pivot: Pt, [dx, dy]: Pt, o: number): Move => ({
  ms,
  from,
  pivot,
  frames: [
    { at: 0, x: 0, y: 0, sx: 0.4, sy: 0.4, o: 0 },
    { at: 0.18, x: dx * 0.1, y: dy * 0.18, sx: 0.65, sy: 0.65, o },
    { at: 1, x: dx, y: dy, sx: 1.7, sy: 1.7, o: 0 },
  ],
});

/** Acende e apaga de uma vez. `on`: que parte da volta fica acesa. */
export const blink = (ms: number, from: number, on = 0.5, low = 0): Move => ({
  ms,
  from,
  frames: [{ at: 0, o: 1 }, { at: on, o: 1 }, { at: on, o: low }, { at: 1, o: low }],
});

/** Brilha mais e menos, devagar. */
export const glimmer = (ms: number, from: number, low: number): Move => ({ ms, from, swing: true, soft: true, frames: [{ at: 0, o: 1 }, { at: 1, o: low }] });

/* ------------------------------------------------------------------ */
/* Para o navegador                                                    */
/* ------------------------------------------------------------------ */

const REST: Required<Frame> = { at: 0, x: 0, y: 0, sx: 1, sy: 1, turn: 0, o: 1 };
/** O meio do caminho entre dois quadros. */
function between(a: Frame, b: Frame, at: number): Required<Frame> {
  const t = (at - a.at) / (b.at - a.at);
  const mid = (k: keyof Frame) => (a[k] ?? REST[k]) + ((b[k] ?? REST[k]) - (a[k] ?? REST[k])) * t;
  return { at, x: mid("x"), y: mid("y"), sx: mid("sx"), sy: mid("sy"), turn: mid("turn"), o: mid("o") };
}

/** A volta em pedaços de linha reta, cortada também em `cuts`. */
function pieces(frames: Frame[], cuts: number[]): [Required<Frame>, Required<Frame>][] {
  const out: [Required<Frame>, Required<Frame>][] = [];
  for (let i = 1; i < frames.length; i++) {
    const [a, b] = [frames[i - 1], frames[i]];
    if (b.at <= a.at) continue;
    const times = [a.at, ...cuts.filter((t) => t > a.at && t < b.at), b.at];
    for (let j = 1; j < times.length; j++) out.push([between(a, b, times[j - 1]), between(a, b, times[j])]);
  }
  return out;
}
const inside = (windows: Pt[], [a, b]: [Frame, Frame]) => windows.some(([from, to]) => a.at >= from - 1e-6 && b.at <= to + 1e-6);

/** Onde a peça aparece na tela durante esses trechos da volta. `area`: [x0, y0, x1, y1] no lugar em que foi desenhada. */
export function reach({ frames, pivot = [0, 0] }: Move, area: number[], windows: Pt[]): number[] {
  const out = [Infinity, Infinity, -Infinity, -Infinity];
  for (const part of pieces(frames, windows.flat())) {
    if (!inside(windows, part) || (part[0].o === 0 && part[1].o === 0)) continue;
    for (const q of part) {
      for (const [x, y] of [[area[0], area[1]], [area[2], area[3]]]) {
        const px = pivot[0] + (x - pivot[0]) * q.sx + q.x;
        const py = pivot[1] + (y - pivot[1]) * q.sy + q.y;
        out[0] = Math.min(out[0], px);
        out[1] = Math.min(out[1], py);
        out[2] = Math.max(out[2], px);
        out[3] = Math.max(out[3], py);
      }
    }
  }
  return out;
}

const n = (v: number) => +v.toFixed(3);
/** O plano da parede na tela, e o caminho de volta. */
const PLANE = { L: ["matrix(1,.5,0,1.2247,0,0)", "matrix(1,-.40826,0,.81652,0,0)"], R: ["matrix(1,-.5,0,1.2247,0,0)", "matrix(1,.40826,0,.81652,0,0)"] };

/**
 * Os quadros na língua do navegador. As distâncias viram partes do tamanho da peça,
 * para valer em qualquer tela. `windows`: os trechos da volta em que esta cópia aparece.
 */
export function toKeyframes({ frames, plane }: Move, [w, h]: Pt, windows: Pt[] = [[0, 1]]): Keyframe[] {
  const used = (k: keyof Frame) => frames.some((q) => q[k] !== undefined);
  const always = windows.length === 1 && windows[0][0] <= 0 && windows[0][1] >= 1;
  const [moves, turns, sizes, fades] = [used("x") || used("y"), used("turn"), used("sx") || used("sy"), used("o") || !always];
  const list = pieces(frames, windows.flat()).flatMap((part) => (inside(windows, part) ? part : part.map((q) => ({ ...q, o: 0 }))));
  const keyframes = list.map((q): Keyframe => {
    const t: string[] = [];
    if (moves) t.push(`translate(${n((q.x / w) * 100)}%, ${n((q.y / h) * 100)}%)`);
    if (turns) t.push(plane ? PLANE[plane][0] : "", `rotate(${n(q.turn)}deg)`, plane ? PLANE[plane][1] : "");
    if (sizes) t.push(`scale(${n(q.sx)}, ${n(q.sy)})`);
    return { offset: +q.at.toFixed(5), ...(t.length ? { transform: t.filter(Boolean).join(" ") } : {}), ...(fades ? { opacity: n(q.o) } : {}) };
  });
  // O fim de um pedaço costuma ser igual ao começo do seguinte.
  return keyframes.filter((k, i) => i === 0 || JSON.stringify(k) !== JSON.stringify(keyframes[i - 1]));
}
