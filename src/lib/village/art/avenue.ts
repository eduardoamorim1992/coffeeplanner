/** A avenida: duas pistas com palmeiras no meio, prédios altos atrás e a praça da fonte na frente. */
import type { ThemeStep } from "../steps";
import {
  type Box, type Piece, type Pt, type Wall,
  P, S, T,
  box, circ, circle, ellipse, f, flat, isNight, line, mix, poly, prism, rect, rng, rr, shadow, wall,
} from "./engine";
import { type Add, type Area, type Land, G, dirt, footbridge, ground, island, joints, meadow, street } from "./land";
import { blink, drive, glimmer, loop, walk, type Frame } from "./life";
import { C, LIT, around, bench, bike, bulbs, bush, dog, flag, flats, flowers, fusca, ipe, lamp, lot, palm, person, sign, tableSet, tree, wheel, win } from "./pieces";

const AREA: Area = [0.8, 0.8, 15.2, 15.2];
const [X0, Y0, X1, Y1] = AREA;
const VIEW: Land["view"] = [-420, -110, 840, 560];
const TAU = 2 * Math.PI;
/** As duas pistas, de y a y: a de lá vem para a esquerda; a de cá vai para a direita. */
const [FAR, NEAR]: Pt[] = [[8.6, 9.8], [10.4, 11.6]];
const ZEBRA = [5.1, 11.6];

const LOOKS = [
  { bus: "#dc2626", glass: "#7fb4d6", homes: [["#fbe3d0", "#3f9e93"], ["#e9d8f0", "#8a5fb0"], ["#fff0cf", "#e08a2f"]], cars: [C.yellow, "#ef8f7a", "#79b4dc", "#9fd3bd"], beam: "#d23b30", cinema: "#8a2f4a" },
  { bus: "#2f6db0", glass: "#8fc9b8", homes: [["#dff0e2", "#2f8f5a"], ["#ffe0d6", "#d2553f"], ["#e2ecf7", "#2f6db0"]], cars: ["#ffffff", C.yellow, "#c9a0dc", "#ef8f7a"], beam: "#2f6db0", cinema: "#2f5f6a" },
  { bus: "#3f8a4f", glass: "#a9b6e0", homes: [["#fff0cf", "#c8402f"], ["#dcefee", "#2f9e93"], ["#fbe3ea", "#c04a7a"]], cars: ["#9fd3bd", "#ef8f7a", C.yellow, "#79b4dc"], beam: "#e0a63a", cinema: "#4a3f8a" },
];
type Look = (typeof LOOKS)[number];

/* ------------------------------------------------------------------ */
/* Chão                                                                */
/* ------------------------------------------------------------------ */

/** Calçada de lajotas ao longo de x. */
function sidewalk(y0: number, y1: number): string {
  const lines: [Pt, Pt][] = [];
  for (let x = X0 + 0.5; x < X1; x += 0.5) lines.push([[x, y0], [x, y1]]);
  return flat(rect(X0, y0, X1, y1), 0, S(G.walk, 0.1)) + joints(lines, T(G.walkD), 0.8);
}
function avenueGround(area: Area): string {
  let s = island(area, 47) + meadow([1, 1, 15, 15], 70, 37, [[1, 7.6, 15, 12.5], [5.4, 12.4, 10.8, 15], [1.2, 1.2, 14.4, 7.6]]);
  s += dirt([[1.0, 15.0], [1.6, 14.0], [2.2, 13.1], [2.5, 12.2]], 0.85, 4) + dirt([[15, 1], [14.75, 2.6], [14.75, 5], [14.7, 8.2]], 0.7, 6);
  s += sidewalk(7.85, 8.6) + sidewalk(11.6, 12.3) + street("x", ...FAR, area, ZEBRA) + street("x", ...NEAR, area, ZEBRA);
  // O canteiro do meio, interrompido nas faixas de pedestre.
  const beds: Pt[] = [[X0, ZEBRA[0] - 0.4], [ZEBRA[0] + 0.4, ZEBRA[1] - 0.4], [ZEBRA[1] + 0.4, X1]];
  s += flat(rect(X0, FAR[1], X1, NEAR[0]), 0, S(G.walkD, 0.05));
  for (const [a, b] of beds) s += flat(rect(a, FAR[1] + 0.06, b, NEAR[0] - 0.06), 0, S(G.grass, 0.06));
  const cut = wall("R", X0, Y0, X1, Y1);
  return s + cut.q(Y1 - NEAR[0], -0.14, Y1 - FAR[1], 0.004, G.side, 0.008);
}
/** A praça da fonte: piso em raios. */
const PLAZA: Pt = [8, 13.75];
function plaza(): string {
  const [cx, cy] = PLAZA;
  const rim = rr(5.6, 12.3, 10.4, 15.0, 0.5, 6);
  let s = flat(rim, 0, S("#f3e3c8", 0.1)) + poly(rim.map(([x, y]) => P(x, y)), "none", ` stroke="${T("#cdbda3")}" stroke-width="1.6"`);
  const rays = Array.from({ length: 20 }, (_, i): [Pt, Pt] => [[cx + 1.3 * Math.cos((i / 20) * TAU), cy + 1.05 * Math.sin((i / 20) * TAU)], [cx + 2.2 * Math.cos((i / 20) * TAU), cy + 1.2 * Math.sin((i / 20) * TAU)]]);
  for (const r of [1.3, 1.22]) s += flat(circ(cx, cy, r, 32), 0, S(r > 1.25 ? "#d9c4a0" : "#f7ecd8", 0.06));
  return s + joints(rays, T("#dcc9a6"), 1);
}

