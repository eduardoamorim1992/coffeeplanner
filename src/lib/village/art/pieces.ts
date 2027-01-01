/** As peças da vila: cafeteria, lojas, casas, prédios, praça, carros, plantas e gente. */
import {
  type Box, type Piece, type Pt, type Wall,
  K, KL, KR, P, S, T, U,
  blobShadow, box, circ, circle, cone, ellipse, f, flat, isNight, line, mix, poly, prism, pts, rect, rng, rr, seam, shadow, wall,
} from "./engine";
import { blink, loop, rise, spin, trot } from "./life";

export const C = {
  red: "#dc2626",
  white: "#fffaf0",
  cream: "#fdf0d5",
  navy: "#1f2a44",
  tile: "#d9703f",
  tileD: "#b9532c",
  wood: "#a86a3d",
  woodD: "#7d4a2b",
  stone: "#e9dcc6",
  glass: "#8fc7dd",
  yellow: "#f7c948",
  blue: "#6fa9d6",
  pink: "#f0a0a8",
  mint: "#9fd3bd",
  coral: "#f08c6c",
  teal: "#3f9e93",
  lilac: "#b7a5d8",
  metal: "#5b6272",
};
export const LIT = "#ffd27a";

/* ------------------------------------------------------------------ */
/* Partes de parede                                                    */
/* ------------------------------------------------------------------ */

/** Na parede, com a cor como ela é: luz acesa não escurece de noite. */
const lit = (w: Wall, p: Pt[], c: string, o = 0) => poly(p.map(([u, v]) => w.m(u, v, o)), c);

/** O contorno de uma janela ou porta, com folga e. `a`: altura do arco em cima. */
function opening(u0: number, u1: number, v0: number, v1: number, a: number, e: number): Pt[] {
  if (!a) return [[u0 - e, v0], [u1 + e, v0], [u1 + e, v1 + e], [u0 - e, v1 + e]];
  const arch = Array.from({ length: 7 }, (_, i): Pt => {
    const t = ((i + 1) / 8) * Math.PI;
    return [(u0 + u1) / 2 + ((u1 - u0) / 2 + e) * Math.cos(t), v1 + (a + e) * Math.sin(t)];
  });
  return [[u0 - e, v0], [u1 + e, v0], [u1 + e, v1], ...arch, [u0 - e, v1]];
}

/** As janelas desenhadas à noite desde a última chamada de `lights`. */
let panes: { b: Box; pane: Pt[]; on: boolean; bars: string }[] = [];
/** À noite, algumas janelas acendem e apagam de vez em quando. */
export function lights(n: number, seed: number): Piece[] {
  const g = rng(seed * 31 + 7);
  const all = panes;
  panes = [];
  return Array.from({ length: Math.min(n, all.length) }, (): Piece => {
    const { b, pane, on, bars } = all.splice(Math.floor(g() * all.length), 1)[0];
    const xs = pane.map((q) => q[0]);
    const ys = pane.map((q) => q[1]);
    return {
      b, only: "life",
      s: poly(pane, on ? "#4d6394" : LIT) + bars,
      view: [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1],
      // Começa como está no desenho parado e muda depois de um tempo.
      move: blink(26000 + g() * 34000, 0.45 + g() * 0.35, 0.4),
    };
  });
}

const BULBS = ["#ffd45e", "#ff8a7a", "#7fe6c8", "#9ccbff"];
/** Lâmpada colorida: de dia, só a cor; de noite, acesa. */
export const bulb = ([x, y]: Pt, r: number, c: string) =>
  isNight() ? circle(x, y, r * 2.3, c, ' opacity=".3"') + circle(x, y, r, mix(c, "#ffffff", 0.45)) : circle(x, y, r, c);
/** Uma fileira de lâmpadas. De noite, com a vila em movimento, metade acende de cada vez. */
export function bulbs(points: Pt[], b: Box, { r = 1.3, colors = BULBS, ms = 1300 } = {}): Piece[] {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const view: Piece["view"] = [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4];
  const row = (pick: (i: number) => boolean) => points.map((p, i) => (pick(i) ? bulb(p, r, colors[i % colors.length]) : "")).join("");
  const all: Piece = { b, view, s: row(() => true) };
  if (!isNight()) return [all];
  const off = points.map(([x, y], i) => circle(x, y, r, T(colors[i % colors.length]))).join("");
  return [
    { ...all, only: "still" }, { ...all, only: "life", s: off },
    ...[0, 1].map((k): Piece => ({ ...all, only: "life", s: row((i) => (i + Math.floor(i / 4)) % 2 === k), move: blink(ms, k / 2, 0.55, 0.05) })),
  ];
}

type Win = { frame?: string; on?: boolean; shutters?: string; sill?: boolean; bars?: number; a?: number; glass?: string };
/** Janela com moldura. `on`: acesa à noite. `shutters`: cor das folhas abertas. */
export function win(
  w: Wall, u: number, v: number, du: number, dv: number,
  { frame = C.white, on = true, shutters, sill = true, bars = 1, a = 0, glass = C.glass }: Win = {}
): string {
  let s = "";
  if (shutters) {
    const q = du * 0.46;
    const slat = mix(shutters, "#000000", 0.18);
    for (const p0 of [u - q - 0.05, u + du + 0.05]) {
      s += w.q(p0, v, p0 + q, v + dv, shutters, 0.03);
      for (let i = 1; i < 4; i++) s += w.l([[p0 + 0.02, v + (dv * i) / 4], [p0 + q - 0.02, v + (dv * i) / 4]], slat, 0.6, 0.03);
    }
  }
  const pane = opening(u, u + du, v, v + dv, a, 0);
  s += w.p(opening(u, u + du, v - 0.05, v + dv, a, 0.05), frame);
  if (isNight()) s += lit(w, pane, on ? LIT : "#4d6394");
  else {
    const shine: Pt[] = [[u + du * 0.12, v], [u + du * 0.42, v], [u + du * 0.9, v + dv], [u + du * 0.6, v + dv]];
    s += w.p(pane, glass) + w.p(shine, "#ffffff", 0, ' opacity=".28"');
  }
  let lines = "";
  for (let i = 1; i <= bars; i++) {
    const x = u + (du * i) / (bars + 1);
    lines += w.l([[x, v], [x, v + dv + a]], frame, 0.9);
  }
  if (dv > 0.42) lines += w.l([[u, v + dv * 0.58], [u + du, v + dv * 0.58]], frame, 0.9);
  s += lines;
  if (isNight()) panes.push({ b: w.at(u, v, u + du, v + dv + a), pane: pane.map(([p, q]) => w.m(p, q)), on, bars: lines });
  if (sill) s += w.b(u - 0.09, v - 0.1, u + du + 0.09, v - 0.05, 0, 0.09, frame);
  return s;
}

export function door(w: Wall, u: number, du: number, dv: number, c: string, { frame = C.white, glassTop = false, a = 0 } = {}): string {
  let s = w.p(opening(u, u + du, 0, dv, a, 0.05), frame) + w.p(opening(u, u + du, 0, dv, a, 0), c);
  if (glassTop) s += lit(w, rect(u + 0.07, dv * 0.42, u + du - 0.07, dv - 0.07), isNight() ? LIT : S(C.glass, w.k));
  else s += w.l([[u + du / 2, 0.04], [u + du / 2, dv + a - 0.04]], mix(c, "#000000", 0.25), 0.8);
  s += circle(...w.m(u + du * 0.82, dv * 0.42), 0.8, S(C.yellow, w.k));
  return s + w.b(u - 0.08, 0, u + du + 0.08, 0.05, 0, 0.14, C.stone);
}

/** Toldo listrado com bico redondo. */
function awning(w: Wall, u0: number, u1: number, v: number, d: number, h: number, c: string): string {
  const n = 8;
  const st = (u1 - u0) / n;
  const L = w.side === "L";
  const e = L ? u1 : u0;
  let s = poly([w.m(e, v, 0), w.m(e, v - h, d), w.m(e, v - h - 0.02, 0)], S(mix(c, "#000000", 0.12), L ? KR : KL));
  for (let i = 0; i < n; i++) {
    const a = u0 + i * st;
    const stripe = i % 2 ? C.white : c;
    const top = S(stripe, L ? 0.12 : -0.08);
    s += poly([w.m(a, v, 0), w.m(a + st, v, 0), w.m(a + st, v - h, d), w.m(a, v - h, d)], top, seam(top, 0.3));
    const scallop = [w.m(a, v - h, d), w.m(a + st, v - h, d)];
    for (let j = 0; j <= 6; j++) {
      const t = (j / 6) * Math.PI;
      scallop.push(w.m(a + st / 2 + (st / 2) * Math.cos(t), v - h - 0.06 - 0.07 * Math.sin(t), d));
    }
    s += poly(scallop, S(stripe, w.k - 0.03));
  }
  return s;
}

/** A sombra do beiral no alto da parede. */
const eaveShade = (w: Wall, h: number) => w.q(0, h - 0.13, w.w, h, "#5b3a4a", 0, ' opacity=".22"');

/** Telhado de duas águas, com a cumeeira ao longo de x. */
export function gable(x0: number, y0: number, x1: number, y1: number, z: number, h: number, wallC: string): string {
  const e = 0.16;
  const thick = 0.075;
  const half = (y1 - y0) / 2;
  const ym = (y0 + y1) / 2;
  const top = z + h;
  const low = z - (h * e) / half;
  const lowBack = z - (h * 0.04) / half;
  const n = Math.hypot(half, h);
  const front = K(0, h / n, half / n);
  const back = K(0, -h / n, half / n);
  const gableC = S(wallC, KR);
  let s = poly([P(x1, y0, z), P(x1, y1, z), P(x1, ym, top)], gableC, seam(gableC, 0.4));
  s += poly([P(x1, y1, z), P(x1, ym, top), P(x1, y0, z), P(x1, y0, z - 0.17), P(x1, ym, top - 0.17), P(x1, y1, z - 0.17)], T("#5b3a4a"), ' opacity=".24"');
  s += poly([P(x0 - e, y0 - 0.04, lowBack), P(x1 + e, y0 - 0.04, lowBack), P(x1 + e, ym, top), P(x0 - e, ym, top)], S(C.tile, back + 0.05));
  s += poly([P(x0 - e, y1 + e, low), P(x1 + e, y1 + e, low), P(x1 + e, ym, top), P(x0 - e, ym, top)], S(C.tile, front + 0.06));
  // Telhas: calhas do beiral à cumeeira, uma escura e uma clara.
  const step = 0.17;
  const count = Math.round((x1 - x0 + 2 * e) / step);
  const groove = (x: number) => `M${P(x, y1 + e, low).map(f).join(" ")}L${P(x, ym, top).map(f).join(" ")}`;
  let dark = "";
  let light = "";
  for (let i = 1; i < count; i++) {
    const x = x0 - e + (i * (x1 - x0 + 2 * e)) / count;
    dark += groove(x);
    light += groove(x - step * 0.42);
  }
  s += `<path d="${dark}" stroke="${S(mix(C.tile, "#5a1f1a", 0.42), front)}" stroke-width=".9" fill="none" opacity=".6"/>`;
  s += `<path d="${light}" stroke="${S(mix(C.tile, "#ffd9a8", 0.35), front + 0.05)}" stroke-width=".9" fill="none" opacity=".55"/>`;
  // Beiral e oitão.
  s += poly([P(x0 - e, y1 + e, low), P(x1 + e, y1 + e, low), P(x1 + e, y1 + e, low - thick), P(x0 - e, y1 + e, low - thick)], S(C.tileD, KL));
  const trim = S(C.white, KR);
  const t = thick * 1.3;
  s += poly([P(x1 + e, y1 + e, low), P(x1 + e, ym, top), P(x1 + e, ym, top - t), P(x1 + e, y1 + e, low - t)], trim);
  s += poly([P(x1 + e, y0 - 0.04, lowBack), P(x1 + e, ym, top), P(x1 + e, ym, top - t), P(x1 + e, y0 - 0.04, lowBack - t)], trim);
  return s + line([P(x0 - e, ym, top), P(x1 + e, ym, top)], S(mix(C.tile, "#ffd9a8", 0.25), 0.1), 2.4);
}

