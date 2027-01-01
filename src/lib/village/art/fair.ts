/** O parque de diversões: de dia tudo gira; de noite tudo acende. */
import type { ThemeStep } from "../steps";
import {
  type Box, type Piece, type Pt,
  P, S, T,
  blobShadow, box, circ, circle, cone, ellipse, f, flat, isNight, line, mix, poly, prism, rect, rng, shadow, wall,
} from "./engine";
import { type Add, type Area, type Land, G, curve, dirt, footbridge, ground, island, joints, meadow, rails } from "./land";
import { drive, loop, spin, trot, walk, type Frame } from "./life";
import { C, LIT, around, balloon, bench, bulb, bulbs, bush, dog, flag, flowers, inSky, ipe, lamp, lot, person, sign, tree } from "./pieces";

const AREA: Area = [0.8, 0.8, 15.2, 15.2];
const VIEW: Land["view"] = [-420, -110, 840, 560];
const TAU = 2 * Math.PI;
type P3 = [number, number, number];
const at3 = ([x, y, z]: P3) => P(x, y, z);

const LOOKS = [
  { tent: ["#dc2626", "#fff3dc"], rim: "#2f9e93", track: "#e8503c", roof: ["#e8503c", "#ffe3a8"], cups: "#6f4bb0" },
  { tent: ["#2f6db0", "#fff3dc"], rim: "#e0518d", track: "#2f6db0", roof: ["#2f9e93", "#fff3dc"], cups: "#e8893c" },
  { tent: ["#8a4fb0", "#ffe3a8"], rim: "#e8893c", track: "#2f9e93", roof: ["#e0518d", "#fff3dc"], cups: "#2f6db0" },
  { tent: ["#2f9e93", "#fff3dc"], rim: "#dc2626", track: "#8a4fb0", roof: ["#2f6db0", "#ffe3a8"], cups: "#dc2626" },
];
type Look = (typeof LOOKS)[number];

/* ------------------------------------------------------------------ */
/* Luzes                                                               */
/* ------------------------------------------------------------------ */

/** Fio de lâmpadas entre dois postes. */
function garland(a: P3, b: P3, sag = 0.34): Piece[] {
  const [p, q] = [at3(a), at3(b)];
  const at = (t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + sag * 29 * 4 * t * (1 - t)];
  const n = Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 9);
  const low = Math.min(a[2], b[2]) - sag;
  const size: Box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), low, Math.max(a[0], b[0]) + 0.04, Math.max(a[1], b[1]) + 0.04, Math.max(a[2], b[2])];
  const wire = line(Array.from({ length: 13 }, (_, i) => at(i / 12)), S(C.navy, 0.25), 0.8);
  return [{ b: size, s: wire }, ...bulbs(Array.from({ length: n - 1 }, (_, i): Pt => [at((i + 1) / n)[0], at((i + 1) / n)[1] + 1.6]), size)];
}
/** Poste listrado de parque, com uma bola na ponta. */
function pole(x: number, y: number, h: number, c: string): Piece {
  const [px, py] = P(x, y);
  const top = P(x, y, h)[1];
  let s = line([[px, py], [px, top]], S("#fff3dc"), 2.6);
  for (let v = py - 3; v > top + 3; v -= 7) s += line([[px - 1.1, v], [px + 1.1, v - 2.4]], S(c), 2);
  return { b: [x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, h + 0.1], s: s + circle(px, top - 1.4, 2.6, isNight() ? "#ffe7b0" : S(C.yellow)), sh: shadow(circ(x, y, 0.05, 6), h * 0.8), glow: [px, top - 1.4, 13] };
}
/** Fogos no céu, com a vila em movimento, à noite. */
function fireworks(): Piece[] {
  if (!isNight()) return [];
  return [[-250, -30, "#ffb35e", 0], [215, -52, "#8fd6ff", 0.33], [-120, -66, "#ff8fb0", 0.66]].map(([x, y, c, from]: [number, number, string, number]): Piece => {
    const ray = (i: number, n: number, r0: number, r1: number, w: number) => {
      const a = (i / n) * TAU;
      return line([[x + r0 * Math.cos(a), y + r0 * Math.sin(a)], [x + r1 * Math.cos(a), y + r1 * Math.sin(a)]], i % 2 ? c : "#fff3d0", w) + circle(x + r1 * Math.cos(a), y + r1 * Math.sin(a), 1.1, "#ffffff");
    };
    const s = Array.from({ length: 14 }, (_, i) => ray(i, 14, 13, 30, 1.5)).join("") + Array.from({ length: 8 }, (_, i) => ray(i, 8, 5, 14, 1.3)).join("");
    return {
      b: inSky(x, y), only: "life", s, view: around(x, y, 34),
      move: { ms: 9600, from, pivot: [x, y], frames: [{ at: 0, sx: 0.05, sy: 0.05, o: 0 }, { at: 0.015, sx: 0.2, sy: 0.2, o: 1 }, { at: 0.07, sx: 0.85, sy: 0.85, o: 1 }, { at: 0.15, y: 5, sx: 1.05, sy: 1.05, o: 0 }, { at: 1, sx: 1.05, sy: 1.05, o: 0 }] },
    };
  });
}

/* ------------------------------------------------------------------ */
/* Chão                                                                */
/* ------------------------------------------------------------------ */

const PATH = "#efd9b4";
/** O lago, de borda mole. */
const LAKE: Pt[] = [[9.9, 11.6], [10.6, 10.4], [12, 9.95], [13.3, 10.5], [13.9, 11.8], [13.3, 13.1], [11.9, 13.6], [10.5, 13]];
const lakeAt = (k: number): Pt[] => curve([...LAKE, LAKE[0]].map(([x, y]): Pt => [11.9 + (x - 11.9) * k, 11.75 + (y - 11.75) * k]));

function parkGround(area: Area): string {
  const way = (points: Pt[], w: number, seed: number) => dirt(points, w, seed, PATH);
  let s = island(area, 22);
  s += meadow([1, 1, 15, 15], 92, 17, [[6, 6, 10.2, 10.2], [9.6, 9.7, 14.2, 13.9], [1.9, 11.4, 5.4, 15], [4.4, 13.9, 15, 15]]);
  s += way([[1.0, 15.0], [2.1, 14.35], [3.0, 13.3], [3.3, 12.2], [4.6, 11.0], [6.4, 9.6], [8, 8]], 1.15, 3) + way([[8, 8], [10.2, 6.9], [12.4, 6.2], [14, 5.8], [14.65, 4.6], [14.7, 2.6], [15, 1]], 0.95, 8);
  s += way([[8, 8], [6.8, 6.6], [5.2, 5.6], [4.4, 4.6]], 0.95, 5) + way([[8, 8], [8.4, 10.4], [8.3, 12.4], [8.5, 13.8]], 0.9, 11);
  s += flat(circ(8, 8, 2.35, 40), 0, S(G.walkD, 0.08)) + flat(circ(8, 8, 2.25, 40), 0, S("#f7e6c6", 0.08));
  const rays = Array.from({ length: 24 }, (_, i): [Pt, Pt] => {
    const at = (r: number): Pt => [8 + r * Math.cos((i / 24) * TAU), 8 + r * Math.sin((i / 24) * TAU)];
    return [at(1.3), at(2.25)];
  });
  return s + joints(rays, T("#d9bf93"), 0.9) + poly(circ(8, 8, 1.78, 40).map(([x, y]) => P(x, y)), "none", ` stroke="${T("#d9bf93")}" stroke-width=".9"`);
}
function lake(): string {
  const ripple = (x: number, y: number) => {
    const [px, py] = P(x, y);
    return `<path d="M${f(px - 7)} ${f(py)}q3.5 -2 7 0t7 0" fill="none" stroke="${T("#ffffff")}" stroke-width="1" stroke-linecap="round" opacity=".7"/>`;
  };
  const pad = (x: number, y: number) => ellipse(...P(x, y), 4.2, 2.1, T("#5fa35a")) + ellipse(...P(x - 0.02, y - 0.03), 3.2, 1.5, T("#86c273"));
  return (
    flat(lakeAt(1.07), 0, S("#d9c39a", 0.06)) + flat(lakeAt(1), 0, S("#3f9fbe")) + flat(lakeAt(0.965).map(([x, y]): Pt => [x + 0.03, y + 0.05]), 0, S("#62bfd6", 0.05)) + flat(lakeAt(0.6), 0, S("#7fd0e0", 0.05)) +
    ripple(11.2, 11.2) + ripple(12.6, 12.5) + ripple(12.9, 11.2) + ripple(11, 12.5) + pad(10.5, 11.9) + pad(10.75, 12.25) + pad(13.2, 12.6) + circle(...P(10.72, 12.2), 1.4, T("#ffb3c7"))
  );
}

