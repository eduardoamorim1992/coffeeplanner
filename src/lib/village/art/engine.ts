/**
 * Motor dos desenhos da vila, em vista isométrica: posição na tela, cores com
 * luz e sombra, formas e a ordem em que cada peça é pintada.
 *
 * No chão, x desce para a direita da tela e y desce para a esquerda; z sobe.
 * O sol vem da esquerda: esse lado fica claro e o da direita, na sombra.
 */

import type { Move } from "./life";

export type Pt = [number, number];
/** Espaço ocupado: [x0, y0, z0, x1, y1, z1]. */
export type Box = [number, number, number, number, number, number];
export type Piece = {
  /** Decide quem fica na frente de quem. */
  b: Box;
  s: string;
  /** Sombra no chão. */
  sh?: string;
  /** O que fica no chão, embaixo de tudo. */
  g?: string;
  /** Luz no chão à noite: [x, y, raio x, raio y], na tela. */
  pool?: [number, number, number, number];
  /** Brilho em volta da lâmpada à noite: [x, y, raio], na tela. */
  glow?: [number, number, number];
  /** Onde aparece na tela: [x0, y0, x1, y1]. Sem isso, sai do espaço ocupado. */
  view?: [number, number, number, number];
  /** Como ela se mexe. */
  move?: Move;
  /** Só no desenho parado ou só com a vila em movimento. */
  only?: "still" | "life";
};

/** Um passo no chão tem 48 × 24 na tela. */
export const U = 24;
const ZU = U * 1.2247;
/** Um ponto do mundo, na tela. */
export const P = (x: number, y: number, z = 0): Pt => [(x - y) * U, ((x + y) * U) / 2 - z * ZU];
export const f = (n: number) => String(Math.round(n * 10) / 10);
export const pts = (a: Pt[]) => a.map((p) => `${f(p[0])},${f(p[1])}`).join(" ");

/* ------------------------------------------------------------------ */
/* Cores (misturadas em OKLab, para a sombra não ficar cinza)          */
/* ------------------------------------------------------------------ */

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

function lab(hex: string): number[] {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function unlab([L, a, b]: number[]): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return "#" + rgb.map((v) => Math.round(Math.min(1, toGamma(Math.max(0, v))) * 255).toString(16).padStart(2, "0")).join("");
}

export function mix(a: string, b: string, t: number): string {
  const from = lab(a);
  const to = lab(b);
  return unlab(from.map((v, i) => v + (to[i] - v) * t));
}

let night = false;
export const setNight = (v: boolean) => {
  night = v;
};
export const isNight = () => night;

const nightColors = new Map<string, string>();
/** A cor na hora do dia: de noite tudo escurece para o azul, menos o que tem luz própria. */
export function T(hex: string): string {
  if (!night) return hex;
  let c = nightColors.get(hex);
  if (!c) {
    const [L, a, b] = lab(mix(hex, "#2b3f9a", 0.4));
    c = unlab([L * 0.74 + 0.02, a * 0.95, b * 0.95]);
    nightColors.set(hex, c);
  }
  return c;
}

const shades = new Map<string, string>();
/** A cor com luz: k > 0 clareia, k < 0 escurece. */
export function S(hex: string, k = 0): string {
  if (!k) return T(hex);
  const key = hex + k;
  let c = shades.get(key);
  if (!c) {
    c = k > 0 ? mix(hex, "#fff6df", k) : mix(hex, "#43225c", -k);
    shades.set(key, c);
  }
  return T(c);
}

/** Quanta luz recebe cada lado: o da esquerda, o da direita e o de cima. */
export const KL = 0;
export const KR = -0.25;
export const KT = 0.26;
/** A luz de um lado virado para uma direção qualquer, como telhados e curvas. */
export const K = (nx: number, ny: number, nz: number) =>
  KT * nz + 0.02 * ny + (nx > 0 ? KR * nx : 0.1 * -nx * (1 - nz));

/* ------------------------------------------------------------------ */
/* Formas                                                              */
/* ------------------------------------------------------------------ */

export const poly = (p: Pt[], fill: string, extra = "") => `<polygon points="${pts(p)}" fill="${fill}"${extra}/>`;
/** Um fio da própria cor fecha a emenda entre vizinhas. */
export const seam = (c: string, w = 0.5) => ` stroke="${c}" stroke-width="${w}" stroke-linejoin="round"`;
export const line = (p: Pt[], c: string, w = 1) =>
  `<polyline points="${pts(p)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const circle = (x: number, y: number, r: number, c: string, extra = "") =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${c}"${extra}/>`;