/* ------------------------------------------------------------------ */
/* Prédios                                                             */
/* ------------------------------------------------------------------ */

/** Parede de vidro: reflexos de dia e janelas acesas de noite. */
function glazing(w: Wall, u0: number, v0: number, u1: number, v1: number, cols: number, rows: number, seed: number, glass: string): string {
  const g = rng(seed);
  const [du, dv] = [(u1 - u0) / cols, (v1 - v0) / rows];
  let s = w.q(u0, v0, u1, v1, isNight() ? "#3c5687" : glass);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const t = g();
      const on = isNight() && t > 0.52;
      if (!on && !(t > 0.72 && !isNight())) continue;
      const a = [u0 + i * du + du * 0.1, v0 + j * dv + dv * 0.14, u0 + (i + 1) * du - du * 0.1, v0 + (j + 1) * dv - dv * 0.14] as const;
      s += on ? poly([w.m(a[0], a[1]), w.m(a[2], a[1]), w.m(a[2], a[3]), w.m(a[0], a[3])], LIT) : w.q(...a, mix(glass, "#ffffff", 0.35));
    }
  }
  const c = S(isNight() ? "#8b97bd" : "#eef4f8", w.k);
  const d = [
    ...Array.from({ length: rows + 1 }, (_, j) => [w.m(u0, v0 + j * dv), w.m(u1, v0 + j * dv)]),
    ...Array.from({ length: cols + 1 }, (_, i) => [w.m(u0 + i * du, v0), w.m(u0 + i * du, v1)]),
  ].map(([a, b]) => `M${a.map(f).join(" ")}L${b.map(f).join(" ")}`).join("");
  return s + `<path d="${d}" stroke="${c}" stroke-width=".8" fill="none"/>`;
}

/** Arranha-céu de vidro, em três degraus, com a luz vermelha na ponta. */
function skyscraper(x: number, y: number, look: Look): Piece[] {
  const [w, d] = [2.15, 2.15];
  const tiers: [number, number, number][] = [[0, 0.75, 4.4], [0.26, 4.4, 5.95], [0.56, 5.95, 6.75]];
  let s = box(x, y, 0, x + w, y + d, 0.75, "#eef1f5");
  const L0 = wall("L", x, y, x + w, y + d);
  const R0 = wall("R", x, y, x + w, y + d);
  for (const m of [L0, R0]) for (let i = 0; i < 4; i++) s += win(m, 0.14 + i * 0.49, 0.06, 0.4, 0.54, { sill: false, bars: 0, on: true });
  s += L0.b(0.6, 0.6, 1.55, 0.67, 0, 0.42, "#4a5a7a");
  tiers.forEach(([e, z0, z1], i) => {
    const [a, b, c, q] = [x + e, y + e, x + w - e, y + d - e];
    s += box(a, b, z0, c, q, z1, "#eef1f5");
    for (const m of [wall("L", a, b, c, q, z0), wall("R", a, b, c, q, z0)]) s += glazing(m, 0.07, 0.06, m.w - 0.07, z1 - z0 - 0.06, [6, 5, 3][i], [12, 5, 2][i], 9 + i + (m.side === "L" ? 0 : 5), look.glass);
  });
  const [cx, cy] = [x + w / 2, y + d / 2];
  const tip = P(cx, cy, 7.45);
  s += box(cx - 0.12, cy - 0.12, 6.75, cx + 0.12, cy + 0.12, 6.92, "#c9d0dc") + line([P(cx, cy, 6.9), tip], S("#8b93a8"), 1.7);
  const red = (k: number) => circle(...tip, 6, "#ff5a4a", ` opacity="${k}"`) + circle(...tip, 2, "#ff4a3a");
  return [
    { b: [x, y, 0, x + w, y + d + 0.1, 7.4], s, sh: shadow(rect(x, y, x + w, y + d), 4.2), pool: [...P(x + w / 2, y + d + 0.4), 56, 28] },
    { b: [cx, cy, 7.41, cx + 0.05, cy + 0.05, 7.5], s: red(0.35), view: around(...tip, 7), move: blink(1900, 0, 0.45, 0.12) },
  ];
}