const chimney = (x: number, y: number, z: number) =>
  box(x, y, z, x + 0.24, y + 0.24, z + 0.5, "#c98a6a") + box(x - 0.04, y - 0.04, z + 0.5, x + 0.28, y + 0.28, z + 0.57, C.white);

/** Um quadrado em volta de um ponto da tela. */
export const around = (x: number, y: number, r: number): [number, number, number, number] => [x - r, y - r, x + r, y + r];

/** Fumaça saindo de um ponto: três bolinhas, que sobem e somem. `k`: o tamanho. */
export function smoke(x: number, y: number, z: number, { k = 1, c = "#ffffff" } = {}): Piece[] {
  const [sx, sy] = P(x, y, z + 0.1);
  const o = isNight() ? 0.34 : 0.75;
  const b: Box = [x - 0.1, y - 0.1, z, x + 0.1, y + 0.1, z + 0.5];
  const still = [[0, 0, 2.6, 1], [3, -7, 3.6, 0.73], [1, -15, 4.8, 0.47]].map(([dx, dy, r, q]) => circle(sx + dx * k, sy + dy * k, r * k, T(c), ` opacity="${+(o * q).toFixed(2)}"`));
  return [
    { b, s: still.join(""), only: "still" },
    ...[0.05, 0.38, 0.71].map((from, i): Piece => ({
      b, only: "life", s: circle(sx, sy, 3.1 * k, T(c)), view: around(sx, sy, 4 * k), move: rise(4400, from, [sx, sy], [(5 - i * 2) * k, -25 * k], o),
    })),
  ];
}

/* ------------------------------------------------------------------ */
/* Plantas                                                             */
/* ------------------------------------------------------------------ */

/** Copa em camadas, da cor escura à clara. Cada bola: [x, y, raio]. */
function crown(cx: number, cy: number, balls: number[][], colors: string[], sc: number): string {
  const [dark, mid, light] = colors.map(T);
  const layer = (shift: number, up: number, size: number, c: string) =>
    balls.map(([x, y, r]) => circle(cx + (x - r * shift) * sc, cy + (y - r * up) * sc, r * size * sc, c)).join("");
  return layer(0, 0, 1, dark) + layer(0.13, 0.15, 0.84, mid) + `<g opacity=".62">${layer(0.3, 0.34, 0.56, light)}</g>`;
}
const GREENS = [["#3f7d45", "#5b9f50", "#86bf63"], ["#4c8a3f", "#74b04c", "#a3cf67"], ["#2f6f52", "#4a9368", "#79b98a"]];
const CROWNS = [
  [[0, -8, 11], [-8, -1, 8.5], [8.5, 0, 8], [0, 3, 9]],
  [[0, -11, 9], [-5, -3, 8.5], [6, -2, 8], [0, 4, 9.5]],
  [[-3, -7, 9.5], [7, -5, 8], [0, 2, 10]],
];

export function tree(x: number, y: number, { z = 0, sc = 1, kind = 0, tone = 0 } = {}): Piece {
  const [px, py] = P(x, y, z);
  const top = py - 15 * sc - 4;
  let s = `<path d="M${f(px - 1.7 * sc)} ${f(py)}L${f(px - 1.1 * sc)} ${f(top)}L${f(px + 1.2 * sc)} ${f(top)}L${f(px + 1.9 * sc)} ${f(py)}Q${f(px)} ${f(py + 1.6 * sc)} ${f(px - 1.7 * sc)} ${f(py)}Z" fill="${T(C.woodD)}"/>`;
  s += `<path d="M${f(px - 1.7 * sc)} ${f(py)}L${f(px - 1.1 * sc)} ${f(top)}L${f(px - 0.1)} ${f(top)}L${f(px - 0.2)} ${f(py + 0.7 * sc)}Z" fill="${T(C.wood)}"/>`;
  s += crown(px, py - 22 * sc, CROWNS[kind], GREENS[tone], sc);
  const r = 0.36 * sc;
  return { b: [x - r, y - r, z, x + r, y + r, z + 2 * sc], s, sh: blobShadow(x, y, 0.46 * sc, 0.62 * sc) };
}

/** Ipê florido, amarelo ou rosa, com as pétalas caídas em volta. `falling`: quantas caem com a vila em movimento. */
export function ipe(x: number, y: number, { sc = 1, pink = false, seed = 3, falling = 0 } = {}): Piece[] {
  const c = pink ? ["#cf6f9c", "#ea94b8", "#f9c3d6"] : ["#e39d14", "#f9c22b", "#ffe27a"];
  const [px, py] = P(x, y);
  const h = 17 * sc;
  const trunk = T("#6b4634");
  let s = line([[px, py], [px - 0.6 * sc, py - h * 0.7], [px - 5 * sc, py - h * 1.25]], trunk, 2.4 * sc);
  s += line([[px - 0.4 * sc, py - h * 0.6], [px + 5 * sc, py - h * 1.2]], trunk, 1.7 * sc);
  s += crown(px, py - h - 8 * sc, [[0, -9, 9.5], [-9, -2, 7.5], [9.5, -3, 7.5], [-2, 1, 8], [5, 3, 6.5]], c, sc);
  const r = rng(seed);
  let petals = "";
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28;
    const d = r() * 15 * sc;
    petals += ellipse(px + Math.cos(a) * d, py + 1 + (Math.sin(a) * d) / 2, 1.1, 0.7, T(c[1 + (i % 2)]));
  }
  const q = 0.36 * sc;
  const e = q + 0.02;
  return [
    { b: [x - q, y - q, 0, x + q, y + q, 2.2 * sc], s, sh: blobShadow(x, y, 0.5 * sc, 0.66 * sc), g: petals },
    ...Array.from({ length: falling }, (_, i): Piece => {
      const [sx, sy] = [px + ((i * 11) % 27 - 13) * sc, py - (20 + ((i * 7) % 9)) * sc];
      return {
        b: [x + e, y + e, 0.1, x + e + 0.05, y + e + 0.05, 2], only: "life", s: ellipse(sx, sy, 1.6, 1, T(c[1 + (i % 2)])), view: around(sx, sy, 2.2),
        move: loop(6200 + i * 1100, (t) => ({ x: 5 * Math.sin(t * 9 + i) + 7 * t, y: (py + 3 - sy) * t, o: t < 0.05 || t > 0.94 ? 0 : 1 }), { n: 20, from: (i * 0.37) % 1 }),
      };
    }),
  ];
}

export function palm(x: number, y: number, h = 2.3): Piece {
  const [px, py] = P(x, y);
  const [tx, ty] = P(x, y, h);
  let s = `<path d="M${f(px - 2)} ${f(py)}L${f(tx - 1)} ${f(ty)}L${f(tx + 1)} ${f(ty)}L${f(px + 2)} ${f(py)}Q${f(px)} ${f(py + 1.4)} ${f(px - 2)} ${f(py)}Z" fill="${T("#cdbb9f")}"/>`;
  s += `<path d="M${f(px + 0.2)} ${f(py + 0.7)}L${f(tx + 0.1)} ${f(ty)}L${f(tx + 1)} ${f(ty)}L${f(px + 2)} ${f(py)}Z" fill="${T("#a8937a")}"/>`;
  s += line([[tx, ty], [tx, ty - 5]], T("#6fae55"), 2.4);
  const frond = (dx: number, dy: number, c: string, w: number) => {
    const [mx, my] = [tx + dx * 0.5, ty - 10.5 + dy * 0.5];
    return `<path d="M${f(tx)} ${f(ty - 4)}Q${f(mx)} ${f(my - w)} ${f(tx + dx)} ${f(ty - 4 + dy)}Q${f(mx)} ${f(my + w)} ${f(tx)} ${f(ty - 4)}Z" fill="${T(c)}"/>`;
  };
  for (const [a, b] of [[-9, -7], [9, -7], [0, -11]]) s += frond(a, b, "#3f7d45", 2.4);
  for (const [a, b] of [[-15, 1], [15, 1], [-10, 7], [11, 7]]) s += frond(a, b, "#4f9450", 3.1);
  for (const [a, b] of [[-13, -3], [13, -4], [1, 9]]) s += frond(a, b, "#79b558", 2.6);
  return { b: [x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, h + 0.6], s, sh: blobShadow(x, y, 0.34, h * 0.75) + shadow(circ(x, y, 0.05, 6), h * 0.75) };
}

/** `berries`: cor dos frutos (o pé de café). */
export function bush(x: number, y: number, { z = 0, sc = 1, tone = 0, berries = "" } = {}): Piece {
  const [px, py] = P(x, y, z);
  const cy = py - 3.4 * sc;
  let s = crown(px, cy, [[-3.4, 0, 4], [3.4, 0.2, 3.8], [0, -2.6, 4.4]], GREENS[tone], sc);
  if (berries) {
    for (const [a, b] of [[-4, -1], [-1, -4.4], [2.2, -1], [4.4, -2.2], [0.4, 1.2], [-2.4, 1.6], [3.6, 1.4]]) {
      s += circle(px + a * sc, cy + b * sc, 0.95 * sc, T(berries));
    }
  }
  const r = 0.2 * sc;
  return { b: [x - r, y - r, z, x + r, y + r, z + 0.4 * sc], s, sh: blobShadow(x, y, 0.2 * sc, 0.2) };
}

export function flowers(x: number, y: number, { z = 0, colors = ["#f2647c", "#ffffff", "#f7c948"], n = 9, r = 0.35, seed = 1 } = {}): Piece {
  const g = rng(seed);
  const s = Array.from({ length: n }, (): Pt => [x + (g() - 0.5) * 2 * r, y + (g() - 0.5) * 2 * r])
    .sort((a, b) => a[0] + a[1] - b[0] - b[1])
    .map(([a, b], i) => {
      const [px, py] = P(a, b, z);
      return line([[px, py], [px, py - 2.6]], T("#4e8b46"), 0.8) + circle(px, py - 3.4, 1.35, T(colors[i % colors.length])) + circle(px, py - 3.4, 0.5, T("#fff0b8"));
    });
  return { b: [x - r, y - r, z, x + r, y + r, z + 0.2], s: s.join("") };
}

/** Borboletas em volta de um ponto do jardim, só com a vila em movimento. */
export function butterflies(x: number, y: number, colors = ["#f7c948", "#ff9db0"]): Piece[] {
  const n = 48;
  return colors.map((c, i) => {
    const [px, py] = P(x, y, 0.45);
    const wing = (k: number) => `<path d="M${f(px)} ${f(py)}q${f(2.8 * k)} -3.6 ${f(3.4 * k)} -.6q-.2 2.2 ${f(-3.4 * k)} .6z" fill="${T(c)}"/>`;
    return {
      b: [x - 0.2, y - 0.2, 0.3, x + 0.2, y + 0.2, 0.7], only: "life", s: wing(1) + wing(-1), view: around(px, py, 4.5),
      move: loop(9000 + i * 2300, (t) => {
        const a = 2 * Math.PI * t + i * 2;
        return { x: 13 * Math.sin(a), y: 5 * Math.sin(2 * a) - 3 * Math.cos(a * 3), sx: Math.round(t * n) % 2 ? 0.25 : 1 };
      }, { n, pivot: [px, py] }),
    };
  });
}