/* ------------------------------------------------------------------ */
/* Entrada, pipoca e balões                                            */
/* ------------------------------------------------------------------ */

/** Portal com o letreiro e a bilheteria ao lado. */
function gate(look: Look): Piece[] {
  const [x0, x1, y] = [2.05, 4.35, 13.15];
  const column = (x: number): Piece => {
    let s = box(x - 0.17, y - 0.17, 0, x + 0.17, y + 0.17, 0.2, "#fff3dc") + box(x - 0.12, y - 0.12, 0.2, x + 0.12, y + 0.12, 1.72, look.tent[0]);
    const m = wall("L", x - 0.12, y - 0.12, x + 0.12, y + 0.12);
    for (let v = 0.3; v < 1.6; v += 0.3) s += m.p([[0, v], [0.24, v + 0.16], [0.24, v + 0.28], [0, v + 0.12]], "#fff3dc");
    return { b: [x - 0.17, y - 0.17, 0, x + 0.17, y + 0.17, 1.72], s, sh: shadow(rect(x - 0.12, y - 0.12, x + 0.12, y + 0.12), 1.7) };
  };
  // O letreiro em arco, por cima das colunas.
  const m = wall("L", x0 - 0.25, y - 0.1, x1 + 0.25, y + 0.1);
  const arch = (k: number, lift: number): Pt[] => Array.from({ length: 17 }, (_, i): Pt => [k + (i / 16) * (m.w - 2 * k), 2.24 + lift + 0.34 * Math.sin((i / 16) * Math.PI)]);
  const board: Pt[] = [[0, 1.72], ...arch(0, 0), [m.w, 1.72]];
  let s = poly([...board.map(([u, v]) => m.m(u, v, -0.2)), ...[...board].reverse().map(([u, v]) => m.m(u, v))], S(C.yellow, -0.3)) + m.p(board, look.tent[0]) + m.p([[0.1, 1.82], ...arch(0.1, -0.1), [m.w - 0.1, 1.82]], mix(look.tent[0], "#1d1230", 0.25));
  s += sign(m, "PARQUE", 1.95, 0.3, { width: 1.9, c: "#fff3dc", night: "#ffe08a" });
  const star = m.m(m.w / 2, 2.86);
  s += `<path d="M${Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU - Math.PI / 2; const r = i % 2 ? 3.4 : 7.6; return `${f(star[0] + r * Math.cos(a))} ${f(star[1] + r * Math.sin(a))}`; }).join("L")}Z" fill="${isNight() ? "#ffe08a" : S(C.yellow)}"/>`;
  const span: Box = [x0 - 0.25, y - 0.12, 1.72, x1 + 0.25, y + 0.12, 2.9];
  const row = [...Array.from({ length: 15 }, (_, i): Pt => m.m(0.05 + (i / 14) * (m.w - 0.1), 1.77, 0.01)), ...arch(0.05, -0.05).map(([u, v]) => m.m(u, v, 0.01))];
  return [column(x0), column(x1), { b: span, s, glow: [...m.m(m.w / 2, 2.1), 60] }, ...bulbs(row, [span[0], y + 0.13, 1.72, span[3], y + 0.14, 2.9], { r: 1.15, colors: ["#ffe08a", "#ffffff"], ms: 900 })];
}
/** Bilheteria redonda, com telhado de lona listrada. */
function booth(x: number, y: number, look: Look): Piece {
  let s = prism(circ(x, y, 0.56, 8, Math.PI / 8), 0, 1.0, "#fff3dc") + prism(circ(x, y, 0.58, 8, Math.PI / 8), 0, 0.22, look.tent[0]);
  const m = wall("L", x - 0.56, y - 0.52, x + 0.56, y + 0.52);
  s += m.q(0.36, 0.38, 0.76, 0.8, isNight() ? LIT : "#5b4a5f", 0.01) + person(x - 0.05, y + 0.3, { z: 0.26, c: C.yellow, skin: "#c98d68", hair: "#2a1a18" }).s + m.b(0.32, 0.33, 0.8, 0.39, 0, 0.14, C.wood) + m.q(0.34, 0.12, 0.78, 0.33, "#fff3dc", 0.02);
  s += cone(circ(x, y, 0.72, 16), 1.0, [x, y, 1.62], look.tent[0], look.tent[1]) + circle(...P(x, y, 1.66), 2.2, S(C.yellow));
  return { b: [x - 0.6, y - 0.6, 0, x + 0.6, y + 0.6, 1.66], s, sh: shadow(circ(x, y, 0.56, 8), 1), pool: [...P(x + 0.2, y + 0.7), 34, 17] };
}
/** Carrinho de pipoca. */
function popcorn(x: number, y: number): Piece {
  const [x1, y1] = [x + 0.72, y + 0.46];
  const at = (a: number, b: number, z: number) => P(x + a, y + b, z);
  let s = circle(...at(0.14, 0.46, 0.13), 4, S(C.navy)) + circle(...at(0.58, 0.46, 0.13), 4, S(C.navy)) + circle(...at(0.14, 0.46, 0.13), 1.5, S("#fff3dc")) + circle(...at(0.58, 0.46, 0.13), 1.5, S("#fff3dc"));
  s += box(x, y, 0.2, x1, y1, 0.56, C.red) + wall("L", x, y, x1, y1, 0.2).q(0.06, 0.07, 0.66, 0.26, "#fff3dc");
  const glass = (c: string, o: string) => poly([at(0, 0.46, 0.56), at(0.72, 0.46, 0.56), at(0.72, 0.46, 0.98), at(0, 0.46, 0.98)], c, o) + poly([at(0.72, 0.46, 0.56), at(0.72, 0, 0.56), at(0.72, 0, 0.98), at(0.72, 0.46, 0.98)], c, o);
  s += glass(isNight() ? LIT : "#fff8e6", ' opacity=".85"');
  const g = rng(4);
  for (let i = 0; i < 26; i++) s += circle(...at(0.04 + g() * 0.66, 0.44, 0.59 + g() * 0.2), 1.5, isNight() ? "#fff3c8" : g() > 0.4 ? "#fffdf2" : "#ffe08a");
  s += [[0, 0.46], [0.72, 0.46], [0.72, 0]].map(([a, b]) => line([at(a, b, 0.5), at(a, b, 1)], S(C.red), 1.2)).join("");
  s += box(x - 0.06, y - 0.06, 0.98, x1 + 0.06, y1 + 0.06, 1.06, C.red) + cone(rect(x - 0.04, y - 0.04, x1 + 0.04, y1 + 0.04), 1.06, [x + 0.36, y + 0.23, 1.38], "#fff3dc");
  return { b: [x - 0.06, y - 0.06, 0, x1 + 0.06, y1 + 0.1, 1.4], s, sh: shadow(rect(x, y, x1, y1), 1), pool: [...P(x + 0.4, y + 0.7), 28, 14] };
}
/** Vendedor com um cacho de balões. */
function balloons(x: number, y: number): Piece[] {
  const [hx, hy] = P(x + 0.1, y + 0.1, 0.42);
  const list: [number, number, string][] = [[-10, -34, "#f2647c"], [9, -36, "#6fc7d9"], [0, -43, "#f7c948"], [-15, -45, "#8a4fb0"], [15, -46, "#f0932b"], [-5, -54, "#2f9e93"], [8, -55, "#e2453c"]];
  const s = list.map(([dx, dy]) => line([[hx, hy], [hx + dx, hy + dy + 6]], T("#8b7f86"), 0.5)).join("") + list.map(([dx, dy, c]) => ellipse(hx + dx, hy + dy, 5.4, 6.6, T(c)) + ellipse(hx + dx - 1.7, hy + dy - 2.2, 1.4, 2, T("#ffffff"), ' opacity=".55"') + circle(hx + dx, hy + dy + 7, 0.9, T(c))).join("");
  return [
    person(x, y, { c: C.mint, skin: "#9b6a4c", hair: "#dc2626" }),
    { b: [x + 0.11, y + 0.11, 0.4, x + 0.2, y + 0.2, 2.3], s, view: [hx - 22, hy - 63, hx + 22, hy + 2], move: { ms: 2600, swing: true, soft: true, from: 0.5, pivot: [hx, hy], frames: [{ at: 0, turn: -5 }, { at: 1, turn: 5 }] } },
  ];
}