export const ellipse = (x: number, y: number, rx: number, ry: number, c: string, extra = "") =>
  `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${c}"${extra}/>`;

export const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** Retângulo de cantos redondos, com n pontos em cada canto. */
export function rr(x0: number, y0: number, x1: number, y1: number, r: number, n = 6): Pt[] {
  const corners = [[x1 - r, y0 + r, -90], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 90], [x0 + r, y0 + r, 180]];
  return corners.flatMap(([cx, cy, a]) =>
    Array.from({ length: n + 1 }, (_, i): Pt => {
      const t = ((a + (90 * i) / n) * Math.PI) / 180;
      return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
    })
  );
}
export const circ = (cx: number, cy: number, r: number, n = 24, start = 0): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => {
    const t = start + (i / n) * 2 * Math.PI;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  });
/** Desenho deitado, na altura z. */
export const flat = (base: Pt[], z: number, c: string, extra?: string) => poly(base.map(([x, y]) => P(x, y, z)), c, extra);

/** Uma base no chão levantada de z0 a z1. */
export function prism(base: Pt[], z0: number, z1: number, c: string, { top = true, topColor }: { top?: boolean; topColor?: string } = {}): string {
  const n = base.length;
  let s = "";
  if (n === 4) {
    // Um fundo por baixo dos dois lados, para a quina não abrir.
    const [, b, front, d] = base;
    s += poly([P(...b, z0), P(...front, z0), P(...d, z0), P(...d, z1), P(...front, z1), P(...b, z1)], S(c, KR / 2));
  }
  for (let i = 0; i < n; i++) {
    const a = base[i];
    const b = base[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (b[1] - a[1]) / len;
    const ny = -(b[0] - a[0]) / len;
    if (nx + ny <= 0.001) continue;
    const col = S(c, K(nx, ny, 0));
    s += poly([P(...a, z0), P(...b, z0), P(...b, z1), P(...a, z1)], col, n === 4 ? "" : seam(col));
  }
  return top ? s + flat(base, z1, S(topColor ?? c, KT)) : s;
}
export const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string, o?: { top?: boolean; topColor?: string }) =>
  prism(rect(x0, y0, x1, y1), z0, z1, c, o);

/** Cilindro que afina ou engorda entre duas alturas. */
export function frustum(cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, c: string, n = 24): string {
  const [low, high] = [circ(cx, cy, r0, n), circ(cx, cy, r1, n)];
  let s = "";
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const t = ((i + 0.5) / n) * 2 * Math.PI;
    if (Math.cos(t) + Math.sin(t) <= 0.001) continue;
    const col = S(c, K(Math.cos(t), Math.sin(t), 0));
    s += poly([P(...low[i], z0), P(...low[j], z0), P(...high[j], z1), P(...high[i], z1)], col, seam(col));
  }
  return s;
}

/** Pirâmide ou cone com a ponta em (cx, cy, z1), em duas cores alternadas. */
export function cone(base: Pt[], z0: number, [cx, cy, z1]: [number, number, number], c: string, c2 = c): string {
  const parts: [number, string][] = [];
  base.forEach((a, i) => {
    const b = base[(i + 1) % base.length];
    const mx = (a[0] + b[0]) / 2 - cx;
    const my = (a[1] + b[1]) / 2 - cy;
    const r = Math.hypot(mx, my);
    const h = z1 - z0;
    const q = Math.hypot(r, h);
    const nx = (mx / r) * (h / q);
    const ny = (my / r) * (h / q);
    const nz = r / q;
    if (0.612 * (nx + ny) + 0.5 * nz <= 0) return;
    const col = S(i % 2 ? c2 : c, K(nx, ny, nz));
    parts.push([mx + my, poly([P(...a, z0), P(...b, z0), P(cx, cy, z1)], col, seam(col, 0.4))]);
  });
  return parts.sort((p, q) => p[0] - q[0]).map((p) => p[1]).join("");
}

/**
 * Uma parede como folha de desenho: u anda da esquerda para a direita da tela,
 * v sobe e o sai da parede. "L" é o lado virado para a esquerda; "R", para a direita.
 */