/** Canteiro com mureta, com uma touceira a cada 0.32 nos compridos. */
export function bed(x0: number, y0: number, x1: number, y1: number, seed: number, colors?: string[]): Piece[] {
  const [w, d] = [x1 - x0, y1 - y0];
  const planter: Piece = { b: [x0, y0, 0, x1, y1, 0.14], s: box(x0, y0, 0, x1, y1, 0.12, C.stone, { topColor: "#7d5a42" }) };
  const at = (x: number, y: number, r: number, b: Box, n: number, k: number): Piece => ({ ...flowers(x, y, { z: 0.12, n, r, seed: k, colors }), b });
  if (w === d) return [planter, at((x0 + x1) / 2, (y0 + y1) / 2, w / 2 - 0.06, [x0, y0, 0.14, x1, y1, 0.4], Math.round(w * d * 26), seed)];
  const clumps = Array.from({ length: Math.round(Math.max(w, d) / 0.32) }, (_, i) => {
    const t = (i + 0.5) * 0.32;
    const [x, y] = w > d ? [x0 + t, (y0 + y1) / 2] : [(x0 + x1) / 2, y0 + t];
    return at(x, y, 0.12, [x - 0.15, y - 0.15, 0.14, x + 0.15, y + 0.15, 0.4], 5, seed + i);
  });
  return [planter, ...clumps];
}

/** O cafezal: fileiras de pés carregados, na terra. */
export function coffeeField(x0: number, y0: number, nx: number, ny: number, dx: number, dy: number): Piece[] {
  return Array.from({ length: ny }, (_, j) => {
    const y = y0 + j * dy;
    const row = Array.from({ length: nx }, (_, i) => bush(x0 + i * dx, y, { sc: 1.02, tone: (i + j) % 3 === 0 ? 2 : 0, berries: "#e2352b" }));
    row[0].g = flat(rr(x0 - 0.3, y - 0.2, x0 + (nx - 1) * dx + 0.3, y + 0.2, 0.18), 0, S("#a87148", 0.05));
    return row;
  }).flat();
}

/* ------------------------------------------------------------------ */
/* Cafeteria                                                           */
/* ------------------------------------------------------------------ */

/** A marca do CoffePlanner em volume: xícara branca, vapor vermelho. Clara até de noite. */
function cup(x: number, y: number, z: number, sc: number): string {
  const [px, py] = P(x, y, z);
  const tint = (c: string, k = 0) => {
    const day = k > 0 ? mix(c, "#fff6df", k) : k < 0 ? mix(c, "#33205a", -k) : c;
    return isNight() ? mix(day, "#5a6bb5", 0.22) : day;
  };
  const top = py - 15 * sc;
  const q = (dx: number, dy: number) => `${f(px + dx * sc)} ${f(top + dy * sc)}`;
  // Pires, com a sombra dele no telhado.
  let s = ellipse(px + 4 * sc, py + 2.6 * sc, 20 * sc, 9.6 * sc, "#33205a", ` opacity="${isNight() ? 0.3 : 0.2}"`);
  s += ellipse(px, py + 1.4 * sc, 18.5 * sc, 8.8 * sc, tint("#ffffff", -0.24));
  s += ellipse(px, py, 18.5 * sc, 8.8 * sc, tint("#ffffff", 0.1)) + ellipse(px, py + 0.3 * sc, 11 * sc, 5 * sc, tint("#ffffff", -0.13));
  // Asa, corpo e o lado na sombra.
  s += `<path d="M${q(12, 3)}C${q(22, 0)} ${q(22, 13)} ${q(9.5, 11.5)}" fill="none" stroke="${tint(C.white, -0.16)}" stroke-width="${f(3.2 * sc)}" stroke-linecap="round"/>`;
  s += `<path d="M${q(-13, 0)}C${q(-13, 9)} ${q(-9, 15)} ${q(-5, 16)}Q${q(0, 18.5)} ${q(5, 16)}C${q(9, 15)} ${q(13, 9)} ${q(13, 0)}Z" fill="${tint("#ffffff")}"/>`;
  s += `<path d="M${q(3, 6.5)}L${q(2.5, 17)}Q${q(4, 16.8)} ${q(5, 16)}C${q(9, 15)} ${q(13, 9)} ${q(13, 0)}Q${q(9, 5.6)} ${q(3, 6.5)}Z" fill="${tint("#ffffff", -0.2)}"/>`;
  // Borda, café e vapor.
  s += ellipse(px, top, 13 * sc, 6.5 * sc, tint("#ffffff", 0.3)) + ellipse(px, top + 0.7 * sc, 10.92 * sc, 5.07 * sc, tint("#5b341f"));
  return s + ellipse(px - 2 * sc, top + 1.4 * sc, 6.5 * sc, 2.6 * sc, tint("#8a5532"));
}
/** O vapor vermelho da marca, balançando em cima da xícara. */
function steam(x: number, y: number, z: number, sc: number): Piece[] {
  const [px, py] = P(x, y, z);
  const top = py - 20 * sc;
  return [-4.2, 4.2].map((dx, i): Piece => ({
    b: [x - 0.2, y - 0.2 + i * 0.2, z + 1, x + 0.2, y + i * 0.2, z + 1.5],
    s: `<path d="M${f(px + dx * sc)} ${f(top)}c${f(4 * sc)} ${f(-4 * sc)} ${f(4 * sc)} ${f(-8 * sc)} 0 ${f(-12 * sc)}" fill="none" stroke="${isNight() ? "#ff5a52" : C.red}" stroke-width="${f(3 * sc)}" stroke-linecap="round"/>`,
    view: [px + (dx - 3) * sc, top - 15 * sc, px + (dx + 6) * sc, top + 3 * sc],
    move: loop(3600, (t) => {
      const a = Math.sin(2 * Math.PI * (t + i * 0.35)) - Math.sin(2 * Math.PI * i * 0.35);
      return { x: a * 0.9 * sc, sy: 1 + a * 0.1 };
    }, { n: 16, pivot: [px + dx * sc, top] }),
  }));
}

/** As letras dos letreiros, em traços: cada uma é uma lista de linhas num quadrado de 0 a 1. */
const arc = (from: number, to: number, n = 10): Pt[] =>
  Array.from({ length: n + 1 }, (_, i): Pt => {
    const t = ((from + ((to - from) * i) / n) * Math.PI) / 180;
    return [0.52 + 0.52 * Math.cos(t), 0.5 + 0.5 * Math.sin(t)];
  });
const LETTERS: Record<string, Pt[][]> = {
  A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.36], [0.8, 0.36]]],
  B: [[[0, 0.52], [0.7, 0.52], [0.95, 0.3], [0.9, 0.08], [0.65, 0], [0, 0], [0, 1], [0.6, 1], [0.85, 0.86], [0.85, 0.66], [0.65, 0.52]]],
  C: [arc(48, 312)],
  E: [[[0.95, 0], [0, 0], [0, 1], [0.95, 1]], [[0, 0.5], [0.75, 0.5]]],
  F: [[[0, 0], [0, 1], [0.9, 1]], [[0, 0.52], [0.72, 0.52]]],
  H: [[[0, 0], [0, 1]], [[0.95, 0], [0.95, 1]], [[0, 0.5], [0.95, 0.5]]],
  I: [[[0.5, 0], [0.5, 1]]],
  L: [[[0, 1], [0, 0], [0.9, 0]]],
  M: [[[0, 0], [0, 1], [0.5, 0.35], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [0.95, 0], [0.95, 1]]],
  O: [arc(0, 360, 14)],
  P: [[[0, 0], [0, 1], [0.7, 1], [0.95, 0.85], [0.95, 0.62], [0.7, 0.45], [0, 0.45]]],
  Q: [arc(0, 360, 14), [[0.65, 0.3], [1.05, -0.08]]],
  R: [[[0, 0], [0, 1], [0.7, 1], [0.95, 0.85], [0.95, 0.65], [0.7, 0.5], [0, 0.5]], [[0.5, 0.5], [0.98, 0]]],
  S: [[[0.95, 0.82], [0.75, 0.98], [0.25, 0.98], [0.02, 0.8], [0.15, 0.58], [0.8, 0.42], [0.98, 0.2], [0.75, 0.02], [0.25, 0.02], [0, 0.18]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, 0.3], [0.25, 0.02], [0.75, 0.02], [0.98, 0.3], [0.98, 1]]],
  V: [[[0, 1], [0.5, 0], [1, 1]]],
  É: [[[0.95, 0], [0, 0], [0, 1], [0.95, 1]], [[0, 0.5], [0.75, 0.5]], [[0.4, 1.22], [0.72, 1.5]]],
  Ç: [arc(48, 312), [[0.5, 0], [0.62, -0.22], [0.4, -0.34]]],
  Ã: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.36], [0.8, 0.36]], [[0.2, 1.22], [0.4, 1.36], [0.6, 1.22], [0.8, 1.36]]],
};
/** Um letreiro no meio da parede, com a base das letras na altura v. */
export function sign(w: Wall, text: string, v: number, h: number, { c = C.white, night = "#ffe7b0", width = 1.35, u = w.w / 2, o = 0.005 } = {}): string {
  const step = h * 1.16;
  const from = u - (step * text.length - h * 0.33) / 2;
  const ink = isNight() ? night : S(c, w.k);
  return [...text].flatMap((letter, i) => (LETTERS[letter] ?? []).map((stroke) => line(stroke.map(([a, b]) => w.m(from + i * step + a * h * 0.78, v + b * h, o)), ink, width))).join("");
}

/** Nível 1: quiosque; 2: casa maior; 3: dois andares. */
export function cafe(x: number, y: number, level: 1 | 2 | 3): Piece[] {
  const w = level === 1 ? 1.9 : 2.2;
  const [x1, y1] = [x + w, y + w];
  const h = 1.5;
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  let s = box(x, y, 0, x1, y1, h, C.cream, { top: false });
  // Barrado, vitrine com bolos no balcão e porta.
  s += L.q(0, 0, w, 0.24, C.navy) + R.q(0, 0, w, 0.24, C.navy);
  const display = (m: Wall, u0: number, u1: number) => {
    let q = m.q(u0 - 0.06, 0.24, u1 + 0.06, 1.02, C.navy) + (isNight() ? lit(m, rect(u0, 0.3, u1, 0.97), LIT) : m.q(u0, 0.3, u1, 0.97, "#ffe3ae"));
    q += m.q(u0, 0.3, u1, 0.42, "#b0703f");
    const n = Math.max(2, Math.round((u1 - u0) / 0.24));
    for (let i = 0; i < n; i++) q += m.c(u0 + ((i + 0.5) * (u1 - u0)) / n, 0.48, 0.06, ["#f2a0a8", "#8a5532", "#fff3dc"][i % 3], 0, 10);
    q += m.p([[u0 + 0.05, 0.3], [u0 + 0.2, 0.3], [u0 + 0.5, 0.97], [u0 + 0.35, 0.97]], "#ffffff", 0, ' opacity=".35"');
    return q + m.l([[(u0 + u1) / 2, 0.3], [(u0 + u1) / 2, 0.97]], C.navy, 1.1);
  };
  s += display(L, 0.2, w - 0.2) + door(R, 0.24, 0.48, 0.96, C.red, { frame: C.navy, glassTop: true }) + display(R, 0.98, w - 0.18);
  let z = h;
  if (level === 3) {
    const L2 = wall("L", x, y, x1, y1, h);
    const R2 = wall("R", x, y, x1, y1, h);
    s += box(x, y, h, x1, y1, h + 1.12, C.cream, { top: false });
    s += L2.b(-0.02, 0, w + 0.02, 0.07, 0, 0.05, C.navy) + R2.b(-0.02, 0, w + 0.02, 0.07, 0, 0.05, C.navy);
    for (const m of [L2, R2]) for (const u of [0.26, 0.9, 1.54]) s += win(m, u, 0.34, 0.4, 0.46, { frame: C.navy, a: 0.12, on: m === L2 || u !== 0.9 });
    // Jardineiras.
    for (const m of [L2, R2]) {
      for (const u of [0.22, 0.86, 1.5]) {
        s += m.b(u, 0.2, u + 0.48, 0.29, 0, 0.13, C.wood);
        for (let i = 0; i < 4; i++) s += circle(...m.m(u + 0.07 + i * 0.115, 0.33, 0.08), 1.5, T(i % 2 ? "#f2647c" : "#6aa84f"));
      }
    }
    z = h + 1.12;
  }
  s += awning(L, 0.06, w - 0.02, 1.37, 0.4, 0.21, C.red) + awning(R, 0.02, w - 0.06, 1.37, 0.4, 0.21, C.red);
  // Platibanda com o letreiro.
  const e = 0.07;
  const top = z + 0.44;
  const floor = top - 0.12;
  const [a0, b0, a1, b1] = [x + 0.06, y + 0.06, x1 - 0.06, y1 - 0.06];
  s += box(x - e, y - e, z, x1 + e, y1 + e, top, C.navy, { topColor: "#46506e" }) + flat(rect(a0, b0, a1, b1), floor, S("#d8cbb4", 0.1));
  s += poly([P(a0, b0, top), P(a1, b0, top), P(a1, b0, floor), P(a0, b0, floor)], S(C.navy, 0.02));
  s += poly([P(a0, b0, top), P(a0, b1, top), P(a0, b1, floor), P(a0, b0, floor)], S(C.navy, KR));
  const signs = [wall("L", x - e, y - e, x1 + e, y1 + e, z), wall("R", x - e, y - e, x1 + e, y1 + e, z)];
  s += signs.map((m) => m.l([[0.02, 0.42], [m.w - 0.02, 0.42]], C.red, 1.6)).join("") + signs.map((m) => sign(m, "CAFÉ", 0.08, 0.22)).join("");
  const sc = level === 1 ? 1.12 : 1.3;
  s += cup(x + w / 2, y + w / 2, floor + 0.02, sc);
  return [
    { b: [x - 0.1, y - 0.1, 0, x1 + 0.1, y1 + 0.1, z + 1.3], s, sh: shadow(rect(x, y, x1, y1), top), pool: [...P(x1 + 0.15, y1 + 0.15), 64, 34] },
    ...steam(x + w / 2, y + w / 2, floor + 0.02, sc), ...lights(1, 3),
  ];
}