/** Cinema, com a marquise de lâmpadas e os cartazes. */
function cinema(x: number, y: number, look: Look): Piece[] {
  const [w, d, h] = [2.7, 2.2, 1.75];
  const [x1, y1] = [x + w, y + d];
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  let s = box(x, y, 0, x1, y1, h, look.cinema) + box(x - 0.05, y - 0.05, h, x1 + 0.05, y1 + 0.05, h + 0.12, "#f4d9a0", { topColor: "#d9cdb8" });
  // Portas de vidro e os cartazes dos filmes.
  s += L.q(0.66, 0, 2.04, 0.68, "#f4d9a0") + [0.72, 1.06, 1.4, 1.74].map((u) => L.q(u, 0, u + 0.28, 0.6, isNight() ? LIT : "#cdeaf2")).join("");
  const poster = (m: Wall, u: number, v: number, a: string, b: string) => m.q(u, v, u + 0.42, v + 0.56, "#f4d9a0") + m.q(u + 0.04, v + 0.04, u + 0.38, v + 0.52, a) + m.c(u + 0.21, v + 0.32, 0.1, b, 0.005) + m.q(u + 0.09, v + 0.09, u + 0.33, v + 0.15, "#fff6e4");
  s += poster(L, 0.12, 0.12, "#2f6db0", "#f7c948") + poster(L, 2.16, 0.12, "#2f9e93", "#f2a0a8");
  s += [0.2, 0.84, 1.48].map((u, i) => poster(R, u, 0.5, ["#e8893c", "#6f4bb0", "#dc2626"][i], ["#fff3dc", "#7fe6c8", "#f7c948"][i])).join("") + R.q(0, 1.4, R.w, 1.46, "#f4d9a0");
  // A marquise e o letreiro.
  s += L.b(0.3, 0.84, 2.4, 1.06, 0, 0.55, "#f4d9a0") + L.q(0.36, 0.88, 2.34, 1.02, isNight() ? "#ffffff" : "#fffaf0", 0.56);
  for (const [a, b] of [[0.48, 1.1], [1.24, 1.5], [1.64, 2.2]]) s += L.l([[a, 0.95], [b, 0.95]], "#3a2a3a", 1.2, 0.57);
  s += L.q(0.42, 1.2, 2.28, 1.66, mix(look.cinema, "#1d1230", 0.4), 0.03) + sign(L, "CINEMA", 1.29, 0.27, { width: 1.9, o: 0.04, c: "#ffe3a8", night: "#ffe08a" });
  const frame: Pt[] = [...Array.from({ length: 13 }, (_, i): Pt => [0.46 + (i * 1.78) / 12, 1.23]), ...Array.from({ length: 13 }, (_, i): Pt => [0.46 + (i * 1.78) / 12, 1.63])].map(([u, v]) => L.m(u, v, 0.045));
  const edge = Array.from({ length: 15 }, (_, i) => L.m(0.34 + (i * 2.02) / 14, 0.85, 0.56));
  return [
    { b: [x - 0.05, y - 0.05, 0, x1 + 0.05, y1 + 0.05, h + 0.12], s, sh: shadow(rect(x, y, x1, y1), h), pool: [...P(x + w / 2, y1 + 0.5), 78, 38], glow: [...L.m(1.35, 1.2), 54] },
    ...bulbs([...frame, ...edge], [x + 0.3, y1 + 0.57, 0.8, x1 - 0.3, y1 + 0.58, 1.7], { r: 1.1, colors: ["#ffe08a", "#ffffff"], ms: 800 }),
  ];
}

/** Museu suspenso por duas vigas coloridas, com o vão livre embaixo. */
function museum(x: number, y: number, look: Look): Piece[] {
  const [w, d] = [4.1, 1.9];
  const [x1, y1] = [x + w, y + d];
  const [z0, z1] = [0.98, 1.88];
  const beam = (b: number): string => box(x - 0.2, b, 0, x + 0.06, b + 0.24, z1 + 0.28, look.beam) + box(x1 - 0.06, b, 0, x1 + 0.2, b + 0.24, z1 + 0.28, look.beam) + box(x - 0.2, b, z1 + 0.14, x1 + 0.2, b + 0.24, z1 + 0.42, look.beam);
  let s = beam(y - 0.02) + box(x + 0.06, y + 0.1, z0, x1 - 0.06, y1 - 0.1, z1, "#e3e6ea", { topColor: "#cfd3da" });
  const [a, b] = [wall("L", x + 0.06, y + 0.1, x1 - 0.06, y1 - 0.1, z0), wall("R", x + 0.06, y + 0.1, x1 - 0.06, y1 - 0.1, z0)];
  s += glazing(a, 0.05, 0.1, a.w - 0.05, 0.8, 10, 1, 5, look.glass) + glazing(b, 0.06, 0.1, b.w - 0.06, 0.8, 4, 1, 8, look.glass);
  // O cartaz da exposição.
  const flagOf = (u: number, c: string, dot: string) => a.q(u, 0.02, u + 0.5, 0.88, c, 0.02) + a.c(u + 0.25, 0.56, 0.15, dot, 0.025) + a.q(u + 0.1, 0.16, u + 0.4, 0.22, "#ffffff", 0.025);
  s += flagOf(1.1, "#f7c948", "#dc2626") + flagOf(2.45, "#2f9e93", "#fff3dc");
  const deck = flat(rect(x - 0.3, y - 0.1, x1 + 0.3, y1 + 0.25), 0, S("#d6cfc6", 0.06)) + joints(Array.from({ length: 9 }, (_, i): [Pt, Pt] => [[x + i * 0.52, y - 0.1], [x + i * 0.52, y1 + 0.25]]), T("#bdb5ab"), 0.8);
  return [
    { b: [x - 0.2, y - 0.02, z0, x1 + 0.2, y1 - 0.1, z1 + 0.42], s, g: deck, sh: shadow(rect(x, y, x1, y1), 0.9), pool: [...P(x + w / 2, y1 - 0.3), 86, 42] },
    { b: [x - 0.2, y1 - 0.05, 0, x1 + 0.2, y1 + 0.2, z1 + 0.43], s: beam(y1 - 0.05), view: [P(x - 0.2, y1 + 0.2)[0] - 3, P(x, y1, z1 + 0.5)[1] - 4, P(x1 + 0.2, y1)[0] + 3, P(x1 + 0.2, y1 + 0.2)[1] + 3] },
    person(x + 1.1, y + 0.8, { c: C.blue, skin: "#c98d68", hair: "#2a1a18" }), person(x + 2.6, y + 1.2, { c: C.coral, skin: "#8a5a40", legs: "#5b6272" }), person(x + 2.9, y + 1.1, { c: C.mint, skin: "#e0a882", hair: "#7a4a2a" }),
  ];
}