/* ------------------------------------------------------------------ */
/* Brinquedos redondos                                                 */
/* ------------------------------------------------------------------ */

/**
 * Gente, cavalo ou xícara que dá voltas em torno de um ponto: passa por trás do
 * miolo e depois pela frente. `k`: em que parte da volta ela foi desenhada.
 */
function orbit(make: (x: number, y: number) => { s: string; view: [number, number, number, number]; pivot: Pt }, cx: number, cy: number, r: number, k: number, ms: number, extra: (t: number) => Omit<Frame, "at">, z: Pt): Piece {
  // A volta começa no canto direito da tela: a primeira metade é a da frente.
  const spot = (t: number): Pt => [cx + r * Math.cos(t * TAU - Math.PI / 4), cy + r * Math.sin(t * TAU - Math.PI / 4)];
  const home = P(...spot(k));
  const { s, view, pivot } = make(...spot(k));
  const near: Box = [cx + 0.36, cy + 0.36, z[0], cx + r, cy + r, z[1]];
  const far: Box = [cx - r, cy - r, z[0], cx - 0.36, cy - 0.36, z[1]];
  const rest = extra(k);
  return {
    b: k < 0.5 ? near : far, s, view,
    move: loop(ms, (t) => {
      const [px, py] = P(...spot(t));
      const e = extra(t);
      return { x: px - home[0], y: py - home[1] + (e.y ?? 0) - (rest.y ?? 0), ...(e.sx === undefined ? {} : { sx: e.sx / rest.sx }) };
    }, { n: 32, from: k, pivot, path: [{ until: 0.5, b: near }, { until: 1, b: far }] }),
  };
}

/** Carrossel de cavalinhos. */
function carousel(cx: number, cy: number, look: Look): Piece[] {
  const coats = ["#fffaf0", "#f2c48d", "#c9a0dc", "#fffaf0", "#9fd3bd", "#f2a0a8"];
  const turn = (t: number) => Math.max(-1, Math.min(1, -2.2 * Math.cos(t * TAU - Math.PI / 2)));
  const horse = (i: number) => orbit((x, y) => {
    const k = 0.06 + i / 6;
    const e = turn(k);
    const [px, py] = P(x, y, 0.42);
    const q = (a: number, b: number) => `${f(px + a * e)} ${f(py + b)}`;
    const coat = S(coats[i], 0.06);
    const mane = S(mix(coats[i], "#5a2f2a", 0.55));
    const leg = (a: number, b: number) => `<path d="M${q(a, 1.5)}L${q(b, 6.4)}" stroke="${coat}" stroke-width="1.7" stroke-linecap="round"/>`;
    let s = line([P(x, y, 0.16), P(x, y, 1.84)], S(C.yellow), 1.3) + leg(-4.6, -6.6) + leg(4, 6.6) + leg(-3.4, -3.6) + leg(3, 2.6);
    s += `<path d="M${q(-6, -0.5)}Q${q(-10, 0.5)} ${q(-9, 4.5)}" fill="none" stroke="${mane}" stroke-width="1.9" stroke-linecap="round"/>` + ellipse(px, py, 6.6, 3.1, coat);
    s += `<path d="M${q(3, -0.5)}L${q(6.6, -7)}L${q(8.4, -5.8)}L${q(6.6, 1)}Z" fill="${coat}"/>` + ellipse(px + 8.9 * e, py - 6.2, 2.7 * Math.max(0.5, Math.abs(e)), 1.6, coat);
    s += `<path d="M${q(2.6, -1.8)}L${q(6, -8.3)}" stroke="${mane}" stroke-width="1.8" stroke-linecap="round"/>` + `<path d="M${q(-2.8, -2.9)}h${f(5 * e)}l${f(-0.6 * e)} 3.6h${f(-3.6 * e)}z" fill="${S([C.red, "#2f6db0", C.teal][i % 3])}"/>`;
    return { s, view: [px - 12, P(x, y, 1.84)[1] - 1, px + 12, py + 8], pivot: [px, py] };
  }, cx, cy, 0.98, 0.06 + i / 6, 16000, (t) => ({ sx: turn(t), y: 2.6 * Math.sin(t * TAU * 5 + i * 1.1) }), [0.17, 1.8]);
  const disc = circ(cx, cy, 1.38, 36);
  let base = prism(disc, 0, 0.16, look.roof[0], { topColor: "#ffe9c4" });
  for (let i = 0; i < 12; i++) base += poly([P(cx, cy, 0.16), ...[0, 1].map((j): Pt => P(cx + 1.3 * Math.cos(((i + j * 0.5) / 12) * TAU), cy + 1.3 * Math.sin(((i + j * 0.5) / 12) * TAU), 0.16))], S("#f6cf92", 0.1));
  // O miolo, com espelhos.
  let core = prism(circ(cx, cy, 0.34, 10), 0.16, 1.82, "#fff3dc");
  for (const a of [0.15, 0.45, 0.75, 1.05, 1.35]) core += line([P(cx + 0.345 * Math.cos(a), cy + 0.345 * Math.sin(a), 0.4), P(cx + 0.345 * Math.cos(a), cy + 0.345 * Math.sin(a), 1.5)], isNight() ? LIT : S("#9fd6e6"), 3);
  // A cobertura: barrado de pontas, lona e bandeirinha.
  const [r, z] = [1.46, 1.82];
  const rim = circ(cx, cy, r, 40);
  let roof = prism(rim, z, z + 0.2, look.roof[1]);
  for (let i = 0; i < 40; i++) {
    const [a, b] = [rim[i], rim[(i + 1) % 40]];
    if (a[0] - cx + a[1] - cy < -0.9) continue;
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    roof += poly([P(...a, z + 0.2), P(...b, z + 0.2), P(...b, z), P(...mid, z - 0.12), P(...a, z)], S(look.roof[i % 2], 0.02 - 0.12 * (mid[0] - cx > mid[1] - cy ? 1 : 0)));
  }
  roof += cone(circ(cx, cy, r, 20), z + 0.2, [cx, cy, z + 1.08], look.roof[0], look.roof[1]) + circle(...P(cx, cy, z + 1.14), 3, S(C.yellow));
  const front = rim.filter(([x, y]) => x - cx + y - cy > -0.5).sort((a, b) => a[0] - a[1] - (b[0] - b[1])).map(([x, y]) => P(x, y, z + 0.1));
  return [
    { b: [cx - 1.38, cy - 1.38, 0, cx + 1.38, cy + 1.38, 0.16], s: base, sh: shadow(circ(cx, cy, 1.4, 16), 1.6), pool: [...P(cx, cy), 92, 46] },
    { b: [cx - 0.34, cy - 0.34, 0.16, cx + 0.34, cy + 0.34, z], s: core, glow: [...P(cx, cy, 0.9), 44] },
    ...coats.map((_, i) => horse(i)),
    { b: [cx - r, cy - r, z, cx + r, cy + r, z + 1.2], s: roof },
    ...bulbs(front, [cx - r, cy + r + 0.01, z + 0.05, cx + r, cy + r + 0.02, z + 0.2], { r: 1.25, colors: ["#ffe08a", "#ffffff"], ms: 1000 }),
    ...flag(cx, cy, z + 1.16, { c: look.roof[0], h: 13 }),
  ];
}