export function wall(side: "L" | "R", x0: number, y0: number, x1: number, y1: number, z = 0) {
  const L = side === "L";
  const k = L ? KL : KR;
  const m = (u: number, v: number, o = 0) => (L ? P(x0 + u, y1 + o, z + v) : P(x1 + o, y1 - u, z + v));
  return {
    side,
    k,
    /** Largura. */
    w: L ? x1 - x0 : y1 - y0,
    /** Um ponto da parede, na tela. */
    m,
    /** O espaço logo à frente de um pedaço da parede. */
    at: (u0: number, v0: number, u1: number, v1: number): Box =>
      L ? [x0 + u0, y1 + 0.1, z + v0, x0 + u1, y1 + 0.12, z + v1] : [x1 + 0.1, y1 - u1, z + v0, x1 + 0.12, y1 - u0, z + v1],
    /** Retângulo. */
    q: (u0: number, v0: number, u1: number, v1: number, c: string, o = 0, extra = "") =>
      poly([m(u0, v0, o), m(u1, v0, o), m(u1, v1, o), m(u0, v1, o)], S(c, k), extra),
    /** Forma qualquer. */
    p: (a: Pt[], c: string, o = 0, extra = "") => poly(a.map(([u, v]) => m(u, v, o)), S(c, k), extra),
    /** Caixa presa na parede, do afastamento o0 ao o1. */
    b: (u0: number, v0: number, u1: number, v1: number, o0: number, o1: number, c: string) => {
      const e = L ? u1 : u0;
      return (
        poly([m(u0, v1, o0), m(u1, v1, o0), m(u1, v1, o1), m(u0, v1, o1)], S(c, KT)) +
        poly([m(e, v0, o0), m(e, v0, o1), m(e, v1, o1), m(e, v1, o0)], S(c, L ? KR : KL)) +
        poly([m(u0, v0, o1), m(u1, v0, o1), m(u1, v1, o1), m(u0, v1, o1)], S(c, k))
      );
    },
    /** Linha. */
    l: (a: Pt[], c: string, w = 1, o = 0) => line(a.map(([u, v]) => m(u, v, o)), S(c, k), w),
    /** Círculo. */
    c: (cu: number, cv: number, r: number, c: string, o = 0, n = 20) => poly(circ(cu, cv, r, n).map(([u, v]) => m(u, v, o)), S(c, k)),
  };
}
export type Wall = ReturnType<typeof wall>;

/** Sorteio que dá sempre a mesma sequência: a vila é igual toda vez que aparece. */
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ------------------------------------------------------------------ */
/* Sombra no chão                                                      */
/* ------------------------------------------------------------------ */

const SHADOW = "#17324a";
const SHADOW_DIR = [0.42, -0.26];

/** O contorno que abraça todos os pontos. */
function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => {
    const h: Pt[] = [];
    for (const v of list) {
      while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop();
      h.push(v);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half([...p].reverse())];
}
/** A sombra de algo com altura h. */
export function shadow(base: Pt[], h: number, z = 0, c = SHADOW): string {
  const far = base.map(([x, y]): Pt => [x + SHADOW_DIR[0] * h, y + SHADOW_DIR[1] * h]);
  return flat(hull([...base, ...far]), z, c);
}
export function blobShadow(x: number, y: number, r: number, h: number): string {
  const [sx, sy] = P(x + SHADOW_DIR[0] * h, y + SHADOW_DIR[1] * h);
  return ellipse(sx, sy, r * U * 1.25, r * U * 0.66, SHADOW);
}

/* ------------------------------------------------------------------ */
/* Ordem de pintura                                                    */
/* ------------------------------------------------------------------ */

/** Quem está atrás sai primeiro. */
export function paint<Q extends Piece>(list: Q[]): Q[] {
  const e = 0.001;
  const behind = ({ b: a }: Q, { b }: Q) => a[3] <= b[0] + e || a[4] <= b[1] + e || a[5] <= b[2] + e;
  const next: number[][] = list.map(() => []);
  const wait = list.map(() => 0);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const ij = behind(list[i], list[j]);
      if (ij === behind(list[j], list[i])) continue;
      const [first, last] = ij ? [i, j] : [j, i];
      next[first].push(last);
      wait[last]++;
    }
  }
  const depth = list.map(({ b }) => b[0] + b[1] + b[3] + b[4]);
  const byDepth = (a: number, b: number) => depth[a] - depth[b];
  const left = new Set(list.keys());
  const free = [...left].filter((i) => !wait[i]);
  const out: Q[] = [];
  while (left.size) {
    // Três peças podem se esconder em roda: solta a mais funda.
    if (!free.length) free.push([...left].sort(byDepth)[0]);
    const i = free.sort(byDepth).shift();
    if (!left.delete(i)) continue;
    out.push(list[i]);
    for (const j of next[i]) if (--wait[j] === 0) free.push(j);
  }
  return out;
}