/** Estádio, com o gramado, a torcida e os refletores. */
function stadium(cx: number, cy: number): Piece[] {
  const [rx, ry, h, n] = [2.35, 1.72, 1.12, 44];
  const ring = (k: number, z: number, r = [rx, ry]) => Array.from({ length: n }, (_, i): [Pt, number] => {
    const t = (i / n) * TAU;
    return [P(cx + r[0] * k * Math.cos(t), cy + r[1] * k * Math.sin(t), z), Math.cos(t) + Math.sin(t)];
  });
  const lawn = isNight() ? "#5fbf5a" : S("#7cc258", 0.05);
  const pitch = (k: number) => circ(0, 0, k, n).map(([a, b]) => P(cx + a * rx, cy + b * ry, 0.06));
  let s = poly(pitch(0.68), S("#c9744f")) + poly(pitch(0.6), lawn);
  const at = (a: number, b: number) => P(cx + a, cy + b, 0.07);
  const chalk = (p: Pt[]) => line(p, isNight() ? "#f4fff0" : "#ffffff", 0.9);
  for (let i = -3; i < 3; i += 2) s += poly([at(i * 0.34, -0.62), at((i + 1) * 0.34, -0.62), at((i + 1) * 0.34, 0.62), at(i * 0.34, 0.62)], isNight() ? "#6fcb68" : S("#8bcd64", 0.06));
  s += chalk([at(-1.06, -0.62), at(1.06, -0.62), at(1.06, 0.62), at(-1.06, 0.62), at(-1.06, -0.62)]) + chalk([at(0, -0.62), at(0, 0.62)]) + chalk(circ(0, 0, 0.2, 18).map(([a, b]) => at(a, b)).concat([at(0.2, 0)]));
  for (const k of [-1, 1]) s += chalk([at(k * 1.06, -0.3), at(k * 0.78, -0.3), at(k * 0.78, 0.3), at(k * 1.06, 0.3)]);
  // A arquibancada que se vê por cima do muro: a do fundo, em degraus.
  const g = rng(12);
  const crowd = ["#f7c948", "#dc2626", "#2f6db0", "#ffffff", "#2f9e93", "#f2a0a8"];
  for (let j = 0; j < 4; j++) {
    const [k0, k1, z0, z1] = [0.68 + j * 0.07, 0.75 + j * 0.07, 0.1 + j * 0.25, 0.35 + j * 0.25];
    const [a, b] = [ring(k0, z0), ring(k1, z1)];
    for (let i = 0; i < n; i++) {
      const o = (i + 1) % n;
      if (a[i][1] > 0.75) continue;
      const c = S(["#c9d0dc", "#e2453c"][(j + Math.floor(i / 4)) % 2], 0.04);
      s += poly([a[i][0], a[o][0], b[o][0], b[i][0]], c, ` stroke="${c}" stroke-width=".4"`);
    }
    for (let i = 0; i < n * 2; i++) {
      const t = (i / (n * 2)) * TAU;
      if (Math.cos(t) + Math.sin(t) > 0.5 || g() < 0.25) continue;
      s += circle(...P(cx + rx * (k0 + 0.035) * Math.cos(t), cy + ry * (k0 + 0.035) * Math.sin(t), (z0 + z1) / 2 + 0.06), 1.15, T(crowd[Math.floor(g() * 6)]));
    }
  }
  // O muro da frente, com os arcos.
  const [low, high, lip] = [ring(1, 0), ring(1, h), ring(0.95, h)];
  for (let i = 0; i < n; i++) {
    const o = (i + 1) % n;
    const t = ((i + 0.5) / n) * TAU;
    const side = Math.cos(t) + Math.sin(t) * (rx / ry);
    s += poly([high[i][0], high[o][0], lip[o][0], lip[i][0]], S("#fffaf0", 0.1));
    if (side < 0.02) continue;
    const c = S("#f1ede4", -0.24 * Math.max(0, Math.cos(t) - Math.sin(t) * 0.4));
    const up = (p: Pt, q: Pt, k: number): Pt => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    s += poly([low[i][0], low[o][0], high[o][0], high[i][0]], c, ` stroke="${c}" stroke-width=".5"`);
    const [a, b] = [up(low[i][0], low[o][0], 0.2), up(low[i][0], low[o][0], 0.8)];
    const [a1, b1] = [up(high[i][0], high[o][0], 0.2), up(high[i][0], high[o][0], 0.8)];
    s += poly([up(a, a1, 0.08), up(b, b1, 0.08), up(b, b1, 0.5), up(a, a1, 0.5)], isNight() ? LIT : S("#8fb0c8", -0.1)) + poly([up(a, a1, 0.66), up(b, b1, 0.66), up(b, b1, 0.82), up(a, a1, 0.82)], S(["#dc2626", "#2f6db0"][i % 2], -0.1));
  }
  const tower = (x: number, y: number): Piece => {
    const top = P(x, y, 2.35);
    const lampAt = (i: number, j: number): Pt => [top[0] - 5 + i * 3.4, top[1] - 1 - j * 3.2];
    let q = line([P(x, y), top], S("#aab2c2"), 2) + `<rect x="${f(top[0] - 7.4)}" y="${f(top[1] - 7)}" width="14" height="9" rx="1.2" fill="${S("#5b6680")}"/>`;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) q += circle(...lampAt(i, j), 1.3, isNight() ? "#fffbe6" : S("#f4f7fb"));
    return { b: [x - 0.05, y - 0.05, 0, x + 0.05, y + 0.05, 2.6], s: q, view: [top[0] - 8, top[1] - 8, top[0] + 8, P(x, y)[1] + 1], glow: [top[0], top[1] - 2.5, 34] };
  };
  // Só na metade do campo que aparece por cima do muro.
  const players = [[-0.75, 0.1, "#f7c948"], [-0.35, -0.3, "#2f6db0"], [0.05, -0.5, "#f7c948"], [-0.9, -0.35, "#2f6db0"]].map(([a, b, c]: [number, number, string], i): Piece => {
    const [px, py] = at(a, b);
    return {
      b: [cx - 0.1, cy - 0.1 + i * 0.01, 0.1, cx + 0.1, cy + 0.1 + i * 0.01, 0.2], s: line([[px, py], [px, py - 3.4]], T(c), 2) + circle(px, py - 4.8, 1.1, T("#8a5a40")), view: [px - 2, py - 7, px + 2, py + 1],
      move: loop(9000 + i * 1300, (t) => ({ x: 8 * Math.sin(TAU * t + i) - 8 * Math.sin(i), y: 4 * Math.cos(TAU * t * 2 + i) - 4 * Math.cos(i) }), { n: 24, path: [{ until: 1, b: [cx - 0.5, cy + ry + 0.01, 0.1, cx + 0.5, cy + ry + 0.02, 0.2] }] }),
    };
  });
  return [
    { b: [cx - rx, cy - ry, 0, cx + rx, cy + ry, h], s, sh: shadow(circ(0, 0, 1, 26).map(([a, b]): Pt => [cx + a * rx, cy + b * ry]), h * 0.8), glow: [...P(cx, cy, 0.3), 74] },
    ...players, tower(cx - 1.75, cy - 1.55), tower(cx + 1.75, cy - 1.5), tower(cx - 1.95, cy + 1.45),
    ...flag(cx + 2.1, cy + 1.25, 0.9, { c: "#f7c948", h: 17 }),
  ];
}