/** Xícaras que giram em volta do bule. */
function cups(cx: number, cy: number, look: Look): Piece[] {
  const colors = [C.red, C.yellow, "#6fc7d9", "#f2a0a8", "#9fd3bd"];
  const cup = (i: number) => orbit((x, y) => {
    const [px, py] = P(x, y, 0.16);
    const c = colors[i];
    let s = ellipse(px, py, 11.5, 5.8, S("#fff8ea", 0.1)) + ellipse(px, py - 0.6, 7, 3.4, S("#e9dcc6"));
    s += `<path d="M${f(px + 8)} ${f(py - 9.5)}q6.4 -.6 5.2 3.4t-7 3.4" fill="none" stroke="${S(c, -0.12)}" stroke-width="2"/>`;
    s += `<path d="M${f(px - 9.5)} ${f(py - 11.5)}Q${f(px - 8.6)} ${f(py - 0.4)} ${f(px)} ${f(py + 0.6)}T${f(px + 9.5)} ${f(py - 11.5)}Z" fill="${S(c)}"/><path d="M${f(px + 2)} ${f(py + 0.5)}Q${f(px + 8.6)} ${f(py - 1)} ${f(px + 9.5)} ${f(py - 11.5)}H${f(px + 4)}Z" fill="${S(c, -0.16)}"/>`;
    s += ellipse(px, py - 11.5, 9.5, 4.6, S(c, 0.2)) + ellipse(px, py - 11.3, 8, 3.6, S("#4b2f2a"));
    for (const [dx, hair] of [[-3.3, "#2a1a18"], [3.2, "#b98a4a"]] as [number, string][]) s += `<path d="M${f(px + dx - 2.4)} ${f(py - 10)}v-3.4a2.4 2.4 0 0 1 4.8 0v3.4z" fill="${S([C.blue, C.coral, C.lilac][(i + (dx > 0 ? 1 : 0)) % 3])}"/>` + circle(px + dx, py - 17.5, 2.5, S("#d59f7c")) + `<path d="M${f(px + dx - 2.5)} ${f(py - 17.6)}a2.5 2.5 0 0 1 5 0q-2.5 -1.4 -5 0z" fill="${S(hair)}"/>`;
    s += `<path d="M${f(px - 9.5)} ${f(py - 11.5)}A9.5 4.6 0 0 0 ${f(px + 9.5)} ${f(py - 11.5)}" fill="none" stroke="${S(c, 0.2)}" stroke-width="1.6"/>` + circle(px - 2.5, py - 5, 1.7, S("#fff8ea"));
    return { s, view: [px - 12.5, py - 21.5, px + 15, py + 7], pivot: [px, py] };
  }, cx, cy, 0.98, 0.04 + i / 5, 13000, () => ({}), [0.17, 0.95]);
  const disc = prism(circ(cx, cy, 1.55, 40), 0, 0.14, look.cups, { topColor: mix(look.cups, "#ffffff", 0.55) }) + flat(circ(cx, cy, 1.35, 36), 0.14, S(mix(look.cups, "#ffffff", 0.72), 0.08)) + flat(circ(cx, cy, 0.56, 24), 0.14, S(mix(look.cups, "#ffffff", 0.4)));
  // O bule do meio, soltando fumaça.
  const [px, py] = P(cx, cy, 0.14);
  const q = (a: number, b: number) => `${f(px + a)} ${f(py + b)}`;
  let pot = ellipse(px, py, 11, 5.4, S("#b98a3a")) + `<path d="M${q(-11, -14)}q-9 -5 -9 3t10 8" fill="none" stroke="${S("#8b2030")}" stroke-width="3"/><path d="M${q(9, -6)}Q${q(18, -10)} ${q(17, -24)}l4.4 -1.4Q${q(23, -6)} ${q(9, -1)}Z" fill="${S(C.red, -0.1)}"/>`;
  pot += `<path d="M${q(-10, -2)}Q${q(-14, -18)} ${q(-7, -27)}L${q(7, -27)}Q${q(14, -18)} ${q(10, -2)}Q${q(0, 4)} ${q(-10, -2)}Z" fill="${S(C.red)}"/><path d="M${q(2, 1)}Q${q(8, 0)} ${q(10, -2)}Q${q(14, -18)} ${q(7, -27)}L${q(3, -27)}Q${q(9, -16)} ${q(2, 1)}Z" fill="${S(C.red, -0.18)}"/>`;
  pot += ellipse(px, py - 27, 7.4, 3, S("#fff3dc")) + `<path d="M${q(-6, -28)}Q${q(0, -37)} ${q(6, -28)}Z" fill="${S(C.red, 0.1)}"/>` + circle(px, py - 34, 2, S(C.yellow)) + ellipse(px - 5, py - 17, 1.8, 5, S("#ffffff"), ' opacity=".5"');
  const edge = circ(cx, cy, 1.55, 30).filter(([x, y]) => x - cx + y - cy > -0.6).sort((a, b) => a[0] - a[1] - (b[0] - b[1])).map(([x, y]) => P(x, y, 0.08));
  return [
    { b: [cx - 1.55, cy - 1.55, 0, cx + 1.55, cy + 1.55, 0.14], s: disc, sh: shadow(circ(cx, cy, 1.55, 16), 0.2), pool: [...P(cx, cy), 84, 42] },
    { b: [cx - 0.34, cy - 0.34, 0.14, cx + 0.34, cy + 0.34, 1.3], s: pot, view: [px - 22, py - 38, px + 24, py + 7] },
    ...colors.map((_, i) => cup(i)),
    ...bulbs(edge, [cx - 1.55, cy + 1.56, 0, cx + 1.55, cy + 1.57, 0.12], { r: 1.15, colors: ["#ffe08a", "#ffffff"], ms: 1100 }),
  ];
}

/* ------------------------------------------------------------------ */
/* Circo                                                               */
/* ------------------------------------------------------------------ */