export function parasol(x: number, y: number, { z = 0, c = C.red, r = 0.46, h = 0.95 } = {}): string {
  const [ex, ey] = P(x, y, z + h + 0.04);
  return (
    line([P(x, y, z), P(x, y, z + h)], S("#8d6a4c"), 1.4) +
    cone(circ(x, y, r, 12, Math.PI / 12), z + h - 0.24, [x, y, z + h + 0.04], c, C.white) +
    circle(ex, ey, 1.1, S(c))
  );
}
/** Mesa com duas cadeiras. */
export function tableSet(x: number, y: number, umbrella = true): Piece {
  const leg = (a: number, b: number) => line([P(a, b), P(a, b, 0.2)], S(C.woodD), 0.8);
  const chair = (a: number) =>
    box(a - 0.09, y - 0.09, 0.2, a + 0.09, y + 0.09, 0.24, C.wood) + leg(a - 0.06, y + 0.06) + leg(a + 0.06, y + 0.06) + leg(a + 0.08, y - 0.08);
  const back = (a: number) => poly([P(a, y - 0.09, 0.24), P(a, y + 0.09, 0.24), P(a, y + 0.09, 0.46), P(a, y - 0.09, 0.46)], S(C.wood, KR));
  const [tx, ty] = P(x, y, 0.36);
  let s = back(x - 0.43) + chair(x - 0.34) + line([P(x, y), P(x, y, 0.34)], S(C.navy), 1.6);
  s += ellipse(tx, ty + 0.9, 6.4, 3.3, S(C.stone, -0.2)) + ellipse(tx, ty, 6.4, 3.3, S("#ffffff", 0.1));
  s += circle(tx - 2, ty - 0.6, 1.1, T("#ffffff")) + circle(tx - 2, ty - 0.8, 0.7, T("#6b3f24"));
  s += chair(x + 0.34) + back(x + 0.43) + (umbrella ? parasol(x, y) : "");
  return { b: [x - 0.4, y - 0.4, 0, x + 0.4, y + 0.4, 1], s, sh: umbrella ? blobShadow(x, y, 0.42, 0.7) : blobShadow(x, y, 0.2, 0.2) };
}

/* ------------------------------------------------------------------ */
/* Casas e lojas                                                       */
/* ------------------------------------------------------------------ */

type House = {
  c: string;
  shutters: string;
  door: string;
  floors?: 1 | 2;
  balcony?: boolean;
  /** Sem vizinha colada à direita. */
  solo?: boolean;
  /** Porta no lado direito. */
  frontR?: boolean;
  seed?: number;
};
/** Casa de interior: barrado, molduras brancas, telha de barro. */
export function house(x: number, y: number, w: number, d: number, { c, shutters, door: doorC, floors = 1, balcony = false, solo = true, frontR = false, seed = 1 }: House): Piece[] {
  const h = floors === 1 ? 1.14 : 2.06;
  const roof = 0.72;
  const [x1, y1] = [x + w, y + d];
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  const trim = C.white;
  const g = rng(seed);
  let s = box(x, y, 0, x1, y1, h, c, { top: false });
  const base = mix(c, C.white, 0.75);
  s += L.q(0, 0, w, 0.2, base) + R.q(0, 0, d, 0.2, base);
  // Cunhais: as quinas brancas do casario.
  s += L.q(w - 0.08, 0, w, h, trim) + R.q(0, 0, 0.08, h, trim);
  if (solo) s += L.q(0, 0, 0.08, h, trim) + R.q(d - 0.08, 0, d, h, trim);
  s += eaveShade(L, h);
  const front = frontR ? R : L;
  const side = frontR ? L : R;
  const narrow = front.w < 1.5;
  if (narrow) {
    s += door(front, 0.24, 0.36, 0.76, doorC, { a: 0.1 }) + win(front, front.w - 0.56, 0.38, 0.3, 0.42, { a: 0.08 });
  } else {
    const u = front.w * 0.5 - 0.18;
    s += door(front, u, 0.36, 0.76, doorC, { a: 0.1 });
    s += win(front, u - 0.62, 0.38, 0.3, 0.42, { shutters, a: 0.08 }) + win(front, u + 0.68, 0.38, 0.3, 0.42, { shutters, a: 0.08, on: g() > 0.3 });
  }
  const sideWindows = (z: number) => {
    const n = side.w > 1.7 ? 2 : 1;
    let q = "";
    for (let i = 0; i < n; i++) q += win(side, ((i + 0.5) * side.w) / n - 0.15, z + 0.38, 0.3, 0.42, { shutters, on: g() > 0.4 });
    return q;
  };
  s += sideWindows(0);
  if (floors === 2) {
    s += front.b(-0.01, 1.02, front.w + 0.01, 1.08, 0, 0.05, trim) + side.b(-0.01, 1.02, side.w + 0.01, 1.08, 0, 0.05, trim);
    const n = narrow ? 2 : 3;
    for (let i = 0; i < n; i++) s += win(front, ((i + 0.5) * front.w) / n - 0.14, 1.24, 0.28, 0.44, { a: 0.08, on: g() > 0.35 });
    if (balcony) {
      s += front.b(0.12, 1.08, front.w - 0.12, 1.13, 0, 0.26, trim);
      for (let u = 0.14; u < front.w - 0.12; u += 0.1) s += front.l([[u, 1.13], [u, 1.36]], C.navy, 0.7, 0.25);
      s += front.l([[0.12, 1.37], [front.w - 0.12, 1.37]], C.navy, 1.3, 0.25);
    }
    s += sideWindows(0.94);
  }
  s += gable(x, y, x1, y1, h, roof, c);
  const [ox, oy] = R.m(d / 2, h + roof * 0.42);
  s += circle(ox, oy, 2.6, S(trim, KR)) + circle(ox, oy, 1.7, isNight() ? LIT : S(C.glass, KR));
  return [{ b: [x - 0.05, y - 0.05, 0, x1 + 0.05, y1 + 0.05, h + roof], s, sh: shadow(rect(x, y, x1, y1), h + roof * 0.6) }, ...lights(1, seed)];
}

const SHOPS = {
  pao: { c: "#f8dc97", awning: "#e8893c", goods: ["#d9964c", "#efc078", "#b97436"], seed: 2 },
  livro: { c: "#8fbfe0", awning: "#2f6db0", goods: ["#e2453c", "#f7c948", "#3f9e93", "#ffffff"], seed: 2 },
  maca: { c: "#cfe5b8", awning: "#4e9b52", goods: ["#e2453c", "#f7a13c", "#8fbb58"], seed: 5 },
  sorvete: { c: "#ffdbe2", awning: "#ef6f8b", goods: ["#fff3dc", "#f2a0a8", "#a86a3d", "#9fd3bd"], seed: 3 },
};
type ShopKind = keyof typeof SHOPS;

/** O símbolo redondo no alto da loja. */
export function badge(w: Wall, u: number, v: number, kind: ShopKind, o: number): string {
  const q = (a: Pt[]) => a.map(([p, r]): Pt => [u + p, v + r]);
  const oval = (r: number, up: number, k: number) => q(circ(0, 0, r, 16).map(([a, b]): Pt => [a, up + b * k]));
  const e = o + 0.03;
  let s = isNight()
    ? lit(w, circ(u, v, 0.27, 20), T(C.navy), o) + lit(w, circ(u, v, 0.23, 20), "#ffe9b8", o + 0.02)
    : w.c(u, v, 0.27, C.navy, o) + w.c(u, v, 0.23, C.white, o + 0.02);
  if (kind === "pao") {
    s += w.p(oval(0.17, 0, 0.62), "#c9803a", e) + w.p(oval(0.145, 0.012, 0.56), "#eaa85c", e);
    for (const p of [-0.07, 0, 0.07]) s += w.l(q([[p - 0.025, -0.04], [p + 0.025, 0.055]]), "#fff0cf", 1.1, e);
  } else if (kind === "livro") {
    s += w.p(q([[-0.16, -0.07], [0, -0.11], [0, 0.08], [-0.16, 0.12]]), "#e2453c", e) + w.p(q([[0.16, -0.07], [0, -0.11], [0, 0.08], [0.16, 0.12]]), "#b92f2c", e);
    for (const k of [-1, 1]) for (const r of [0.05, 0]) s += w.l(q([[0.12 * k, r], [0.04 * k, r - 0.02]]), "#ffffff", 1, e);
  } else if (kind === "sorvete") {
    s += w.p(q([[-0.085, 0], [0.085, 0], [0, -0.18]]), "#d9964c", e) + w.c(u, v + 0.05, 0.1, "#f2a0a8", e) + w.c(u - 0.02, v + 0.09, 0.035, "#fff3dc", e);
  } else {
    s += w.c(u - 0.045, v - 0.02, 0.095, "#e2453c", e) + w.c(u + 0.045, v - 0.02, 0.095, "#e2453c", e);
    s += w.l(q([[0, 0.05], [0.01, 0.12]]), "#7d4a2b", 1.2, e) + w.p(q([[0.01, 0.1], [0.07, 0.17], [0.13, 0.15], [0.08, 0.09]]), "#4e9b46", e);
  }
  return s;
}

/** O sorvete gigante em cima da sorveteria. */
function iceCream(x: number, y: number, z: number): string {
  const [px, py] = P(x, y, z);
  const q = (a: number, b: number) => `${f(px + a)} ${f(py + b)}`;
  const ball = (a: number, b: number, r: number, c: string) => circle(px + a, py + b, r, T(mix(c, "#33205a", 0.16))) + circle(px + a - r * 0.12, py + b - r * 0.14, r * 0.86, T(c)) + ellipse(px + a - r * 0.35, py + b - r * 0.45, r * 0.3, r * 0.2, T("#ffffff"), ' opacity=".6"');
  let s = ellipse(px + 2, py + 0.5, 10, 4.4, "#33205a", ' opacity=".2"');
  s += `<path d="M${q(-10.5, -21)}L${q(10.5, -21)}L${q(0, 2)}Z" fill="${T("#e0a35c")}"/><path d="M${q(2, -21)}L${q(10.5, -21)}L${q(0, 2)}Z" fill="${T("#c27f3f")}"/>`;
  s += `<path d="M${q(-7, -21)}L${q(3, -4)}M${q(-1, -21)}L${q(5.6, -10)}M${q(7, -21)}L${q(-3, -4)}M${q(1, -21)}L${q(-5.6, -10)}" stroke="${T("#a5682f")}" stroke-width=".9" fill="none"/>`;
  s += ball(-5.5, -26, 8.2, "#f7a6b6") + ball(6, -26, 8, "#fff1d6") + ball(0, -35, 8, "#a9dcc6");
  return s + circle(px + 1, py - 44, 2.6, T(C.red)) + line([[px + 1, py - 46], [px + 3.5, py - 50]], T("#4e8b46"), 1);
}