/* ------------------------------------------------------------------ */
/* Ônibus, helicóptero e fonte                                         */
/* ------------------------------------------------------------------ */

function bus(x: number, y: number, c: string): Piece {
  const [len, w, h] = [2.35, 0.66, 1.06];
  const at = (a: number, b: number, z: number) => P(x + a, y + b, z);
  const point = (l: number, a: number, z: number) => at(l, a, z);
  let s = box(x, y, 0.13, x + len, y + w, h, c, { topColor: "#f4f1ea" });
  const L = wall("L", x, y, x + len, y + w, 0.13);
  const R = wall("R", x, y, x + len, y + w, 0.13);
  s += L.q(0, 0, len, 0.12, mix(c, "#1d1230", 0.35)) + L.q(0, 0.27, len, 0.32, "#fff3dc") + R.q(0, 0, w, 0.12, mix(c, "#1d1230", 0.35));
  const glass = isNight() ? LIT : "#bfe0ee";
  for (let i = 0; i < 6; i++) {
    const u = 0.08 + i * 0.375;
    const gate = i === 1 || i === 4;
    s += gate ? L.q(u, 0.05, u + 0.3, 0.8, "#39415c", 0.002) + L.q(u + 0.02, 0.08, u + 0.14, 0.77, glass, 0.004) + L.q(u + 0.16, 0.08, u + 0.28, 0.77, glass, 0.004) : L.q(u, 0.4, u + 0.31, 0.77, glass) + (i % 2 ? "" : L.c(u + 0.15, 0.48, 0.07, i ? "#8a5a40" : "#e0a882", 0.002, 10));
  }
  s += R.q(0.05, 0.34, w - 0.05, 0.78, isNight() ? "#5f78ab" : "#a9d4e6") + R.q(0.1, 0.82, w - 0.1, 0.91, isNight() ? "#ffe08a" : "#2a3050", 0.003);
  for (const u of [0.1, w - 0.1]) s += circle(...R.m(u, 0.19, 0.01), 2, isNight() ? "#fff3c0" : S("#fff3dc"));
  s += box(x + 0.3, y + 0.14, h, x + 0.95, y + w - 0.14, h + 0.1, "#dcd8d0") + wheel(point, 0.42, w, 0.16, 0) + wheel(point, 1.82, w, 0.16, 0);
  return { b: [x, y, 0, x + len, y + w, h + 0.1], s, sh: shadow(rect(x, y, x + len, y + w), 0.7) };
}
/** Ponto de ônibus coberto. */
function busStop(x: number, y: number, c: string): Piece {
  const post = (a: number) => line([P(x + a, y + 0.1), P(x + a, y + 0.1, 0.95)], S(C.metal), 1.7);
  let s = wall("L", x, y, x + 1.3, y + 0.1).q(0.04, 0.2, 1.26, 0.9, isNight() ? "#7f95c0" : "#cfe6ef", 0, ' opacity=".75"') + post(0.03) + post(1.27);
  s += box(x + 0.15, y + 0.12, 0.2, x + 1.0, y + 0.34, 0.26, C.wood) + line([P(x + 0.25, y + 0.24, 0), P(x + 0.25, y + 0.24, 0.2)], S(C.metal), 1.3) + line([P(x + 0.9, y + 0.24, 0), P(x + 0.9, y + 0.24, 0.2)], S(C.metal), 1.3);
  s += box(x - 0.06, y - 0.02, 0.95, x + 1.36, y + 0.5, 1.03, c);
  const [px, py] = P(x + 1.55, y + 0.3);
  s += line([[px, py], [px, py - 30]], S(C.metal), 1.5) + `<rect x="${f(px - 4.5)}" y="${f(py - 37)}" width="9" height="9" rx="1.6" fill="${S(c)}"/>` + `<rect x="${f(px - 2.6)}" y="${f(py - 35)}" width="5.2" height="3.4" rx=".6" fill="${S("#ffffff")}"/>`;
  return { b: [x - 0.06, y - 0.02, 0, x + 1.6, y + 0.5, 1.3], s, sh: shadow(rect(x, y, x + 1.3, y + 0.5), 0.9), pool: [...P(x + 0.7, y + 0.4), 30, 15] };
}