function circus(cx: number, cy: number, [c1, c2]: string[]): Piece[] {
  const n = 32;
  const edge = (r: number) => circ(cx, cy, r, n);
  const [low, high] = [edge(1.85), edge(1.85)];
  let s = "";
  // Parede listrada.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = ((i + 0.5) / n) * TAU;
    if (Math.cos(a) + Math.sin(a) < -0.1) continue;
    const c = S([c1, c2][i % 2], -0.02 - 0.2 * Math.max(0, Math.cos(a) - Math.sin(a)) - 0.05);
    s += poly([P(...low[i]), P(...low[j]), P(...high[j], 1.05), P(...high[i], 1.05)], c, ` stroke="${c}" stroke-width=".5"`);
  }
  // A entrada, com as cortinas abertas.
  const [px, py] = P(cx + 1.31, cy + 1.31);
  const q = (a: number, b: number) => `${f(px + a)} ${f(py + b)}`;
  s += `<path d="M${q(-13, 0.5)}V${f(py - 21)}Q${q(0, -35)} ${q(13, -21)}V${f(py + 0.5)}Q${q(0, 4)} ${q(-13, 0.5)}Z" fill="${isNight() ? LIT : "#4a2440"}"/>`;
  s += `<path d="M${q(-13, 0.5)}V${f(py - 21)}Q${q(-6, -29)} ${q(0, -30)}Q${q(-2, -12)} ${q(-9, 2)}Z" fill="${S(c2, 0.05)}"/><path d="M${q(13, 0.5)}V${f(py - 21)}Q${q(6, -29)} ${q(0, -30)}Q${q(2, -12)} ${q(9, 2)}Z" fill="${S(c2, -0.06)}"/>`;
  // Barrado e cobertura, em dois andares de lona.
  const rim = edge(2.0);
  for (let i = 0; i < n; i++) {
    const [a, b] = [rim[i], rim[(i + 1) % n]];
    if (a[0] - cx + a[1] - cy < -1.2) continue;
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    s += poly([P(...a, 1.1), P(...b, 1.1), P(...b, 0.96), P(...mid, 0.84), P(...a, 0.96)], S([c2, C.yellow][i % 2], -0.04));
  }
  s += frustumStripes(cx, cy, 2.0, 0.62, 1.1, 2.15, [c1, c2], n) + prism(circ(cx, cy, 0.62, 16), 2.15, 2.4, c2) + cone(circ(cx, cy, 0.74, 16), 2.4, [cx, cy, 3.15], c1, c2);
  const lamps = rim.filter(([x, y]) => x - cx + y - cy > -0.8).sort((a, b) => a[0] - a[1] - (b[0] - b[1])).map(([x, y]) => P(x, y, 1.12));
  return [
    { b: [cx - 1.9, cy - 1.9, 0, cx + 1.9, cy + 1.9, 3.15], s, sh: shadow(circ(cx, cy, 1.9, 18), 1.7), pool: [px, py + 6, 46, 22] },
    ...bulbs(lamps, [cx - 1.9, cy + 1.91, 0.9, cx + 1.9, cy + 1.92, 1.2], { r: 1.3, ms: 1500 }),
    ...flag(cx, cy, 3.1, { c: C.yellow, h: 18 }),
    ...[[-1.42, 1.42], [1.42, -1.42]].flatMap(([a, b], i) => flag(cx + a, cy + b, 1.1, { c: i ? c1 : "#2f6db0", h: 15, lag: 0.3 + i * 0.3 })),
  ];
}
/** Lona esticada entre dois aros, em gomos. */
function frustumStripes(cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, colors: string[], n: number): string {
  const ring = (t: number) => circ(cx, cy, r0 + (r1 - r0) * t ** 0.72, n).map(([x, y]) => P(x, y, z0 + (z1 - z0) * t));
  const rows = [0, 0.25, 0.5, 0.75, 1].map(ring);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.cos(((a + 0.5) / n) * TAU - Math.PI / 4) - Math.cos(((b + 0.5) / n) * TAU - Math.PI / 4));
  return order.map((i) => {
    const a = ((i + 0.5) / n) * TAU;
    const c = S(colors[i % 2], 0.14 - 0.24 * Math.max(0, Math.cos(a) - Math.sin(a)) - (Math.cos(a) + Math.sin(a) < 0 ? 0 : 0.03));
    return poly([...rows.map((r) => r[i]), ...rows.map((r) => r[(i + 1) % n]).reverse()], c, ` stroke="${c}" stroke-width=".5"`);
  }).join("");
}

/* ------------------------------------------------------------------ */
/* Roda-gigante                                                        */
/* ------------------------------------------------------------------ */

function wheelRide(x: number, y: number, look: Look): Piece[] {
  const [z, r, n, ms] = [3.28, 2.55, 10, 52000];
  const hub = P(x, y, z);
  const at = (a: number, q: number, dy = 0): Pt => P(x + q * Math.cos(a), y + dy, z + q * Math.sin(a));
  const ring = (q: number, dy: number) => Array.from({ length: 61 }, (_, i) => at((i / 60) * TAU, q, dy));
  const neon = isNight() ? mix(look.rim, "#ffffff", 0.35) : S(look.rim);
  const pale = isNight() ? "#9fb0d8" : S("#fffaf0");
  // Um aro na frente e outro atrás, com as cabines no meio.
  const side = (dy: number, k: number): Piece => {
    let s = Array.from({ length: n }, (_, i) => line([at((i / n) * TAU, 0, dy), at((i / n) * TAU, r, dy)], pale, 1.1)).join("");
    s += line(Array.from({ length: n * 2 + 1 }, (_, i) => at((i / (n * 2)) * TAU, i % 2 ? r : r * 0.84, dy)), pale, 0.9) + line(ring(r * 0.84, dy), pale, 1.2) + line(ring(r, dy), neon, 2.6) + line(ring(r * 0.3, dy), neon, 1.6);
    if (k) for (let i = 0; i < n * 3; i++) s += bulb(at((i / (n * 3)) * TAU, r, dy), 1.25, ["#ffe08a", "#ffffff", "#ff9db0"][i % 3]);
    s += circle(...at(0, 0, dy), 4.6, S(look.rim)) + circle(...at(0, 0, dy), 2, S(C.yellow));
    const [px, py] = at(0, 0, dy);
    return {
      b: [x - r, y + dy, 0.6, x + r, y + dy + 0.02, z + r], s, view: [px - r * 24 - 3, py - 88 - 3, px + r * 24 + 3, py + 88 + 3],
      move: spin(ms, [px, py], "L"),
    };
  };
  const cabins = Array.from({ length: n }, (_, i): Piece => {
    const a = (i / n) * TAU;
    const [px, py] = at(a, r);
    const c = [C.red, C.yellow, "#6fc7d9", "#f2a0a8", "#9fd3bd"][i % 5];
    let s = line([[px, py], [px - 5.5, py + 5]], S(C.metal), 1) + line([[px, py], [px + 5.5, py + 5]], S(C.metal), 1);
    s += `<path d="M${f(px - 7)} ${f(py + 11)}h14l-1.6 6.4q-5.4 2.4 -10.8 0z" fill="${S(c)}"/><path d="M${f(px + 2.4)} ${f(py + 11)}h4.6l-1.6 6.4q-2 .9 -4 1.1z" fill="${S(c, -0.18)}"/>`;
    s += `<rect x="${f(px - 6)}" y="${f(py + 6)}" width="12" height="5" fill="${isNight() ? LIT : S("#cdeaf2")}"/>` + circle(px - 2.4, py + 9, 1.7, S("#8a5a40")) + circle(px + 2.2, py + 9, 1.7, S("#e0a882"));
    s += `<path d="M${f(px - 8)} ${f(py + 6.4)}Q${f(px)} ${f(py - 0.5)} ${f(px + 8)} ${f(py + 6.4)}Z" fill="${S(c, 0.12)}"/>`;
    return {
      b: [x - r - 0.3, y + 0.06, 0.1, x + r + 0.3, y + 0.2, z + r], s, view: [px - 9, py - 1, px + 9, py + 20],
      move: loop(ms, (t) => {
        const [qx, qy] = at(a - t * TAU, r);
        return { x: qx - px, y: qy - py };
      }, { n: 48 }),
    };
  });
  const legs = (dy: number): Piece => {
    const foot = (k: number) => P(x + k * 1.25, y + dy * 1.5, 0);
    const top = P(x, y + dy, z);
    const c = S("#e8dcc6");
    return {
      b: [x - 1.25, y + dy, 0, x + 1.25, y + dy + 0.05, z], view: [foot(-1)[0] - 4, top[1] - 4, foot(1)[0] + 4, foot(1)[1] + 4],
      s: line([foot(-1), top], c, 4) + line([foot(1), top], S("#cdbda3"), 4) + line([[(foot(-1)[0] * 1.4 + top[0]) / 2.4, (foot(-1)[1] * 1.4 + top[1]) / 2.4], [(foot(1)[0] * 1.4 + top[0]) / 2.4, (foot(1)[1] * 1.4 + top[1]) / 2.4]], c, 2.4) + circle(...top, 4, S(C.yellow)),
    };
  };
  const deck = box(x - 1.5, y - 0.6, 0, x + 1.5, y + 1.0, 0.14, "#d9a066") + box(x - 0.4, y + 1.0, 0, x + 0.4, y + 1.2, 0.07, "#e8c08a");
  return [
    { b: [x - 1.5, y - 0.6, 0, x + 1.5, y + 1.2, 0.1], s: deck, sh: shadow(rect(x - 1.5, y - 0.6, x + 1.5, y + 1), 0.3) + blobShadow(x, y, 1.6, 2.4), pool: [...P(x, y + 1), 90, 44], glow: [...hub, 96] },
    { ...legs(-0.4), b: [x - 1.25, y - 0.42, 0.1, x + 1.25, y - 0.4, z] }, side(-0.24, 0), ...cabins, side(0.24, 1), { ...legs(0.42), b: [x - 1.25, y + 0.42, 0.1, x + 1.25, y + 0.47, z] },
    person(x + 0.9, y + 1.45, { c: look.rim, skin: "#c98d68", hair: "#2a1a18" }),
  ];
}