/** Padaria (com chaminé), livraria (com jardim no telhado), mercado (com caixotes na calçada) e sorveteria. */
export function shop(kind: ShopKind, x: number, y: number, w: number, d: number): Piece[] {
  const look = SHOPS[kind];
  const h = 1.46;
  const [x1, y1] = [x + w, y + d];
  const trim = C.white;
  const books = kind === "livro";
  // Duas têm telhado de duas águas e a porta à direita; as outras, terraço e a porta à esquerda.
  const terrace = books || kind === "sorvete";
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  const front = terrace ? L : R;
  const side = terrace ? R : L;
  let s = box(x, y, 0, x1, y1, h, look.c, { top: false });
  const base = mix(look.c, "#7a4a34", 0.45);
  s += L.q(0, 0, w, 0.18, base) + R.q(0, 0, d, 0.18, base) + (terrace ? "" : eaveShade(side, h));
  // Vitrine com os produtos.
  const [u0, u1] = [0.2, front.w - 0.78];
  s += front.q(u0 - 0.05, 0.22, u1 + 0.05, 0.96, trim) + (isNight() ? lit(front, rect(u0, 0.27, u1, 0.91), LIT) : front.q(u0, 0.27, u1, 0.91, "#c6e4ec"));
  const g = rng(look.seed);
  const n = Math.floor((u1 - u0) / 0.13);
  for (let i = 0; i < n; i++) {
    const a = u0 + 0.04 + i * ((u1 - u0 - 0.04) / n);
    const c = look.goods[i % look.goods.length];
    s += books ? front.q(a, 0.27, a + 0.09, 0.4 + g() * 0.14, c) : front.c(a + 0.05, 0.34, 0.055, c, 0, 10);
  }
  s += front.q(u0, 0.27, u1, 0.31, "#b0703f") + front.l([[(u0 + u1) / 2, 0.27], [(u0 + u1) / 2, 0.91]], trim, 1);
  s += door(front, front.w - 0.56, 0.4, 0.92, mix(look.awning, "#000000", 0.2), { glassTop: true });
  const k = side.w > 1.7 ? 2 : 1;
  for (let i = 0; i < k; i++) s += win(side, ((i + 0.5) * side.w) / k - 0.17, 0.4, 0.34, 0.42, { on: g() > 0.4 });
  s += awning(front, 0.06, front.w - 0.06, 1.3, 0.36, 0.2, look.awning);
  if (terrace) {
    const e = 0.06;
    s += box(x - e, y - e, h, x1 + e, y1 + e, h + 0.3, trim) + flat(rect(x + 0.08, y + 0.08, x1 - 0.08, y1 - 0.08), h + 0.24, S("#cfc3ae", 0.05));
    const board = wall("L", x - e, y - e, x1 + e, y1 + e, h);
    s += board.b(board.w / 2 - 0.46, 0.1, board.w / 2 + 0.46, 0.62, -0.05, 0.02, mix(look.awning, C.white, 0.05)) + badge(board, board.w / 2, 0.36, kind, 0.03);
    if (books) {
      s += box(x + 0.2, y + 0.2, h + 0.24, x + w * 0.62, y + 0.55, h + 0.38, C.wood);
      for (let i = 0; i < 4; i++) s += bush(x + 0.32 + i * 0.3, y + 0.38, { z: h + 0.38, sc: 0.62, tone: i % 2 }).s;
    } else s += iceCream(x + w * 0.45, y + d * 0.42, h + 0.26);
  } else {
    s += gable(x, y, x1, y1, h, 0.74, look.c) + badge(front, front.w / 2, h + 0.27, kind, 0.02);
    if (kind === "pao") s += chimney(x + w * 0.2, y + d * 0.42, h + 0.5);
  }
  const door0 = terrace ? P((x + x1) / 2, y1 + 0.35) : P(x1 + 0.35, (y + y1) / 2);
  const out: Piece[] = [{ b: [x - 0.05, y - 0.05, 0, x1 + 0.05, y1 + 0.05, h + 0.74], s, sh: shadow(rect(x, y, x1, y1), h + 0.4), pool: [...door0, 42, 22] }, ...lights(1, look.seed)];
  if (kind === "pao") out.push(...smoke(x + w * 0.2 + 0.12, y + d * 0.42 + 0.12, h + 1.06));
  if (kind === "maca") {
    ["#f7a13c", "#e2453c", "#8fbb58", "#f7d24c"].forEach((fruit, i) => {
      const [a, b] = [x1 + 0.12, y1 - 0.34 - i * 0.3];
      let q = box(a, b, 0, a + 0.25, b + 0.25, 0.2, "#c98f58");
      for (const [p, r] of [[0.07, 0.07], [0.17, 0.08], [0.08, 0.17], [0.18, 0.18]]) q += circle(...P(a + p, b + r, 0.23), 1.9, S(fruit, 0.05));
      out.push({ b: [a, b, 0, a + 0.25, b + 0.25, 0.25], s: q });
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Prédios                                                             */
/* ------------------------------------------------------------------ */

/** Prédio de cinco andares: de moradia, com sacadas, ou de escritórios, com faixas de vidro. */
export function tower(kind: "sacadas" | "vidro", x: number, y: number, w: number, d: number): Piece[] {
  const homes = kind === "sacadas";
  const [c, accent] = homes ? ["#fbe3cf", C.teal] : ["#d98468", C.navy];
  const floors = 5;
  const step = 0.92;
  const [x1, y1] = [x + w, y + d];
  const h = 0.18 + floors * step;
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  const g = rng(5);
  let s = box(x, y, 0, x1, y1, h, c, { top: false });
  s += L.q(0, 0, w, 0.95, mix(c, accent, 0.55)) + R.q(0, 0, d, 0.95, mix(c, accent, 0.55));
  const nl = Math.max(2, Math.round(w / 0.75));
  const nr = Math.max(2, Math.round(d / 0.75));
  // Térreo.
  s += door(L, w / 2 - 0.24, 0.48, 0.8, C.navy, { glassTop: true }) + win(L, 0.24, 0.36, 0.42, 0.42) + win(L, w - 0.66, 0.36, 0.42, 0.42);
  for (let j = 0; j < nr; j++) s += win(R, ((j + 0.5) * d) / nr - 0.18, 0.36, 0.36, 0.42, { on: g() > 0.4 });
  s += L.b(w / 2 - 0.42, 0.93, w / 2 + 0.42, 1.0, 0, 0.36, accent);
  for (let i = 1; i < floors; i++) {
    const z = 0.18 + i * step;
    s += L.b(0, z - 0.05, w + 0.02, z, 0, 0.04, C.white) + R.b(-0.02, z - 0.05, d, z, 0, 0.04, C.white);
    if (!homes) {
      for (const [m, n] of [[L, nl], [R, nr]] as [Wall, number][]) {
        for (let j = 0; j < n; j++) s += win(m, (j * m.w) / n + 0.1, z + 0.16, m.w / n - 0.2, 0.56, { on: g() > 0.4, sill: false, glass: "#7fb6d6" });
      }
      continue;
    }
    for (let j = 0; j < nl; j++) {
      const u = ((j + 0.5) * w) / nl;
      s += win(L, u - 0.2, z + 0.12, 0.4, 0.58, { on: g() > 0.4, sill: false });
      if (j % 2) continue;
      s += L.b(u - 0.32, z + 0.02, u + 0.32, z + 0.07, 0, 0.28, C.white) + L.q(u - 0.32, z + 0.07, u + 0.32, z + 0.32, accent, 0.28, ' opacity=".92"');
      s += poly([L.m(u + 0.32, z + 0.07, 0), L.m(u + 0.32, z + 0.07, 0.28), L.m(u + 0.32, z + 0.32, 0.28), L.m(u + 0.32, z + 0.32, 0)], S(accent, KR));
      if (g() > 0.45) s += circle(...L.m(u - 0.18, z + 0.38, 0.22), 2.3, T("#5b9f50")) + circle(...L.m(u - 0.08, z + 0.36, 0.22), 1.8, T("#86bf63"));
    }
    for (let j = 0; j < nr; j++) s += win(R, ((j + 0.5) * d) / nr - 0.17, z + 0.24, 0.34, 0.44, { on: g() > 0.45 });
  }
  const e = 0.06;
  const roof = h + 0.12;
  s += box(x - e, y - e, h, x1 + e, y1 + e, h + 0.16, C.white) + flat(rect(x + 0.06, y + 0.06, x1 - 0.06, y1 - 0.06), roof, S("#d3c6b2", 0.05));
  if (homes) {
    // Casa de máquinas e caixa-d'água.
    const [a, b] = [x + w * 0.66, y + d * 0.42];
    s += box(x + 0.25, y + 0.25, roof, x + 0.95, y + 0.95, h + 0.6, mix(c, C.white, 0.4));
    s += prism(circ(a, b, 0.3, 18), roof, h + 0.55, C.blue) + cone(circ(a, b, 0.32, 18), h + 0.55, [a, b, h + 0.7], mix(C.blue, "#ffffff", 0.3));
  } else {
    s += tree(x + 0.5, y + 0.5, { z: roof, sc: 0.62, tone: 1 }).s + bush(x + 1.1, y + 0.4, { z: roof, sc: 0.9 }).s + bush(x + 0.4, y + 1.2, { z: roof, sc: 0.9, tone: 1 }).s;
    s += parasol(x + w - 0.6, y + d - 0.6, { z: roof, c: C.yellow, r: 0.36, h: 0.7 });
  }
  return [{ b: [x - 0.08, y - 0.08, 0, x1 + 0.08, y1 + 0.08, h + 0.8], s, sh: shadow(rect(x, y, x1, y1), h * 0.8) }, ...lights(4, homes ? 2 : 6)];
}

type Flats = { accent: string; c?: string; floors?: number; text?: string; seed?: number; bare?: boolean };
/** Prédio com varandas de vidro de ponta a ponta. `text`: o letreiro em pé no terraço; `bare`: o terraço fica livre. */
export function flats(x: number, y: number, w: number, d: number, { accent, c: white = "#fffaf0", floors = 6, text, seed = 7, bare = false }: Flats): Piece[] {
  const step = 0.78;
  const [x1, y1] = [x + w, y + d];
  const h = 0.16 + floors * step;
  const L = wall("L", x, y, x1, y1);
  const right = wall("R", x, y, x1, y1);
  const g = rng(seed);
  let s = box(x, y, 0, x1, y1, h, white, { top: false });
  // Térreo envidraçado, com a marquise.
  for (let i = 0; i < 4; i++) s += win(L, 0.16 + i * ((w - 0.2) / 4), 0.1, (w - 0.2) / 4 - 0.12, 0.52, { frame: accent, sill: false, bars: 0 });
  s += door(L, w / 2 - 0.27, 0.54, 0.66, accent, { glassTop: true }) + L.b(w / 2 - 0.6, 0.72, w / 2 + 0.6, 0.8, 0, 0.5, accent);
  const n = Math.round(w / 0.8);
  const k = Math.round(d / 0.8);
  for (let i = 1; i < floors; i++) {
    const z = 0.16 + i * step;
    for (let j = 0; j < n; j++) s += win(L, (j * w) / n + 0.1, z + 0.08, w / n - 0.2, 0.52, { on: g() > 0.45, sill: false });
    s += L.b(0, z - 0.04, w, z + 0.02, 0, 0.3, white);
    for (let j = 0; j <= n; j++) s += L.b(Math.min((j * w) / n, w - 0.05), z + 0.02, Math.min((j * w) / n, w - 0.05) + 0.05, z + step - 0.06, 0, 0.14, white);
    s += L.q(0.02, z + 0.02, w - 0.02, z + 0.27, mix(accent, "#ffffff", 0.35), 0.3, ' opacity=".8"') + L.l([[0, z + 0.28], [w, z + 0.28]], white, 1.4, 0.3);
    for (let j = 0; j < k; j++) s += win(right, ((j + 0.5) * d) / k - 0.17, z + 0.14, 0.34, 0.44, { on: g() > 0.45, frame: accent });
  }
  for (let j = 0; j < k; j++) s += win(right, ((j + 0.5) * d) / k - 0.17, 0.3, 0.34, 0.42, { on: g() > 0.4, frame: accent });
  const e = 0.06;
  s += box(x - e, y - e, h, x1 + e, y1 + e, h + 0.18, accent, { topColor: white }) + flat(rect(x + 0.06, y + 0.06, x1 - 0.06, y1 - 0.06), h + 0.14, S("#d9cdb8", 0.05));
  const out = (q: string, top: number): Piece[] => [{ b: [x - 0.08, y - 0.08, 0, x1 + 0.08, y1 + 0.34, h + top], s: q, sh: shadow(rect(x, y, x1, y1), h * 0.8), pool: [...P(x + w / 2, y1 + 0.4), 54, 28] }, ...lights(4, seed + 1)];
  if (!text) return out(bare ? s : s + box(x + 0.25, y + 0.2, h + 0.14, x + 1.0, y + 0.8, h + 0.6, white), 0.6);
  const board = wall("L", x + w / 2 - 0.95, y1 - 0.34, x + w / 2 + 0.95, y1 - 0.24, h + 0.14);
  s += line([P(x + w / 2 - 0.7, y1 - 0.28, h + 0.14), P(x + w / 2 - 0.7, y1 - 0.28, h + 0.4)], S(C.metal), 1.4) + line([P(x + w / 2 + 0.7, y1 - 0.28, h + 0.14), P(x + w / 2 + 0.7, y1 - 0.28, h + 0.4)], S(C.metal), 1.4);
  s += board.q(0, 0.22, 1.9, 0.76, accent) + sign(board, text, 0.34, 0.3, { width: 1.9 });
  return out(s, 0.9);
}

/** Torre do relógio. Parada, marca dez para as duas; com a vila em movimento, a hora certa. */
export function clock(x: number, y: number): Piece[] {
  const w = 1.25;
  const h = 4.1;
  const plaster = "#fff1dc";
  const [x1, y1] = [x + w, y + w];
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  let s = box(x - 0.1, y - 0.1, 0, x1 + 0.1, y1 + 0.1, 0.24, C.stone) + box(x, y, 0.24, x1, y1, h, plaster, { top: false });
  const hands: Piece[] = [];
  for (const m of [L, R]) {
    const cu = w / 2;
    const cv = 3.25;
    s += m.q(0, 0.24, 0.12, h, C.coral) + m.q(w - 0.12, 0.24, w, h, C.coral);
    s += m.b(-0.04, 1.55, w + 0.04, 1.65, 0, 0.06, C.white) + m.b(-0.04, 2.55, w + 0.04, 2.65, 0, 0.06, C.white);
    s += win(m, cu - 0.15, 1.85, 0.3, 0.42, { a: 0.13 });
    s += isNight() ? lit(m, circ(cu, cv, 0.4), T(C.navy)) + lit(m, circ(cu, cv, 0.34), "#ffe9b8") : m.c(cu, cv, 0.4, C.navy) + m.c(cu, cv, 0.34, "#ffffff");
    for (let i = 0; i < 12; i++) {
      const [a, b] = [Math.sin((i * Math.PI) / 6), Math.cos((i * Math.PI) / 6)];
      s += m.l([[cu + 0.28 * a, cv + 0.28 * b], [cu + 0.32 * a, cv + 0.32 * b]], C.navy, 0.8);
    }
    // Cada ponteiro: a volta, a ponta, a cor e a espessura.
    for (const [ms, a, b, c, t] of [[4.32e7, -0.13, 0.16, C.navy, 1.7], [3.6e6, 0.2, 0.15, C.red, 1.3]] as const) {
      const center = m.m(cu, cv);
      hands.push({
        b: m.at(cu - 0.3, cv - 0.3, cu + 0.3, cv + 0.3), s: line([center, m.m(cu + a, cv + b)], S(c, m.k), t),
        view: around(...center, 12), move: spin(ms, center, m.side, (Math.atan2(a, b) * 180) / Math.PI, { clock: true }),
      });
    }
  }
  s += door(L, w / 2 - 0.2, 0.4, 0.95, C.teal, { a: 0.18 }) + box(x - 0.1, y - 0.1, h, x1 + 0.1, y1 + 0.1, h + 0.14, C.white);
  // Campanário aberto, com o sino.
  const z = h + 0.14;
  const [a0, b0, a1, b1] = [x + 0.16, y + 0.16, x1 - 0.16, y1 - 0.16];
  s += box(a0, b0, z, a1, b1, z + 0.66, plaster);
  for (const m of [wall("L", a0, b0, a1, b1, z), wall("R", a0, b0, a1, b1, z)]) {
    s += win(m, m.w / 2 - 0.17, 0.08, 0.34, 0.26, { a: 0.17, sill: false, bars: 0, glass: "#7d5a4a" }) + circle(...m.m(m.w / 2, 0.24), 2.6, S(C.yellow, m.k));
  }
  s += box(x + 0.08, y + 0.08, z + 0.66, x1 - 0.08, y1 - 0.08, z + 0.74, C.white);
  s += cone(rect(x + 0.02, y + 0.02, x1 - 0.02, y1 - 0.02), z + 0.74, [x + w / 2, y + w / 2, z + 1.85], C.tile);
  return [
    { b: [x - 0.12, y - 0.12, 0, x1 + 0.12, y1 + 0.12, z + 1.8], s, sh: shadow(rect(x, y, x1, y1), h) },
    ...hands, ...lights(1, 4), ...flag(x + w / 2, y + w / 2, z + 1.85),
  ];
}

/** Bandeirinha no alto de um mastro. */
export function flag(x: number, y: number, z: number, { h = 13, c = C.red, lag = 0 } = {}): Piece[] {
  const [tx, ty] = P(x, y, z);
  const b: Box = [x - 0.1, y - 0.1, z, x + 0.1, y + 0.1, z + 0.6];
  return [
    { b, s: line([[tx, ty], [tx, ty - h]], S(C.metal), 1.2), view: [tx - 2, ty - h - 2, tx + 2, ty + 1] },
    {
      b: [b[0] + 0.2, b[1] + 0.2, b[2], b[3] + 0.2, b[4] + 0.2, b[5]], view: [tx - 2, ty - h - 3, tx + 16, ty - h + 9],
      s: `<path d="M${f(tx)} ${f(ty - h)}q4 -2 8 0t6 0v6q-3 2 -6 0t-8 0Z" fill="${isNight() && c === C.red ? "#ff5a52" : T(c)}"/>`,
      move: loop(1900, (t) => {
        const a = Math.cos(2 * Math.PI * (t + lag)) - Math.cos(2 * Math.PI * lag);
        return { sx: 1 + a * 0.09, sy: 1 - a * 0.07 };
      }, { n: 12, pivot: [tx, ty - h + 1] }),
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Praça                                                               */
/* ------------------------------------------------------------------ */

export function coreto(x: number, y: number): Piece {
  const r = 1.08;
  const oct = (q: number) => circ(x, y, q, 8, Math.PI / 8);
  let s = prism(oct(r + 0.16), 0, 0.12, C.stone) + prism(oct(r), 0.12, 0.42, C.white, { topColor: "#e6cfa8" });
  // Degraus, virados para quem olha, e o desenho do piso.
  s += box(x + r * 0.62, y - 0.28, 0, x + r + 0.42, y + 0.28, 0.14, C.stone) + box(x + r * 0.62, y - 0.28, 0.14, x + r + 0.2, y + 0.28, 0.28, C.stone);
  s += flat(oct(r * 0.98), 0.42, T("#7a5a4a"), ' opacity=".3"') + flat(oct(r * 0.62), 0.42, S("#f3e2c2", 0.1), ' opacity=".55"');
  s += flat(oct(r * 0.3), 0.42, S(C.teal, 0.1), ' opacity=".55"');
  // Corrimão e colunas de trás; depois, os da frente. O lado dos degraus fica aberto.
  const ring = oct(r - 0.12);
  const post = ([a, b]: Pt) => prism(circ(a, b, 0.055, 8), 0.42, 1.55, C.white, { top: false });
  const rail = (a: Pt, b: Pt) => line([P(...a, 0.72), P(...b, 0.72)], S(C.teal), 1.5) + line([P(...a, 0.56), P(...b, 0.56)], S(C.teal), 0.9);
  const rails = { back: "", front: "" };
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % 8];
    const [mx, my] = [(a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - y];
    if (Math.abs(my) < 0.01 && mx > 0) return;
    rails[mx + my < 0 ? "back" : "front"] += rail(a, b);
  });
  const posts = [...ring].sort((a, b) => a[0] + a[1] - b[0] - b[1]).map(post);
  s += rails.back + posts.slice(0, 4).join("") + rails.front + posts.slice(4).join("");
  const light = mix(C.teal, "#ffffff", 0.22);
  s += prism(oct(r + 0.05), 1.55, 1.66, C.white) + cone(oct(r + 0.18), 1.64, [x, y, 2.42], C.teal, light);
  s += prism(oct(0.24), 2.22, 2.46, C.white) + cone(oct(0.32), 2.44, [x, y, 2.78], C.teal, light);
  const [tx, ty] = P(x, y, 2.78);
  s += line([[tx, ty], [tx, ty - 6]], S(C.metal), 1.2) + circle(tx, ty - 6.6, 1.7, S(C.yellow));
  return { b: [x - r - 0.1, y - r - 0.1, 0, x + r + 0.1, y + r + 0.1, 2.9], s, sh: shadow(oct(r + 0.1), 1.9) };
}

export function bench(x: number, y: number, axis: "x" | "y" = "x"): Piece {
  const X = axis === "x";
  const [w, d] = X ? [0.62, 0.22] : [0.22, 0.62];
  const legs: Pt[] = X ? [[0.06, 0.11], [0.56, 0.11]] : [[0.11, 0.06], [0.11, 0.56]];
  let s = legs.map(([a, b]) => line([P(x + a, y + b), P(x + a, y + b, 0.2)], S(C.metal), 1.3)).join("");
  s += X ? box(x, y - 0.02, 0.24, x + w, y + 0.03, 0.46, C.wood) : box(x - 0.02, y, 0.24, x + 0.03, y + d, 0.46, C.wood);
  s += box(x, y, 0.18, x + w, y + d, 0.24, C.wood);
  return { b: [x, y, 0, x + w, y + d, 0.46], s, sh: shadow(rect(x, y, x + w, y + d), 0.3) };
}

export function lamp(x: number, y: number): Piece {
  const h = 1.35;
  const [ax, ay] = P(x, y);
  const [bx, by] = P(x, y, h);
  let s = line([[ax, ay], [bx, by]], S(C.navy), 1.7) + ellipse(ax, ay, 2.4, 1.3, S(C.navy));
  s += isNight() ? circle(bx, by - 2.6, 3.3, "#ffe6a3") : circle(bx, by - 2.6, 3.3, S("#fff6d8", 0.1)) + circle(bx - 1, by - 3.6, 1.2, "#ffffff");
  s += `<path d="M${f(bx - 3.4)} ${f(by - 4.4)}Q${f(bx)} ${f(by - 8.4)} ${f(bx + 3.4)} ${f(by - 4.4)}Z" fill="${S(C.navy)}"/>`;
  return { b: [x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, h + 0.3], s, sh: shadow(circ(x, y, 0.03, 6), h * 0.7), glow: [bx, by - 2.6, 18.2], pool: [ax, ay, 30, 15] };
}

/** Lago com margem de areia, desenhado no chão. */
export function pond(cx: number, cy: number, r: number): string {
  const g = rng(8);
  const [p0, p1] = [g() * 6, g() * 6];
  const shore = (q: number, shift = 0) =>
    Array.from({ length: 40 }, (_, i): Pt => {
      const t = (i / 40) * 2 * Math.PI;
      const k = q * (1 + 0.1 * Math.sin(2 * t + p0) + 0.07 * Math.sin(3 * t + p1));
      return [cx + k * Math.cos(t) + shift, cy + k * Math.sin(t) + shift];
    });
  let s = flat(shore(r + 0.2), 0, S("#e4d3ad", 0.05)) + flat(shore(r + 0.02), 0, S("#4f9fbd")) + flat(shore(r - 0.02, 0.05), 0, S("#74c6dc", 0.05));
  for (const [a, b, l] of [[-0.4, -0.3, 0.7], [0.1, 0.25, 0.8], [-0.3, 0.45, 0.4], [0.35, -0.35, 0.4]]) {
    const [x, y] = P(cx + a * r, cy + b * r);
    s += `<path d="M${f(x - l * 11)} ${f(y)}q${f(l * 5.5)} -2.4 ${f(l * 11)} 0t${f(l * 11)} 0" fill="none" stroke="${T("#ffffff")}" stroke-width="1.2" stroke-linecap="round" opacity=".7"/>`;
  }
  return s;
}
/** `k`: -1 vira o pato para o outro lado. */
export function duck(x: number, y: number, k = 1, c = "#ffffff"): Piece {
  const [px, py] = P(x, y);
  let s = ellipse(px, py + 0.9, 5, 1.7, T("#3f8fae"), ' opacity=".5"');
  s += `<path d="M${f(px - 4.4 * k)} ${f(py - 1.6)}q${f(1.2 * k)} 3.2 ${f(4.8 * k)} 2.8t${f(3.6 * k)} -3.4z" fill="${T(c)}"/>` + circle(px + 3.1 * k, py - 4, 1.9, T(c));
  s += `<path d="M${f(px + 4.8 * k)} ${f(py - 4.4)}l${f(2.4 * k)} .8l${f(-2.4 * k)} .8z" fill="${T("#f0932b")}"/>` + circle(px + 3.6 * k, py - 4.5, 0.4, "#222222");
  const swim: Piece = { b: [x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, 0.2], s, view: [px - 8, py - 7, px + 8, py + 3.5] };
  return trot(swim, "x", 0.42 * k, 15 + (Math.abs(y * 7) % 5), [px, py]);
}

/* ------------------------------------------------------------------ */
/* Carros                                                              */
/* ------------------------------------------------------------------ */

/** Do comprimento, da largura e da altura do carro para a tela. */
type CarPoint = (l: number, a: number, z: number) => Pt;
type Axis = "x" | "y";

/** Perfil lateral do carro, por cima e da traseira à frente, esticado de a0 a a1 na largura. */
function extrude(axis: Axis, profile: Pt[], at: CarPoint, a0: number, a1: number, c: string, dir: number): string {
  const strips: [number, string][] = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const [l0, z0] = profile[i];
    const [l1, z1] = profile[i + 1];
    const q = Math.hypot(l1 - l0, z1 - z0) || 1;
    const nl = (-(z1 - z0) / q) * dir;
    const nz = (l1 - l0) / q;
    if (0.612 * nl + 0.5 * nz <= 0) continue;
    const up = Math.max(0, nz);
    const col = S(c, axis === "x" ? K(nl, 0, up) : K(0, nl, up));
    strips.push([(l0 + l1) * dir, poly([at(l0, a0, z0), at(l1, a0, z1), at(l1, a1, z1), at(l0, a1, z0)], col, seam(col))]);
  }
  strips.sort((p, q) => p[0] - q[0]);
  return strips.map((p) => p[1]).join("") + poly(profile.map(([l, z]) => at(l, a1, z)), S(c, axis === "x" ? KL : KR));
}
export function wheel(at: CarPoint, l: number, a: number, r: number, k: number): string {
  const disc = (q: number, n: number, o: number, c: string) => poly(circ(l, r, q, n).map(([p, z]) => at(p, a + o, z)), c);
  return disc(r, 16, 0, T("#2b2d3a")) + disc(r * 0.52, 12, 0.005, S("#e8e4dc", k)) + disc(r * 0.2, 8, 0.006, S("#8b8f9b", k));
}
/** De noite, a luz dos faróis no chão, à frente do carro. */
export function beam(at: CarPoint, front: number, a0: number, a1: number): { s: string; area: Pt[] } {
  if (!isNight()) return { s: "", area: [] };
  const far = (l: number, e: number): Pt[] => [at(front, a0 + 0.1, 0), at(front, a1 - 0.1, 0), at(front + l, a1 + e, 0), at(front + l, a0 - e, 0)];
  return { s: poly(far(1.5, 0.28), "#ffe9a8", ' opacity=".13"') + poly(far(0.9, 0.12), "#ffe9a8", ' opacity=".2"'), area: far(1.5, 0.28) };
}
/** O quadro de um carro: a caixa dele, a sombra e a luz dos faróis. */
function carView([x0, y0, z0, x1, y1, z1]: Box, light: Pt[]): [number, number, number, number] {
  const all = [P(x0, y1), P(x1, y0), P(x0, y0, z1), P(x1, y1, z0), ...light];
  const [xs, ys] = [all.map((q) => q[0]), all.map((q) => q[1])];
  return [Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 10, Math.max(...ys) + 4];
}
/** O arco do para-lama. */
const fender = (l: number, r: number) =>
  Array.from({ length: 11 }, (_, i): Pt => {
    const t = Math.PI * (1 - i / 10);
    return [l + r * Math.cos(t), 0.15 + r * Math.sin(t)];
  });
const carGlass = (c: string, k: number) => (isNight() ? "#5f78ab" : S(c, k));

/** Fusca. `dir`: 1 desce na tela; -1 sobe, e aí se vê a traseira. */
export function fusca(x: number, y: number, c: string, axis: Axis = "x", dir: 1 | -1 = 1): Piece {
  const len = 1.42;
  const w = 0.64;
  const X = axis === "x";
  const k = X ? KL : KR;
  const start = (X ? x : y) + (dir > 0 ? 0 : len);
  const a0 = X ? y : x;
  const a1 = a0 + w;
  const at: CarPoint = (l, a, z) => (X ? P(start + l * dir, a, z) : P(a, start + l * dir, z));
  const body: Pt[] = [[0.03, 0.12], [0.0, 0.22], [0.05, 0.34], [0.16, 0.44], [0.34, 0.5], [1.0, 0.46], [1.16, 0.44], [1.3, 0.37], [1.39, 0.26], [1.42, 0.16], [1.4, 0.12]];
  const cabin: Pt[] = [[0.2, 0.44], [0.3, 0.6], [0.46, 0.71], [0.64, 0.74], [0.82, 0.72], [0.93, 0.63], [1.04, 0.44]];
  const light = beam(at, len - 0.05, a0, a1);
  let s = light.s + extrude(axis, body, at, a0 + 0.03, a1 - 0.03, c, dir) + extrude(axis, cabin, at, a0 + 0.1, a1 - 0.09, c, dir);
  // Para-brisa ou vidro de trás, e os vidros do lado.
  const [hi, lo] = dir > 0 ? [[0.92, 0.635], [1.02, 0.475]] : [[0.31, 0.605], [0.215, 0.47]];
  s += poly([at(hi[0], a0 + 0.16, hi[1]), at(hi[0], a1 - 0.15, hi[1]), at(lo[0], a1 - 0.13, lo[1]), at(lo[0], a0 + 0.14, lo[1])], carGlass("#c6e8f3", -0.05));
  for (const pane of [[[0.33, 0.5], [0.4, 0.61], [0.5, 0.67], [0.59, 0.69], [0.59, 0.5]], [[0.64, 0.5], [0.64, 0.69], [0.8, 0.67], [0.88, 0.6], [0.95, 0.5]]]) {
    s += poly(pane.map(([l, z]) => at(l, a1 - 0.085, z)), carGlass("#bfe3f0", k));
  }
  for (const l of [0.31, 1.1]) s += poly(fender(l, 0.2).map(([p, z]) => at(p, a1 + 0.02, z)), S(mix(c, "#ffffff", 0.12), k)) + wheel(at, l, a1 + 0.025, 0.13, k);
  s += line([at(0.46, a1 - 0.02, 0.16), at(0.94, a1 - 0.02, 0.16)], S("#f1ede4", k), 1.5);
  s += line([at(0.62, a1 - 0.025, 0.2), at(0.62, a1 - 0.025, 0.46)], S(mix(c, "#000000", 0.28), k), 0.7);
  // Para-choque e faróis (ou lanternas).
  const end = dir > 0 ? len : 0;
  s += line([at(end, a0 + 0.06, 0.16), at(end, a1 - 0.04, 0.16)], S("#f1ede4"), 1.8);
  for (const a of [a0 + 0.14, a1 - 0.12]) {
    s += dir > 0 ? circle(...at(1.34, a, 0.33), 1.9, isNight() ? "#ffe9a8" : S("#fffbe8")) : circle(...at(0.04, a, 0.3), 1.3, isNight() ? "#ff6a5a" : "#d43a2f");
  }
  const base = X ? rect(x, y, x + len, y + w) : rect(x, y, x + w, y + len);
  const b: Box = [...base[0], 0, ...base[2], 0.74];
  return { b, s, sh: shadow(base, 0.42), view: carView(b, light.area) };
}

/** Kombi vermelha e branca, com sacas de café no bagageiro. */
export function kombi(x: number, y: number): Piece {
  const len = 1.86;
  const w = 0.74;
  const c = C.red;
  const y1 = y + w;
  const at: CarPoint = (l, a, z) => P(x + l, a, z);
  const low: Pt[] = [[0.03, 0.14], [0.0, 0.24], [0.0, 0.5], [1.86, 0.5], [1.87, 0.3], [1.83, 0.14]];
  const up: Pt[] = [[0.02, 0.5], [0.05, 0.86], [0.13, 0.95], [0.3, 0.98], [1.52, 0.98], [1.66, 0.94], [1.75, 0.84], [1.84, 0.5]];
  const light = beam(at, len, y, y1);
  let s = light.s + extrude("x", low, at, y, y1, c, 1) + extrude("x", up, at, y + 0.03, y1 - 0.02, C.white, 1);
  for (const [p, q] of [[0.08, w / 2 - 0.02], [w / 2 + 0.02, w - 0.07]]) {
    s += poly([at(1.73, y + p, 0.83), at(1.73, y + q, 0.83), at(1.815, y + q, 0.56), at(1.815, y + p, 0.56)], carGlass("#c6e8f3", -0.05));
  }
  for (const [p, q, foot] of [[0.14, 0.5, 0.5], [0.56, 0.92, 0.92], [0.98, 1.3, 1.3], [1.36, 1.66, 1.72]]) {
    s += poly([[p, 0.58], [foot, 0.58], [q, 0.84], [p, 0.84]].map(([l, z]) => at(l, y1 - 0.015, z)), carGlass("#bfe3f0", KL));
  }
  const seamC = S(mix(c, "#000000", 0.3), KL);
  s += line([at(0, y1 + 0.002, 0.5), at(len, y1 + 0.002, 0.5)], S("#ffffff", KL), 1.4);
  s += line([at(1.33, y1, 0.16), at(1.33, y1, 0.9)], seamC, 0.6) + line([at(0.95, y1, 0.16), at(0.95, y1, 0.5)], seamC, 0.6);
  for (const l of [0.36, 1.46]) s += poly(fender(l, 0.19).map(([p, z]) => at(p, y1 + 0.004, z)), S(mix(c, "#000000", 0.2), KL)) + wheel(at, l, y1 + 0.01, 0.145, KL);
  s += line([at(1.865, y + 0.04, 0.18), at(1.865, y1 - 0.02, 0.18)], S("#f1ede4"), 2);
  for (const a of [y + 0.14, y1 - 0.14]) s += circle(...at(1.865, a, 0.33), 2.2, S("#f1ede4")) + circle(...at(1.865, a, 0.33), 1.6, isNight() ? "#ffe9a8" : "#fffbe8");
  s += line([at(0.25, y1 - 0.08, 1.02), at(1.5, y1 - 0.08, 1.02)], S(C.woodD), 1.2);
  for (const [l, a] of [[0.5, 0.2], [0.95, 0.2], [1.35, 0.22], [0.5, 0.5], [0.95, 0.5], [1.35, 0.5]]) {
    const [px, py] = at(l, y + a, 1.08);
    s += ellipse(px, py, 5.6, 4, S("#c79a63", -0.12)) + ellipse(px - 0.8, py - 0.9, 4.6, 2.9, S("#d9b27c", 0.05));
  }
  const b: Box = [x, y, 0, x + len, y1, 1.2];
  return { b, s, sh: shadow(rect(x, y, x + len, y1), 0.7), view: carView(b, light.area) };
}

/* ------------------------------------------------------------------ */
/* Gente e miudezas                                                    */
/* ------------------------------------------------------------------ */

type Look = { z?: number; c: string; skin: string; hair?: string; legs?: string; apron?: boolean };
export function person(x: number, y: number, { z = 0, c, skin, hair = "#3b2620", legs = C.navy, apron = false }: Look): Piece {
  const sc = 1.3;
  const [px, py] = P(x, y, z);
  const q = (a: number, b: number) => `${f(px + a * sc)} ${f(py + b * sc)}`;
  let s = line([[px - 1.2 * sc, py], [px - 1.1 * sc, py - 5 * sc]], T(legs), 1.7 * sc);
  s += line([[px + 1.3 * sc, py + 0.3], [px + 1.1 * sc, py - 5 * sc]], T(mix(legs, "#000000", 0.2)), 1.7 * sc);
  s += `<path d="M${q(-2.6, -4.6)}L${q(-2.2, -9.4)}Q${q(0, -11.4)} ${q(2.2, -9.4)}L${q(2.6, -4.6)}Q${q(0, -3.6)} ${q(-2.6, -4.6)}Z" fill="${T(c)}"/>`;
  s += `<path d="M${q(0.6, -4.1)}L${q(0.8, -10.3)}Q${q(1.7, -10)} ${q(2.2, -9.4)}L${q(2.6, -4.6)}Q${q(1.8, -4.1)} ${q(0.6, -4.1)}Z" fill="${T(mix(c, "#33205a", 0.24))}"/>`;
  if (apron) s += `<path d="M${q(-1.5, -4.2)}L${q(-1.2, -8.6)}L${q(1, -8.6)}L${q(1.3, -4)}Z" fill="${T("#ffffff")}"/>`;
  s += circle(px, py - 12.6 * sc, 2.5 * sc, T(skin));
  s += `<path d="M${q(-2.6, -12.6)}A${f(2.6 * sc)} ${f(2.6 * sc)} 0 0 1 ${q(2.6, -12.8)}Q${q(0.6, -14)} ${q(-2.6, -12.6)}Z" fill="${T(hair)}"/>`;
  return { b: [x - 0.1, y - 0.1, z, x + 0.1, y + 0.1, z + 0.55 * sc], s, sh: blobShadow(x, y, 0.11, 0.2), view: [px - 7, py - 21, px + 10, py + 5] };
}

/** Vira-lata caramelo. Passeia `far` passos ao longo de x. */
export function dog(x: number, y: number, far = 1.2): Piece {
  const [px, py] = P(x, y);
  const k = Math.sign(far);
  const [fur, dark] = [T("#d2954f"), T("#a76c36")];
  const leg = (a: number, c: string) => line([[px + a * k, py - 0.2], [px + a * k, py - 4]], c, 1.3);
  let s = leg(-2.6, dark) + leg(3, dark) + leg(-3.8, fur) + leg(2, fur);
  s += line([[px - 4 * k, py - 5.6], [px - 6.6 * k, py - 8.4]], fur, 1.4) + ellipse(px - 0.4 * k, py - 5, 4.6, 2.3, fur);
  s += circle(px + 4.3 * k, py - 7.8, 2.2, fur) + ellipse(px + 6.2 * k, py - 7.2, 1.5, 1, T("#e2b47b")) + circle(px + 7.3 * k, py - 7.5, 0.55, "#2a1a18");
  s += `<path d="M${f(px + 2.6 * k)} ${f(py - 9.2)}l${f(1.9 * k)} -.9l${f(-1.3 * k)} 3.4z" fill="${dark}"/>` + circle(px + 4.9 * k, py - 8.3, 0.4, "#2a1a18");
  const b: Box = [x - 0.14, y - 0.06, 0, x + 0.14, y + 0.06, 0.35];
  return trot({ b, s, sh: ellipse(px + 2, py, 6, 2, "#17324a"), view: [px - 9, py - 12, px + 10, py + 3] }, "x", far, 9 + Math.abs(far) * 2.4, [px, py], { beat: "hop" });
}

/** Terreno à espera: cordinha, estacas e a placa de "em breve". */
export function lot(x0: number, y0: number, x1: number, y1: number): Piece[] {
  const [a0, b0, a1, b1] = [x0 + 0.12, y0 + 0.12, x1 - 0.12, y1 - 0.12];
  const rope = rr(a0, b0, a1, b1, 0.1, 2).map(([a, b]) => P(a, b));
  const ground =
    flat(rr(x0, y0, x1, y1, 0.18), 0, S("#c9b27a", 0.05), ' opacity=".55"') +
    `<polygon points="${pts(rope)}" fill="none" stroke="${T("#ffffff")}" stroke-width="1.5" stroke-dasharray="5 4" stroke-linecap="round" opacity=".9"/>`;
  const stakes = rect(a0, b0, a1, b1).map(([a, b]): Piece => ({
    b: [a - 0.04, b - 0.04, 0, a + 0.04, b + 0.04, 0.3],
    s: box(a - 0.035, b - 0.035, 0, a + 0.035, b + 0.035, 0.26, C.wood) + box(a - 0.036, b - 0.036, 0.19, a + 0.036, b + 0.036, 0.262, C.red),
  }));
  const [a, b] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const w = wall("L", a - 0.32, b - 0.03, a + 0.32, b + 0.03, 0.34);
  let s = line([P(a - 0.2, b), P(a - 0.2, b, 0.4)], S(C.woodD), 1.6) + line([P(a + 0.2, b), P(a + 0.2, b, 0.4)], S(C.woodD), 1.6);
  s += box(a - 0.32, b - 0.03, 0.34, a + 0.32, b + 0.03, 0.78, C.white) + w.q(0.05, 0.05, 0.59, 0.39, C.yellow);
  // Na placa, uma casinha.
  s += w.q(0.2, 0.09, 0.44, 0.22, C.white) + w.p([[0.15, 0.21], [0.49, 0.21], [0.32, 0.35]], C.red) + w.q(0.285, 0.09, 0.355, 0.17, C.navy);
  const sign: Piece = { b: [a - 0.32, b - 0.05, 0, a + 0.32, b + 0.05, 0.8], s, g: ground, sh: shadow(rect(a - 0.3, b - 0.03, a + 0.3, b + 0.03), 0.5) };
  return [...stakes, sign];
}

/** Cerca branca ao longo de x. */
export function fence(x0: number, x1: number, y: number): Piece {
  const n = Math.round((x1 - x0) / 0.2);
  let s = line([P(x0, y, 0.12), P(x1, y, 0.12)], S(C.white, -0.1), 1.2) + line([P(x0, y, 0.24), P(x1, y, 0.24)], S(C.white, -0.05), 1.2);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    s += line([P(x, y), P(x, y, 0.32)], S(C.white), 2);
  }
  return { b: [x0 - 0.03, y - 0.03, 0, x1 + 0.03, y + 0.03, 0.35], s };
}

export function bike(x: number, y: number): Piece {
  const at = (a: number, h: number) => P(x + a, y, h);
  const ring = (a: number) => `<polygon points="${pts(circ(a, 0.15, 0.14, 14).map(([p, q]) => at(p, q)))}" fill="none" stroke="${T("#2b2d3a")}" stroke-width="1.2"/>`;
  let s = ring(0.14) + ring(0.58);
  s += line([at(0.14, 0.15), at(0.26, 0.34), at(0.5, 0.34), at(0.34, 0.15), at(0.14, 0.15)], S(C.red), 1.3) + line([at(0.34, 0.15), at(0.25, 0.38)], S(C.red), 1.3);
  s += line([at(0.58, 0.15), at(0.49, 0.42), at(0.54, 0.44)], S(C.navy), 1.2) + line([at(0.2, 0.39), at(0.3, 0.39)], S(C.navy), 1.8);
  return { b: [x, y - 0.05, 0, x + 0.72, y + 0.05, 0.42], s };
}

/** Balão listrado no céu, atrás de tudo, num ponto da tela. */
export function balloon(px: number, py: number): Piece {
  const sc = 0.85;
  const q = (a: number, b: number) => `${f(px + a * sc)} ${f(py + b * sc)}`;
  const gore = (a: number, b: number, c: string) =>
    `<path d="M${q(0, -40)}C${q(a * 1.22, -36)} ${q(a * 1.4, -10)} ${q(a, 8)}Q${q(a * 0.5, 20)} ${q(a * 0.3, 28)}L${q(b * 0.3, 28)}Q${q(b * 0.5, 20)} ${q(b, 8)}C${q(b * 1.4, -10)} ${q(b * 1.22, -36)} ${q(0, -40)}Z" fill="${T(c)}"/>`;
  const rope = (a: number, b: number, w: number): string => line([[px + a * sc, py + 31 * sc], [px + b * sc, py + 42 * sc]], T(C.navy), w);
  const cream = "#fff6e4";
  let s = `<path d="M${q(0, -40)}C${q(27, -40)} ${q(34, -14)} ${q(22, 6)}C${q(16, 16)} ${q(9, 22)} ${q(7, 28)}L${q(-7, 28)}C${q(-9, 22)} ${q(-16, 16)} ${q(-22, 6)}C${q(-34, -14)} ${q(-27, -40)} ${q(0, -40)}Z" fill="${T(cream)}"/>`;
  s += gore(-22, -13, C.red) + gore(-4.6, 4.6, C.red) + gore(13, 22, mix(C.red, "#33205a", 0.18)) + gore(4.6, 13, mix(cream, "#33205a", 0.12));
  s += `<path d="M${q(-7, 28)}L${q(7, 28)}L${q(6, 31)}L${q(-6, 31)}Z" fill="${T(C.navy)}"/>` + rope(-6, -4.6, 0.9) + rope(6, 4.6, 0.9) + rope(0, 0, 0.7);
  s += `<path d="M${q(-5.4, 42)}L${q(5.4, 42)}L${q(4.6, 50)}Q${q(0, 51.6)} ${q(-4.6, 50)}Z" fill="${T(C.wood)}"/>`;
  s += `<path d="M${q(-5.4, 42)}L${q(5.4, 42)}L${q(5.2, 44)}L${q(-5.2, 44)}Z" fill="${T(C.woodD)}"/>`;
  return {
    b: inSky(px, py), s, view: [px - 27, py - 36, px + 27, py + 46],
    move: loop(52000, (t) => ({ x: 62 * Math.sin(2 * Math.PI * t), y: -9 * Math.sin(4 * Math.PI * t) }), { n: 40 }),
  };
}
/** Lá no fundo do mundo, num lugar que cai no mesmo ponto da tela. */
export function inSky(px: number, py: number): Box {
  const d = px / U / 2;
  const z = -(py + 20 * U) / P(0, 0, -1)[1];
  return [d - 20.6, -d - 20.6, z - 1.5, d - 19.4, -d - 19.4, z + 1.2];
}