/** O heliponto no alto de um prédio e o helicóptero, que dá uma volta e pousa. */
function helicopter(x: number, y: number, z: number, c: string): Piece[] {
  const pad = flat(circ(x, y, 0.78, 28), z, S("#6f7689")) + poly(circ(x, y, 0.64, 28).map(([a, b]) => P(a, b, z)), "none", ` stroke="${S("#f7c948")}" stroke-width="1.5"`) + [[[-0.22, -0.3], [-0.22, 0.3]], [[0.22, -0.3], [0.22, 0.3]], [[-0.22, 0], [0.22, 0]]].map((q) => line(q.map(([a, b]): Pt => P(x + a, y + b, z)), S("#ffffff"), 2)).join("");
  const [px, py] = P(x, y, z + 0.06);
  const q = (a: number, b: number) => `${f(px + a)} ${f(py + b)}`;
  let s = `<path d="M${q(10, -15)}L${q(33, -19.5)}L${q(33.5, -17)}L${q(10, -8)}Z" fill="${S(c, -0.1)}"/><path d="M${q(31, -19)}l3.6 -8h2.6l-1.6 9.4z" fill="${S(c)}"/>` + circle(px + 35, py - 20, 4.2, "#8fa0bf", ' opacity=".4"');
  s += `<path d="M${q(-16, -9)}Q${q(-15, -18)} ${q(-4, -19)}H${f(px + 7)}Q${q(14, -18)} ${q(13, -10)}Q${q(10, -4)} ${q(0, -4)}H${f(px - 9)}Q${q(-16, -4)} ${q(-16, -9)}Z" fill="${S(c)}"/>`;
  s += `<path d="M${q(-15.4, -10.5)}Q${q(-14, -17.6)} ${q(-4.5, -18)}V${f(py - 9.5)}Z" fill="${isNight() ? LIT : S("#bfe3f0")}"/><path d="M${q(-2.6, -17.6)}h6.4v7h-6.4z" fill="${isNight() ? LIT : S("#bfe3f0")}"/><path d="M${q(-15, -7)}H${f(px + 12)}" stroke="${S("#fff6e4")}" stroke-width="1.7"/>`;
  s += line([[px - 11, py], [px + 9, py]], S("#4a5570"), 1.7) + line([[px - 6, py - 4.4], [px - 7, py]], S("#4a5570"), 1.3) + line([[px + 4, py - 4.4], [px + 5, py]], S("#4a5570"), 1.3) + line([[px, py - 19], [px, py - 23]], S("#4a5570"), 2);
  const rotor = ellipse(px, py - 23.4, 25, 3.2, T("#dfe7f3"), ' opacity=".4"') + line([[px - 25, py - 23.4], [px + 25, py - 23.4]], S("#4a5570"), 1.4);
  // Sobe, dá uma volta por cima da avenida, volta virado para o outro lado e pousa.
  const path: Omit<Frame, "at">[] = [{}, {}, { y: -24 }, { x: -60, y: -34 }, { x: -190, y: -6 }, { x: -262, y: 22 }, { x: -262, y: 22, sx: -1 }, { x: -150, y: 2, sx: -1 }, { x: 62, y: -30, sx: -1 }, { x: 92, y: -32, sx: -1 }, { x: 92, y: -32 }, { x: 24, y: -28 }, { y: -20 }, {}, {}];
  const times = [0, 0.1, 0.16, 0.23, 0.36, 0.45, 0.48, 0.58, 0.74, 0.78, 0.81, 0.87, 0.91, 0.97, 1];
  const frames = path.map((p, i): Frame => ({ at: times[i], x: 0, y: 0, sx: 1, ...p }));
  const front: Box = [30, 30, 7, 31, 31, 8];
  const move = { ms: 30000, frames, pivot: [px, py - 10] as Pt };
  return [
    { b: [x - 0.78, y - 0.78, z, x + 0.78, y + 0.78, z + 0.01], s: pad },
    { b: front, s, view: [px - 18, py - 28, px + 40, py + 2], move },
    { b: [30, 30, 8.1, 31, 31, 8.2], s: rotor, view: [px - 27, py - 27, px + 27, py - 19.8], move: { ...move, beat: "whirl" } },
  ];
}