/* ------------------------------------------------------------------ */
/* Montanha-russa                                                      */
/* ------------------------------------------------------------------ */

const TWIST = { x: 11.75, z: 1.62, r: 0.98 };
const TRACK: P3[] = [
  [13.75, 4.95, 1.0], [13.0, 5.15, 0.66],
  ...Array.from({ length: 9 }, (_, i): P3 => [TWIST.x - TWIST.r * Math.sin((i / 8) * TAU), 5.15 - i * 0.065, TWIST.z - TWIST.r * Math.cos((i / 8) * TAU)]),
  [10.5, 4.6, 0.68], [9.5, 4.35, 1.0], [8.85, 3.55, 1.35], [8.95, 2.5, 1.8], [9.7, 1.75, 2.4], [10.8, 1.5, 3.15], [11.7, 1.45, 3.55], [12.5, 1.5, 3.2], [13.2, 1.75, 1.95], [13.85, 2.5, 1.3], [14.1, 3.3, 1.6], [14.1, 4.2, 1.5],
];
/** A linha fechada do trilho, com a distância andada em cada ponto. */
const RAIL = (() => {
  const m = TRACK.length;
  const out: { p: P3; s: number; lift: boolean }[] = [];
  for (let i = 0; i < m; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => TRACK[(i + k + m) % m]);
    for (let t = 0; t < 1; t += 0.125) {
      const at = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      const p: P3 = [at(0), at(1), at(2)];
      const last = out[out.length - 1];
      out.push({ p, s: last ? last.s + Math.hypot(...p.map((v, k) => v - last.p[k])) : 0, lift: i >= 13 && i < 18 });
    }
  }
  return out;
})();
const LENGTH = RAIL[RAIL.length - 1].s + Math.hypot(...RAIL[0].p.map((v, k) => v - RAIL[RAIL.length - 1].p[k]));
const railAt = (s: number): P3 => {
  const d = ((s % LENGTH) + LENGTH) % LENGTH;
  let i = RAIL.findIndex((q) => q.s > d);
  if (i < 0) i = RAIL.length;
  const [a, b] = [RAIL[i - 1], RAIL[i % RAIL.length]];
  const t = (d - a.s) / ((i === RAIL.length ? LENGTH : b.s) - a.s);
  return a.p.map((v, k) => v + (b.p[k] - v) * t) as P3;
};

function coaster(look: Look): Piece[] {
  const n = RAIL.length;
  // Cada trecho: os dois trilhos e o dormente. E os pilares, do trilho ao chão.
  const parts: [number, string][] = [];
  let sideways: Pt = [0, 1];
  const red = S(look.track);
  const dark = S(look.track, -0.28);
  RAIL.forEach(({ p }, i) => {
    const q = RAIL[(i + 1) % n].p;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (len > 0.02) {
      const next: Pt = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
      const same = next[0] * sideways[0] + next[1] * sideways[1] >= 0 ? 1 : -1;
      sideways = [next[0] * same, next[1] * same];
    }
    const w = 0.13;
    const edge = (v: P3, k: number) => P(v[0] + sideways[0] * w * k, v[1] + sideways[1] * w * k, v[2]);
    const depth = p[0] + p[1] + p[2] * 0.2;
    parts.push([depth, (i % 2 ? "" : line([edge(p, 1.25), edge(p, -1.25)], S("#fff3dc"), 1.5)) + line([edge(p, -1), edge(q, -1)], dark, 1.9) + line([edge(p, 1), edge(q, 1)], red, 1.9)]);
    const inLoop = i >= 16 && i < 80;
    if (i % 8 === 3 && !inLoop && p[2] > 0.5) {
      const legs = [[-0.2, 0.08], [0.2, -0.08]].map(([a, b]) => line([P(p[0], p[1], p[2] - 0.04), P(p[0] + a, p[1] + b, 0)], S("#d9cdb8"), 1.7)).join("");
      parts.push([depth - 0.4, legs + (p[2] > 1.4 ? line([P(p[0] - 0.1, p[1] + 0.04, p[2] * 0.5), P(p[0] + 0.1, p[1] - 0.04, p[2] * 0.5)], S("#d9cdb8"), 1.2) : "")]);
    }
  });
  for (const k of [-1, 1]) parts.push([TWIST.x + 4.6, line([P(TWIST.x + k * 1.06, 4.9, TWIST.z + 0.2), P(TWIST.x + k * 1.3, 4.9, 0)], S("#d9cdb8"), 2)]);
  const s = parts.sort((a, b) => a[0] - b[0]).map((q) => q[1]).join("");
  const size: Box = [8.7, 1.3, 0, 14.25, 5.3, 3.7];
  const over: Box = [8.7, 5.31, 0, 14.25, 5.34, 3.7];

  // O tempo em cada ponto: devagar na subida, depressa nas descidas.
  const steps = 96;
  const ds = LENGTH / steps;
  const times = [0];
  for (let i = 0; i < steps; i++) {
    const [, , z] = railAt((i + 0.5) * ds);
    const near = RAIL.reduce((a, b) => (Math.abs(b.s - (i + 0.5) * ds) < Math.abs(a.s - (i + 0.5) * ds) ? b : a));
    times.push(times[i] + ds / (near.lift ? 1.25 : 1.1 + 2.1 * Math.sqrt(Math.max(0, 3.6 - z))));
  }
  const total = times[steps];
  // Para onde o carrinho aponta na tela e se está de cabeça para baixo.
  const pose = (d: number) => {
    const [a, b] = [railAt(d - 0.1), railAt(d + 0.1)];
    const [p, q] = [at3(a), at3(b)];
    const inLoop = d > RAIL[16].s && d < RAIL[79].s;
    const spot = at3(railAt(d));
    const angle = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
    return { spot, angle, left: inLoop || q[0] < p[0], inLoop };
  };
  const cars = [0, 1, 2].map((i): Piece => {
    const gap = i * 0.44;
    const begin = Math.round(steps * 0.285);
    const home = pose(begin * ds - gap);
    const flip = (v: { angle: number; left: boolean }) => (v.left ? v.angle - 180 : v.angle);
    let last = flip(home);
    const frames: Frame[] = [];
    const turns: number[] = Array(steps + 1);
    const near = (v: number, to: number) => v + 360 * Math.round((to - v) / 360);
    for (const way of [1, -1]) {
      last = flip(home);
      for (let j = begin; j >= 0 && j <= steps; j += way) {
        last = near(flip(pose(j * ds - gap)), last);
        turns[j] = last;
      }
    }
    for (let j = 0; j <= steps; j++) {
      const v = pose(j * ds - gap);
      frames.push({ at: times[j] / total, x: v.spot[0] - home.spot[0], y: v.spot[1] - home.spot[1], turn: v.left === home.left ? turns[j] - flip(home) : turns[j] + flip(home), sx: v.left === home.left ? 1 : -1 });
    }
    const [px, py] = home.spot;
    const c = S([C.yellow, "#6fc7d9", "#f2a0a8"][i]);
    const k = home.left ? -1 : 1;
    let body = circle(-3.4, -6.6, 2, S("#8a5a40")) + circle(2.2, -6.6, 2, S("#e0a882")) + line([[-3.4, -5], [-1.4, -9.2]], S(C.coral), 1.3) + line([[2.2, -5], [4.2, -9.2]], S(C.teal), 1.3);
    body += `<path d="M-7 -.6V-4.4Q-7 -5.6 -5.6 -5.4L3.6 -4.8Q7.4 -4.2 7.6 -.6Z" fill="${c}"/><path d="M-7 -.6H7.6V-2H-7Z" fill="${S(C.navy, 0.1)}"/>`;
    return {
      b: over, s: `<g transform="translate(${f(px)} ${f(py)}) rotate(${f(flip(home))}) scale(${k} 1)">${body}</g>`, view: around(px, py, 12),
      move: { ms: Math.round(total * 1000), from: times[begin] / total, pivot: home.spot, frames, path: [{ until: 1, b: over }] },
    };
  });
  const lights = Array.from({ length: 30 }, (_, i) => at3(railAt((i / 30) * LENGTH)));
  return [
    { b: size, s, sh: shadow(rect(9, 1.6, 13.9, 2.0), 1.6) + shadow(rect(9.2, 4.5, 13.6, 4.9), 0.7), pool: [...P(11.5, 4.4), 150, 74] },
    ...cars, ...(isNight() ? bulbs(lights, [8.7, 5.305, 0, 14.25, 5.308, 3.7], { r: 1.2, colors: ["#ffe08a", "#ff9db0", "#9ccbff"], ms: 1700 }) : []),
    ...flag(11.7, 1.45, 3.6, { c: look.track, h: 16 }),
  ];
}