/** Chafariz: o jato do meio e as gotas em volta. */
function fountain(cx: number, cy: number): Piece[] {
  const water = isNight() ? "#8fd6ff" : "#a9e2ee";
  let s = prism(circ(cx, cy, 1.02, 30), 0, 0.26, "#e6dccb", { topColor: "#f7f0e2" }) + flat(circ(cx, cy, 0.88, 30), 0.24, isNight() ? "#3f8fd0" : S("#62bfd6")) + flat(circ(cx, cy, 0.62, 26), 0.24, isNight() ? "#62b4ee" : S("#86d3e2"));
  s += prism(circ(cx, cy, 0.14, 12), 0.24, 0.62, "#e6dccb") + prism(circ(cx, cy, 0.38, 20), 0.6, 0.7, "#e6dccb", { topColor: "#f7f0e2" }) + flat(circ(cx, cy, 0.31, 18), 0.7, isNight() ? "#62b4ee" : S("#86d3e2"));
  const top = P(cx, cy, 0.72);
  const arc = (k: number, r: number, up: number, z: number): ((t: number) => Pt) => {
    const a = k * TAU;
    const [x1, y1] = P(cx + r * Math.cos(a), cy + r * Math.sin(a), z);
    return (t) => [top[0] + (x1 - top[0]) * t, top[1] + (y1 - top[1]) * t - up * 4 * t * (1 - t)];
  };
  const jets = Array.from({ length: 8 }, (_, i) => arc((i + 0.5) / 8, 0.68, 17, 0.26));
  const spray = jets.map((at) => line(Array.from({ length: 9 }, (_, i) => at(i / 8)), water, 1.5)).join("");
  const core = `<path d="M${f(top[0] - 2.6)} ${f(top[1])}Q${f(top[0] - 1.4)} ${f(top[1] - 20)} ${f(top[0])} ${f(top[1] - 34)}Q${f(top[0] + 1.4)} ${f(top[1] - 20)} ${f(top[0] + 2.6)} ${f(top[1])}Z" fill="${water}"/>` + circle(top[0], top[1] - 34, 2.2, "#ffffff", ' opacity=".9"') + circle(top[0] - 2.4, top[1] - 29, 1.5, "#ffffff", ' opacity=".8"') + circle(top[0] + 2.6, top[1] - 27, 1.4, "#ffffff", ' opacity=".8"');
  const near: Box = [cx - 0.5, cy + 1.03, 0.3, cx + 0.5, cy + 1.05, 1.6];
  return [
    { b: [cx - 1.02, cy - 1.02, 0, cx + 1.02, cy + 1.02, 0.7], s: s + `<g opacity=".55">${spray}</g>`, sh: shadow(circ(cx, cy, 1.02, 16), 0.4), pool: [...P(cx, cy), 84, 42], glow: [top[0], top[1] - 8, 46] },
    { b: near, s: core, view: [top[0] - 6, top[1] - 38, top[0] + 6, top[1] + 1], move: { ms: 900, swing: true, soft: true, pivot: top, frames: [{ at: 0, sy: 1 }, { at: 1, sy: 0.84 }] } },
    ...jets.map((at, i): Piece => {
      const [x0, y0] = at(0);
      return { b: near, only: "life", s: circle(x0, y0, 1.5, "#ffffff"), view: around(x0, y0, 2), move: loop(1150, (t) => ({ x: at(t)[0] - x0, y: at(t)[1] - y0, o: t < 0.04 || t > 0.97 ? 0 : 0.95 }), { n: 10, from: (i * 0.37) % 1 }) };
    }),
    ...[[-0.4, 0.55], [0.55, 0.35]].map(([a, b], i): Piece => {
      const [px, py] = P(cx + a, cy + b, 0.24);
      return { b: near, s: ellipse(px, py, 6, 2.4, "none", ` stroke="#ffffff" stroke-width="1" opacity=".8"`), view: [px - 8, py - 4, px + 8, py + 4], move: glimmer(700 + i * 210, 0, 0.15) };
    }),
  ];
}

/** Banca de jornal. */
function newsstand(x: number, y: number): Piece {
  let s = box(x, y, 0, x + 0.95, y + 0.66, 0.92, "#2f8f5a");
  const L = wall("L", x, y, x + 0.95, y + 0.66);
  s += L.q(0.08, 0.3, 0.87, 0.82, isNight() ? LIT : "#4a3a3a");
  const g = rng(3);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) s += L.q(0.11 + i * 0.15, 0.33 + j * 0.24, 0.23 + i * 0.15, 0.53 + j * 0.24, ["#dc2626", "#f7c948", "#2f6db0", "#fff3dc", "#f2a0a8"][Math.floor(g() * 5)], 0.005);
  s += L.b(0.04, 0.22, 0.91, 0.28, 0, 0.18, C.wood) + box(x - 0.06, y - 0.06, 0.92, x + 1.01, y + 0.72, 1.02, "#f7c948");
  return { b: [x - 0.06, y - 0.06, 0, x + 1.01, y + 0.84, 1.02], s, sh: shadow(rect(x, y, x + 0.95, y + 0.66), 0.9), pool: [...P(x + 0.5, y + 0.9), 28, 14] };
}