/* ------------------------------------------------------------------ */
/* Trenzinho e lago                                                    */
/* ------------------------------------------------------------------ */

const RAILS_Y = 14.45;
/** Túnel de pedra com grama em cima. Só o de onde o trem sai tem a boca virada para cá. */
function tunnel(x0: number, x1: number, mouth: boolean): Piece {
  const [y0, y1, h] = [RAILS_Y - 0.52, RAILS_Y + 0.5, 0.92];
  let s = box(x0, y0, 0, x1, y1, h, "#b9ada2") + box(x0 - 0.05, y0 - 0.05, h, x1 + 0.05, y1 + 0.05, h + 0.12, G.side, { topColor: G.grass });
  const m = wall("R", x0, y0, x1, y1);
  const arch = (r: number): Pt[] => [[0.51 - r, 0], ...Array.from({ length: 11 }, (_, i): Pt => [0.51 - r * Math.cos((i / 10) * Math.PI), 0.4 + r * Math.sin((i / 10) * Math.PI)]), [0.51 + r, 0]];
  if (mouth) s += m.p(arch(0.42), "#8f8378") + m.p(arch(0.33), isNight() ? "#0c1020" : "#3a3040");
  else for (const [u, v] of [[0.15, 0.2], [0.6, 0.42], [0.25, 0.66]]) s += m.q(u, v, u + 0.22, v + 0.1, "#a2968b");
  const l = wall("L", x0, y0, x1, y1);
  for (const [u, v] of [[0.2, 0.25], [0.7, 0.5], [0.35, 0.7], [0.95, 0.2]]) if (u + 0.2 < l.w) s += l.q(u, v, u + 0.22, v + 0.1, "#a2968b");
  s += bush(x0 + 0.35, y0 + 0.5, { z: h + 0.12, sc: 0.8 }).s + bush(x1 - 0.3, y1 - 0.3, { z: h + 0.12, sc: 0.65, tone: 1 }).s;
  return { b: [x0 - 0.05, y0 - 0.05, 0, x1 + 0.05, y1 + 0.05, h + 0.4], s, sh: shadow(rect(x0, y0, x1, y1), h) };
}
/** Um carro do trenzinho; o primeiro é a locomotiva. */
function miniTrain(x: number, i: number): Piece {
  const [len, w] = [0.74, 0.42];
  const y = RAILS_Y - w / 2;
  const c = [C.red, C.yellow, "#2f6db0", C.teal][i];
  const at = (a: number, b: number, z: number) => P(x + a, y + b, z);
  const wheels = [0.16, 0.58].map((a) => circle(...at(a, w, 0.08), 2.7, S(C.navy)) + circle(...at(a, w, 0.08), 1, S("#cfd5e0"))).join("");
  let s = line([at(-0.1, w / 2, 0.14), at(0, w / 2, 0.14)], S(C.navy), 1.6) + wheels;
  if (i === 0) {
    s += box(x, y, 0.1, x + len, y + w, 0.2, C.navy) + box(x + 0.02, y + 0.02, 0.2, x + 0.34, y + w - 0.02, 0.78, c) + box(x - 0.02, y - 0.02, 0.78, x + 0.38, y + w + 0.02, 0.86, C.yellow);
    s += wall("L", x + 0.02, y, x + 0.34, y + w - 0.02, 0.2).q(0.06, 0.24, 0.26, 0.5, isNight() ? LIT : "#cdeaf2");
    s += box(x + 0.34, y + 0.07, 0.2, x + 0.72, y + w - 0.07, 0.48, c) + line([at(0.58, w / 2, 0.48), at(0.58, w / 2, 0.72)], S(C.navy), 4) + ellipse(...at(0.58, w / 2, 0.73), 3, 1.5, S(C.navy, 0.2)) + circle(...at(0.73, w / 2, 0.36), 2, isNight() ? "#fff0b8" : S(C.yellow));
  } else {
    s += box(x, y, 0.1, x + len, y + w, 0.34, c, { topColor: mix(c, "#2a1a30", 0.45) });
    for (const [a, skin, hair, top] of [[0.2, "#e0a882", "#7a4a2a", C.coral], [0.52, "#8a5a40", "#2a1a18", C.mint]] as [number, string, string, string][]) {
      const [px, py] = at(a, w / 2, 0.34);
      s += `<path d="M${f(px - 2.6)} ${f(py)}v-3.6a2.6 2.6 0 0 1 5.2 0v3.6z" fill="${S(top)}"/>` + circle(px, py - 7.6, 2.5, S(skin)) + `<path d="M${f(px - 2.5)} ${f(py - 7.7)}a2.5 2.5 0 0 1 5 0q-2.5 -1.4 -5 0z" fill="${S(hair)}"/>`;
    }
    s += poly([at(0, w, 0.34), at(len, w, 0.34), at(len, w, 0.12), at(0, w, 0.12)], S(c)) + wall("L", x, y, x + len, y + w, 0.1).q(0.08, 0.07, 0.66, 0.12, "#fff3dc");
  }
  return { b: [x, y, 0, x + len, y + w, 0.9], s, sh: shadow(rect(x, y, x + len, y + w), 0.4) };
}
/** A plataforma do trenzinho. */
function halt(x: number, y: number, look: Look): Piece {
  let s = box(x, y, 0, x + 1.9, y + 0.62, 0.12, "#e5d3b3") + [0.14, 1.76].map((a) => line([P(x + a, y + 0.14, 0.12), P(x + a, y + 0.14, 1.05)], S(C.wood), 2)).join("");
  s += person(x + 0.7, y + 0.3, { z: 0.12, c: C.lilac, skin: "#e0a882", hair: "#2a1a18", legs: "#5b6272" }).s + person(x + 1.15, y + 0.36, { z: 0.12, c: C.yellow, skin: "#8a5a40" }).s + [0.14, 1.76].map((a) => line([P(x + a, y + 0.5, 0.12), P(x + a, y + 0.5, 1.05)], S(C.wood), 2)).join("");
  const r = (a: number, b: number, z: number) => P(x + a, y + b, z);
  s += poly([r(-0.12, 0.31, 1.36), r(2.02, 0.31, 1.36), r(2.02, 0.74, 1.04), r(-0.12, 0.74, 1.04)], S(look.roof[0], 0.06)) + poly([r(2.02, -0.1, 1.04), r(2.02, 0.31, 1.36), r(2.02, 0.74, 1.04)], S("#fff3dc", -0.2)) + poly([r(-0.12, 0.31, 1.36), r(2.02, 0.31, 1.36), r(2.02, -0.1, 1.04), r(-0.12, -0.1, 1.04)], "none");
  for (let i = 0; i < 6; i++) s += poly([r(-0.12 + i * 0.357, 0.31, 1.36), r(0.06 + i * 0.357, 0.31, 1.36), r(0.06 + i * 0.357, 0.74, 1.04), r(-0.12 + i * 0.357, 0.74, 1.04)], S("#fff3dc", 0.08));
  return { b: [x - 0.12, y - 0.1, 0, x + 2.02, y + 0.74, 1.36], s, sh: shadow(rect(x, y, x + 1.9, y + 0.62), 1), pool: [...P(x + 1, y + 0.5), 44, 21] };
}
/** Pedalinho de cisne. */
function swan(x: number, y: number, k: number, c: string): Piece {
  const [px, py] = P(x, y);
  const way = Math.sign(k);
  const q = (a: number, b: number) => `${f(px + a * way)} ${f(py + b)}`;
  const white = S("#fffdf6", 0.1);
  let s = ellipse(px, py + 1.5, 14, 4, S("#ffffff"), ' opacity=".35"') + circle(px - 2.4 * way, py - 11, 2.4, S("#8a5a40")) + `<path d="M${q(-5, -3)}v-4.4a2.6 2.6 0 0 1 5.2 0v4.4z" fill="${S(c)}"/>`;
  s += `<path d="M${q(-13, -7)}Q${q(-12, 2)} ${q(-3, 2)}L${q(5, 2)}Q${q(12, 1)} ${q(11, -5)}Q${q(4, -2)} ${q(-2, -4)}Q${q(-8, -6)} ${q(-13, -7)}Z" fill="${white}"/><path d="M${q(-9, -4)}Q${q(-2, 0)} ${q(6, -2)}Q${q(1, 2)} ${q(-4, 1)}Q${q(-8, -1)} ${q(-9, -4)}Z" fill="${S("#d9dfe8")}"/>`;
  s += `<path d="M${q(8, -3)}Q${q(13, -8)} ${q(9, -12)}Q${q(6, -17)} ${q(11, -18.4)}" fill="none" stroke="${white}" stroke-width="3.6" stroke-linecap="round"/>` + circle(px + 11.4 * way, py - 18.2, 2.5, white) + `<path d="M${q(13, -19)}L${q(17.4, -17)}L${q(12.8, -16.4)}Z" fill="${S("#f0932b")}"/>` + circle(px + 11.8 * way, py - 18.8, 0.6, "#2a1a18");
  return trot({ b: [x - 0.3, y - 0.2, 0, x + 0.3, y + 0.2, 0.6], s, view: [px - 18, py - 22, px + 18, py + 6] }, "x", k, 24 + Math.abs(y * 7) % 7, [px, py]);
}