/* ------------------------------------------------------------------ */
/* O que abre                                                          */
/* ------------------------------------------------------------------ */

function avenue(add: Add<ThemeStep<"avenida">>, round: number) {
  const look = LOOKS[round % LOOKS.length];
  const [c1, c2, c3, c4] = look.cars;
  const lane = { every: 24, road: [X0, X1] as Pt };
  add(null, () => footbridge("in", AREA, VIEW));
  add(null, () => [
    drive(fusca(11.9, 8.9, c1, "x", -1), "x", -1, { ...lane, seconds: 15 }), drive(fusca(4.4, 8.9, c2, "x", -1), "x", -1, { ...lane, seconds: 15 }), drive(fusca(2.3, 10.7, c3), "x", 1, { ...lane, seconds: 15 }),
    ...[2.6, 7.2, 13.6].map((x) => lamp(x, 8.42)), ...[4.0, 12.6].map((x) => lamp(x, 11.76)),
    tree(1.5, 1.5, { sc: 1.05 }), tree(14.1, 1.4, { sc: 0.95, kind: 1 }), tree(1.5, 12.9, { sc: 0.9, tone: 1 }), ipe(12.9, 13.3, { sc: 1.25, seed: 7, falling: 3 }), tree(14.5, 14.4, { sc: 0.95, kind: 2 }), ipe(3.5, 14.2, { sc: 1.15, pink: true, seed: 2, falling: 3 }),
    bush(4.8, 14.5), bush(11.4, 14.4, { tone: 1 }), bush(14.5, 12.9), bench(12.0, 12.85), newsstand(3.9, 12.5), bike(11.0, 12.75), flowers(13.9, 13.9, { n: 9, seed: 5 }),
    walk(person(6.6, 8.1, { c: C.coral, skin: "#c98d68", hair: "#2a1a18" }), "x", 5.6, 9.2, 15), walk(person(8.8, 12.05, { c: C.teal, skin: "#8a5a40", legs: "#5b6272" }), "x", 5.8, 11.2, 21), dog(12.6, 14.5, 1.1), person(5.15, 13.05, { c: C.lilac, skin: "#e0a882", hair: "#7a4a2a" }),
  ]);
  add("arborizar", () => [
    ...[1.5, 2.8, 4.1, 6.2, 7.5, 8.8, 10.1, 12.6, 13.9].map((x, i) => palm(x, 10.1, 2.15 + (i % 3) * 0.14)), ...[3.4, 6.9, 9.5, 13.2].map((x, i) => flowers(x, 10.1, { n: 8, r: 0.26, seed: 2 + i })),
  ]);
  add(null, () => [lot(1.6, 1.5, 6.1, 3.3), lot(10.8, 1.6, 13.3, 3.4)].flat(), "moradia");
  add("moradia", () => [flats(1.5, 1.3, 2.0, 1.9, { c: look.homes[0][0], accent: look.homes[0][1], floors: 5, seed: 3 }), flats(4.1, 1.2, 1.9, 1.9, { c: look.homes[1][0], accent: look.homes[1][1], floors: 6, seed: 8 }), flats(10.7, 1.3, 2.2, 2.1, { c: look.homes[2][0], accent: look.homes[2][1], floors: 5, seed: 5, bare: true })]);
  add("onibus", () => [busStop(6.0, 11.75, look.bus), drive(bus(8.2, 10.67, look.bus), "x", 1, { ...lane, seconds: 13.9 }), person(7.9, 12.1, { c: C.yellow, skin: "#c98d68", hair: "#2a1a18", legs: "#5b6272" })]);
  add(null, () => lot(6.5, 4.9, 9.0, 7.0), "cinema");
  add("cinema", () => [cinema(6.5, 4.9, look), person(7.4, 7.55, { c: C.mint, skin: "#8a5a40", hair: "#2a1a18" }), person(7.75, 7.45, { c: C.red, skin: "#e0a882", hair: "#b98a4a", legs: "#5b6272" })]);
  add(null, () => lot(10.1, 5.2, 14.0, 7.0), "museu");
  add("museu", () => museum(10.15, 5.1, look));
  add("fonte", () => [ground(plaza()), fountain(...PLAZA), bench(6.0, 12.75), bench(9.6, 14.65), tree(5.9, 14.65, { sc: 0.75, kind: 1 }), tree(10.2, 12.7, { sc: 0.75, tone: 1 }), tableSet(9.75, 13.5), person(6.5, 13.6, { c: C.blue, skin: "#c98d68", hair: "#7a4a2a" })]);
  add(null, () => lot(7.1, 1.5, 9.3, 3.5), "arranhaceu");
  add("arranhaceu", () => skyscraper(7.1, 1.35, look));
  add("helicoptero", () => helicopter(11.8, 2.35, 0.16 + 5 * 0.78 + 0.2, look.bus));
  add(null, () => lot(1.5, 4.9, 5.4, 7.4), "estadio");
  add("estadio", () => [stadium(3.5, 6.0), footbridge("out", AREA, VIEW), drive(fusca(12.5, 10.7, c4), "x", 1, { ...lane, seconds: 15 })]);
}

export const land: Land = { area: AREA, ground: avenueGround, fill: avenue, view: VIEW, clouds: [[0.87, 0.1, 1.0], [0.09, 0.16, 0.95], [0.95, 0.32, 0.7]] };