/* ------------------------------------------------------------------ */
/* O que abre                                                          */
/* ------------------------------------------------------------------ */

function park(add: Add<ThemeStep<"parque">>, round: number) {
  const look = LOOKS[round % LOOKS.length];
  add(null, () => footbridge("in", AREA, VIEW));
  add(null, () => [
    tree(1.5, 2.0, { sc: 1.1 }), tree(2.6, 1.35, { sc: 1.05, kind: 1, tone: 1 }), ipe(7.9, 1.5, { sc: 1.25, pink: true, seed: 5, falling: 2 }), tree(1.35, 5.6, { sc: 1.05, kind: 2 }), tree(1.35, 6.9, { sc: 0.95, tone: 2 }),
    tree(6.9, 3.5, { sc: 0.9, kind: 1 }), ipe(1.6, 12.6, { sc: 1.05, seed: 8 }), tree(14.6, 10.9, { sc: 0.95, kind: 1, tone: 1 }), ipe(14.5, 13.0, { sc: 1.1, seed: 4, falling: 2 }), tree(7.0, 12.7, { sc: 0.85, tone: 1 }),
    bush(5.7, 7.2), bush(7.1, 5.5, { tone: 1 }), bush(10.5, 8.1, { tone: 1 }), bush(6.3, 10.9), bush(14.6, 7.2, { tone: 2 }), flowers(14.5, 8.9, { n: 9, seed: 9 }), flowers(10.3, 9.5, { n: 10, seed: 3 }), flowers(5.6, 8.6, { n: 9, seed: 6 }),
    bench(6.1, 9.0, "y"), bench(9.0, 5.95), lamp(9.9, 5.6), lamp(5.4, 9.5), lamp(13.5, 5.3), lamp(7.6, 12.1), dog(9.6, 9.35, -1.3),
    walk(person(5.0, 10.2, { c: C.blue, skin: "#e0a882", hair: "#7a4a2a" }), "x", 4.4, 6.5, 12),
  ]);
  add("bilheteria", () => [
    gate(look), booth(5.35, 12.7, look), [[5.95, 5.95], [10.1, 5.95], [5.95, 10.1]].map(([x, y]) => pole(x, y, 1.95, look.tent[0])),
    garland([5.95, 5.95, 1.95], [10.1, 5.95, 1.95]), garland([5.95, 5.95, 1.95], [5.95, 10.1, 1.95]),
    person(4.55, 13.75, { c: C.coral, skin: "#8a5a40", legs: "#5b6272" }), walk(person(3.2, 14.1, { c: C.teal, skin: "#c98d68", hair: "#b98a4a" }), "y", 12.0, 14.3, 13),
  ]);
  add("pipoca", () => [
    popcorn(6.9, 11.2), person(6.75, 11.05, { c: "#ffffff", skin: "#c98d68", apron: true }), person(7.9, 11.55, { c: C.pink, skin: "#e0a882", hair: "#7a4a2a", legs: "#5b6272" }), balloons(9.6, 10.9),
    walk(person(9.0, 11.3, { c: C.yellow, skin: "#8a5a40" }), "y", 10.6, 12.6, 8),
  ]);
  add("carrossel", () => carousel(8, 8, look));
  add("lago", () => [ground(lake()), swan(11.0, 11.0, 1.7, C.coral), swan(12.9, 12.2, -1.8, "#6fc7d9"), swan(11.4, 12.95, 1.2, C.yellow), bush(9.75, 12.9, { tone: 1 }), bush(13.75, 10.3)]);
  add(null, () => lot(11.3, 6.95, 13.9, 9.3), "xicaras");
  add("xicaras", () => [cups(12.55, 8.15, look), person(10.75, 7.45, { c: C.mint, skin: "#8a5a40", legs: "#5b6272" })]);
  add(null, () => lot(1.5, 7.9, 4.3, 10.7), "circo");
  add("circo", () => [circus(2.95, 9.25, look.tent), person(4.85, 10.65, { c: "#dc2626", skin: "#e0a882", hair: "#1f2a44", legs: "#1f2a44" })]);
  add("trenzinho", () => [
    ground(rails(5.6, 14.5, RAILS_Y, 0.15)), tunnel(5.1, 6.2, true), tunnel(13.55, 14.6, false), halt(7.9, 13.45, look),
    ...[0, 1, 2, 3].map((i) => drive(miniTrain(11.2 - i * 0.84, i), "x", 1, { seconds: 11, every: 15, road: [5.5, 14.5] })),
  ]);
  add(null, () => lot(2.6, 2.6, 6.2, 4.6), "roda");
  add("roda", () => [wheelRide(4.5, 3.5, look), walk(person(3.4, 5.9, { c: C.lilac, skin: "#c98d68", hair: "#2a1a18" }), "x", 2.3, 6.4, 17)]);
  add(null, () => lot(9.0, 1.7, 13.9, 4.9), "montanha");
  add("montanha", () => [coaster(look), fireworks(), footbridge("out", AREA, VIEW), isNight() ? [] : balloon(-250, -28), walk(person(11.6, 6.1, { c: C.red, skin: "#8a5a40", legs: "#5b6272" }), "x", 10.4, 13.6, 15)].flat());
}

export const land: Land = { area: AREA, ground: parkGround, fill: park, view: VIEW, clouds: [[0.84, 0.13, 1.0], [0.1, 0.3, 0.85], [0.95, 0.34, 0.7]] };
