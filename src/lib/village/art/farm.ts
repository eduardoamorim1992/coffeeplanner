/** A serra do café: morro em degraus, cachoeira, fazenda e maria-fumaça. */
import type { ThemeStep } from "../steps";
import {
  type Box, type Piece, type Pt,
  K, KR, P, S, T,
  blobShadow, box, circ, circle, cone, ellipse, f, flat, isNight, line, mix, poly, prism, rect, rng, rr, seam, shadow, wall,
} from "./engine";
import { type Add, type Area, type Land, G, curve, dirt, footbridge, ground, island, joints, meadow, rails, strip } from "./land";
import { drive, loop, rise, spin, trot, walk } from "./life";
import { C, LIT, around, bush, coffeeField, dog, door, duck, flag, flowers, gable, house, inSky, ipe, lot, person, sign, smoke, tree, win } from "./pieces";

const AREA: Area = [0.8, 0.8, 15.2, 15.2];
const [X0, Y0, X1, Y1] = AREA;
const VIEW: Land["view"] = [-420, -110, 840, 560];
const TAU = 2 * Math.PI;
/** O meio dos trilhos. */
const RAILS_Y = 14.05;

const LOOKS = [
  { barn: "#c8402f", blinds: "#2f6db0", trim: "#2f6db0", train: "#2c3550", cars: "#a83a32" },
  { barn: "#2f7f78", blinds: "#3f8a4f", trim: "#c8402f", train: "#7a2a30", cars: "#2f6b52" },
  { barn: "#b9762f", blinds: "#c8402f", trim: "#e0a63a", train: "#25523f", cars: "#c27a2c" },
  { barn: "#4a5f9e", blinds: "#e08a2f", trim: "#3f8a4f", train: "#2c3550", cars: "#2f6db0" },
];
type Look = (typeof LOOKS)[number];

/* ------------------------------------------------------------------ */
/* Morro                                                               */
/* ------------------------------------------------------------------ */

/** Os três degraus do morro: [contorno, altura de baixo, altura de cima]. */
const hill = (points: Pt[]): Pt[] => [[1, 1], ...curve(points, 0.1)];
const STEPS: [Pt[], number, number][] = [
  [hill([[9.5, 1], [9.3, 2.8], [7.9, 4.3], [6.1, 5.3], [5.2, 7.1], [3.4, 8.4], [1, 8.7]]), 0, 0.85],
  [hill([[6.9, 1], [6.7, 2.4], [5.4, 3.5], [4.1, 4.3], [3.3, 5.8], [1, 6.2]]), 0.85, 1.75],
  [hill([[4.5, 1], [4.3, 2.3], [3.5, 3.5], [2.3, 4.3], [1, 4.5]]), 1.75, 2.6],
];

/** Um degrau: grama em cima, terra do lado e a franja de grama na beirada. `below`: onde a sombra dele cai. */
function terrace([edge, z0, z1]: (typeof STEPS)[number], below: Pt[], seed: number): string {
  const g = rng(seed);
  const cut = `degrau${seed}`;
  let s = `<clipPath id="${cut}">${flat(below, z0, "#000")}</clipPath><g clip-path="url(#${cut})" opacity="${isNight() ? 0.3 : 0.17}">${shadow(edge, (z1 - z0) * 1.15, z0)}</g>` + prism(edge, z0, z1, G.soil, { topColor: G.grass }) + prism(edge, z0, z0 + 0.14, G.soilD, { top: false });
  for (let i = 1; i < edge.length - 1; ) {
    const n = Math.min(2 + Math.floor(g() * 3), edge.length - 1 - i);
    const part = edge.slice(i, i + n + 1);
    const [a, b] = [part[0], part[part.length - 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, ny] = [(b[1] - a[1]) / len, -(b[0] - a[0]) / len];
    if (nx + ny > 0) {
      const drop = 0.17 + g() * 0.2;
      const c = S(G.side, K(nx, ny, 0));
      s += poly([...part.map(([x, y]) => P(x, y, z1)), ...part.map(([x, y], j) => P(x, y, z1 - drop - 0.07 * Math.sin((j / n) * Math.PI))).reverse()], c, seam(c, 0.4));
      if (g() > 0.55) s += ellipse(P(...a, z0 + 0.3 + g() * 0.2)[0], P(...a, z0 + 0.3 + g() * 0.15)[1], 2.6, 1.7, S(g() > 0.5 ? "#d6a274" : "#8f5a39", K(nx, ny, 0)), ' opacity=".8"');
    }
    i += n;
  }
  return s;
}
function tufts(points: Pt[], z: number): string {
  return points.map(([x, y]) => {
    const [px, py] = P(x, y, z);
    return `<path d="M${f(px - 2.4)} ${f(py - 2.2)}L${f(px - 0.8)} ${f(py)}L${f(px)} ${f(py - 3.4)}L${f(px + 0.9)} ${f(py)}L${f(px + 2.6)} ${f(py - 2)}" fill="none" stroke="${T("#7fae4d")}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`;
  }).join("");
}

function hillsGround(area: Area): string {
  let s = island(area, 31);
  s += flat(rr(1.25, 9.5, 4.75, 12.75, 0.4), 0, S("#b6d878", 0.06));
  s += meadow([1, 1, 15, 15], 88, 23, [[1, 1, 9.4, 8.6], [10.3, 1.4, 14.2, 7], [10.6, 9.8, 14.8, 13], [5, 8.6, 7.6, 10.8], [1, 13.4, 15, 14.8]]);
  s += dirt([[1.0, 15.0], [1.7, 14.2], [2.6, 13.25], [4.9, 12.9], [7.0, 11.9], [8.6, 10.6], [9.9, 9.2], [10.15, 7.6], [9.9, 6.0], [10.0, 4.7], [11.4, 4.15], [13.6, 4.1], [14.7, 2.8], [15, 1]], 0.85, 9);
  STEPS.forEach((step, i) => (s += terrace(step, i ? STEPS[i - 1][0] : rect(...area), 40 + i)));
  return s + tufts([[8.4, 1.6], [7.6, 3.6], [2.2, 7.9], [4.6, 6.0]], 0.85) + tufts([[5.6, 1.7], [1.6, 5.4], [3.6, 4.4]], 1.75) + tufts([[3.6, 1.6], [1.4, 3.6]], 2.6);
}

/** Araucária, o pinheiro da serra: tronco alto e a copa aberta como um candelabro. */
function araucaria(x: number, y: number, z = 0, h = 2.3, k = 1): Piece {
  const [px, py] = P(x, y, z);
  const top = P(x, y, z + h)[1];
  const greens = [T("#2c6146"), T("#3a7d55"), T("#58a06a")];
  let s = line([[px, py], [px, top - 2]], S("#8a5f45"), 3.2 * k) + line([[px + 0.9 * k, py], [px + 0.9 * k, top]], S("#6f4835"), 1.2 * k);
  const arm = (dx: number, up: number, r: number) => {
    const [ex, ey] = [px + dx * k, top - up * k];
    return `<path d="M${f(px)} ${f(top + 7 * k)}Q${f(px + dx * 0.7 * k)} ${f(top + 6 * k)} ${f(ex)} ${f(ey)}" fill="none" stroke="${greens[0]}" stroke-width="${f(1.4 * k)}"/>` + ellipse(ex, ey + 0.8 * k, r * k, r * 0.55 * k, greens[0]) + ellipse(ex - 0.5 * k, ey - 0.3 * k, r * 0.86 * k, r * 0.46 * k, greens[1]) + ellipse(ex - 1.2 * k, ey - 1.1 * k, r * 0.5 * k, r * 0.26 * k, greens[2]);
  };
  for (const [dx, up, r] of [[-21, 5, 6], [21, 5, 6], [-13, 7, 6.4], [13, 7, 6.4], [-6, 9, 6.6], [6.5, 9, 6.6], [0, 11, 6.8]]) s += arm(dx, up, r);
  for (const [dx, up, r] of [[-10, -6, 4.2], [10, -7, 4]]) s += arm(dx, up, r);
  return { b: [x - 0.2, y - 0.2, z, x + 0.2, y + 0.2, z + h + 0.4], s, sh: z ? "" : blobShadow(x, y, 0.62 * k, h * 0.8), view: [px - 29 * k, top - 17 * k, px + 29 * k, py + 2] };
}

/* ------------------------------------------------------------------ */
/* Água                                                                */
/* ------------------------------------------------------------------ */

const WATER = ["#48acc9", "#7fd0e0", "#c9f0f2"];
const STREAM: Pt[] = [[7.1, 6.0], [8.0, 7.1], [9.2, 7.85], [10.8, 8.35], [12.9, 8.75], [X1, 9.1]];
/** O pedaço da beirada de um degrau mais perto de um ponto. */
function lip(step: number, [x, y]: Pt, half: number): Pt[] {
  const edge = STEPS[step][0];
  const d = edge.map(([a, b]) => Math.hypot(a - x, b - y));
  const at = d.indexOf(Math.min(...d));
  return edge.slice(at - half, at + half + 1);
}
const UPPER = lip(1, [4.75, 3.9], 2);
const LOWER = lip(0, [6.6, 4.95], 2);

/** O riacho: cai do morro em dois saltos, passa pela fazenda e despenca da beira da ilha. */
function river(): string {
  const mid = (p: Pt[]) => p[Math.floor(p.length / 2)];
  const over = curve([mid(UPPER), [5.5, 4.55], mid(LOWER)]);
  const ribbon = (w: number, c: string, z: number, points: Pt[]) => flat(strip(points, w), z, S(c, 0.04));
  let s = flat(strip(over, 0.95), 0.85, S("#d9c39a", 0.05)) + ribbon(0.74, WATER[0], 0.85, over) + ribbon(0.42, WATER[1], 0.85, over);
  s += flat(strip(STREAM, 1.2), 0, S("#d9c39a", 0.05)) + flat(circ(7.25, 6.05, 0.92, 24), 0, S("#d9c39a", 0.05)) + ribbon(0.94, WATER[0], 0, STREAM) + flat(circ(7.25, 6.05, 0.78, 24), 0, S(WATER[0], 0.04)) + ribbon(0.52, WATER[1], 0, STREAM) + flat(circ(7.25, 6.05, 0.5, 20), 0, S(WATER[1], 0.05));
  for (const [x, y, r] of [[8.25, 6.55, 3], [7.55, 7.35, 2.4], [11.6, 8.05, 2.6], [12.2, 9.2, 3], [14.2, 8.45, 2.4]]) s += ellipse(...P(x, y), r * 1.3, r * 0.8, S("#a99d93")) + ellipse(P(x, y)[0] - 0.6, P(x, y)[1] - 0.9, r * 0.9, r * 0.5, S("#c9beb2"));
  // A queda na beira da ilha, que some no ar.
  const m = wall("R", X0, Y0, X1, Y1);
  const [a, b] = [Y1 - 9.55, Y1 - 8.65];
  const [p, q, r, t] = [m.m(a, 0), m.m(b, 0), m.m(b, -2), m.m(a, -2)];
  s += `<linearGradient id="queda" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="${S(WATER[1], KR)}"/><stop offset="1" stop-color="${S(WATER[1], KR)}" stop-opacity="0"/></linearGradient>` + poly([p, q, r, t], "url(#queda)");
  return s + m.l([[a + 0.2, -0.05], [a + 0.2, -0.9]], WATER[2], 1.4) + m.l([[a + 0.55, -0.1], [a + 0.55, -1.15]], WATER[2], 1.1);
}
/** A água que cai de um degrau, com os riscos descendo e a espuma embaixo. */
function falls(edge: Pt[], z0: number, z1: number): Piece[] {
  const [a, b] = [edge[0], edge[edge.length - 1]];
  const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const box0: Box = [mid[0], mid[1], z0, mid[0] + 0.3, mid[1] + 0.3, z1];
  const fall = (z1 - z0) * 29.4;
  const sheet = poly([...edge.map(([x, y]) => P(x, y, z1 + 0.01)), ...[...edge].reverse().map(([x, y]) => P(x, y, z0))], S(WATER[1], 0.06)) + poly([...edge.map(([x, y]) => P(x, y, z1)), ...[...edge].reverse().map(([x, y]) => P(x, y, z1 - 0.08))], S(WATER[2], 0.1));
  const spots = [0.14, 0.38, 0.6, 0.84].map((t): Pt => P(b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t, z1));
  const streak = ([x, y]: Pt, len: number) => line([[x, y], [x, y + len]], T("#ffffff"), 1.5);
  const [fx, fy] = P(mid[0] + 0.1, mid[1] + 0.1, z0);
  const foam = [[-9, 0, 4], [-3, 2, 4.8], [4, 0.5, 4.4], [10, -2.5, 3.6]].map(([dx, dy, r]) => ellipse(fx + dx, fy + dy, r, r * 0.62, T("#ffffff"), ' opacity=".9"')).join("");
  return [
    { b: [mid[0] - 0.01, mid[1] - 0.01, z0, mid[0], mid[1], z1], s: sheet, view: [P(...b)[0] - 2, P(...mid, z1)[1] - 12, P(...a)[0] + 2, P(...mid, z0)[1] + 12] },
    { b: box0, only: "still", s: spots.map((p, i) => streak([p[0], p[1] + 3 + (i % 2) * 7], fall * 0.5)).join("") },
    ...spots.map(([x, y], i): Piece => ({
      b: box0, only: "life", s: streak([x, y], 8), view: [x - 1, y - 1, x + 1, y + 9],
      move: { ms: 820 + (i % 3) * 120, from: (i * 0.37) % 1, frames: [{ at: 0, y: 0, o: 0.2 }, { at: 0.2, y: fall * 0.14, o: 0.95 }, { at: 1, y: fall - 7, o: 0.7 }] },
    })),
    { b: box0, s: foam, view: [fx - 15, fy - 6, fx + 15, fy + 6], move: { ms: 620, swing: true, soft: true, pivot: [fx, fy], frames: [{ at: 0, sx: 1, sy: 1 }, { at: 1, sx: 1.1, sy: 1.18 }] } },
  ];
}
/** Os reflexos descendo o riacho. */
function current(): Piece[] {
  const way = curve(STREAM);
  return [3, 9, 15, 20].map((i, k): Piece => {
    const [a, b] = [way[i], way[Math.min(way.length - 1, i + 5)]];
    const [p, q] = [P(...a), P(...b)];
    return {
      b: [a[0], a[1], -0.1, a[0] + 0.1, a[1] + 0.1, 0], view: [p[0] - 8, p[1] - 4, p[0] + 8, p[1] + 4],
      s: `<path d="M${f(p[0] - 6)} ${f(p[1] - 1)}q3.5 -1.4 6.5 .8t6 1.6" fill="none" stroke="${T("#ffffff")}" stroke-width="1.2" stroke-linecap="round"/>`,
      move: { ms: 3000, from: (k * 0.29 + 0.2) % 1, frames: [{ at: 0, x: (p[0] - q[0]) / 2, y: (p[1] - q[1]) / 2, o: 0 }, { at: 0.35, x: (p[0] - q[0]) * 0.15, y: (p[1] - q[1]) * 0.15, o: 0.9 }, { at: 1, x: (q[0] - p[0]) / 2, y: (q[1] - p[1]) / 2, o: 0 }] },
    };
  });
}
/** Ponte de tábuas sobre o riacho. */
function plankBridge(): Piece {
  const [x0, x1, y0, y1] = [9.78, 10.52, 7.5, 8.85];
  const post = (x: number, y: number) => line([P(x, y, 0.1), P(x, y, 0.46)], S(C.woodD), 2);
  const rail = (x: number) => line([P(x, y0 + 0.1, 0.42), P(x, y1 - 0.1, 0.42)], S(C.wood), 1.8);
  const back = [y0 + 0.1, (y0 + y1) / 2, y1 - 0.1];
  const planks: [Pt, Pt][] = [];
  for (let y = y0 + 0.15; y < y1; y += 0.15) planks.push([[x0, y], [x1, y]]);
  const s = back.map((y) => post(x0 + 0.05, y)).join("") + rail(x0 + 0.05) + box(x0, y0, 0.02, x1, y1, 0.12, "#c48a55") + `<g transform="translate(0 ${f(P(0, 0, 0.12)[1])})">${joints(planks, S("#9a623d"), 0.7)}</g>` + back.map((y) => post(x1 - 0.05, y)).join("") + rail(x1 - 0.05);
  return { b: [x0, y0, 0, x1, y1, 0.12], s, view: [P(x0, y1)[0] - 2, P(x0, y0, 0.5)[1] - 3, P(x1, y0)[0] + 2, P(x1, y1)[1] + 2] };
}

/* ------------------------------------------------------------------ */
/* Construções                                                         */
/* ------------------------------------------------------------------ */

type Hall = { z?: number; h: number; rise: number; c: string; roof: string; trim?: string; profile?: Pt[] };
/** Construção com a cumeeira ao longo de y: o oitão fica virado para a esquerda da tela. */
function hall(x0: number, y0: number, x1: number, y1: number, { z = 0, h, rise: up, c, roof, trim = C.white, profile = [[0, 0], [0.5, 1], [1, 0]] }: Hall): string {
  const e = 0.13;
  const w = x1 - x0 + 2 * e;
  const at = ([u, v]: Pt, y: number) => P(x0 - e + u * w, y, z + h - 0.1 + v * (up + 0.1));
  const L = wall("L", x0, y0, x1, y1, z);
  let s = box(x0, y0, z, x1, y1, z + h, c, { top: false });
  const slopes = profile.slice(1).map((b, i): string => {
    const a = profile[i];
    const [dx, dz] = [(b[0] - a[0]) * w, (b[1] - a[1]) * up];
    const len = Math.hypot(dx, dz);
    const tone = S(roof, K(-dz / len, 0, dx / len));
    let grooves = "";
    for (let y = y0 + 0.1; y < y1 + e; y += 0.17) grooves += `M${at(a, y).map(f).join(" ")}L${at(b, y).map(f).join(" ")}`;
    return poly([at(a, y1 + e), at(b, y1 + e), at(b, y0 - 0.04), at(a, y0 - 0.04)], tone, seam(tone)) + `<path d="${grooves}" stroke="${S(mix(roof, "#3a1a2a", 0.4), K(-dz / len, 0, dx / len))}" stroke-width=".9" opacity=".45"/>`;
  });
  s += slopes.join("") + L.p([[0, h], ...profile.map(([u, v]): Pt => [Math.max(0, Math.min(x1 - x0, u * w - e)), h - 0.1 + v * (up + 0.1)]), [x1 - x0, h]], c);
  return s + line(profile.map((p) => at(p, y1 + e)), S(trim, -0.02), 2.6) + line([at(profile[profile.length - 1], y1 + e), at(profile[profile.length - 1], y0 - 0.04)], S(trim, KR), 1.6);
}

/** Casa da fazenda, com a varanda na frente. */
function farmhouse(x: number, y: number, look: Look): Piece[] {
  const [w, d] = [3.3, 1.75];
  const y1 = y + d;
  const v = 0.85;
  let s = box(x - 0.1, y1, 0, x + w + 0.1, y1 + v, 0.1, "#e5d3b3") + box(x + w / 2 - 0.35, y1 + v, 0, x + w / 2 + 0.35, y1 + v + 0.18, 0.05, "#e5d3b3");
  // Cadeira de balanço e gente na varanda.
  s += person(x + 0.62, y1 + 0.42, { z: 0.1, c: C.coral, skin: "#c98d68", hair: "#e8e2da" }).s + box(x + 2.5, y1 + 0.3, 0.1, x + 3.0, y1 + 0.5, 0.3, C.wood);
  const posts = Array.from({ length: 6 }, (_, i) => x - 0.04 + (i * (w + 0.08)) / 5);
  const rail = (a: number, b: number) => line([P(a, y1 + v - 0.06, 0.36), P(b, y1 + v - 0.06, 0.36)], S(C.white), 1.3) + Array.from({ length: 5 }, (_, i) => a + ((i + 0.5) * (b - a)) / 5).map((u) => line([P(u, y1 + v - 0.06, 0.12), P(u, y1 + v - 0.06, 0.36)], S(C.white), 0.8)).join("");
  s += rail(posts[0], posts[2]) + rail(posts[3], posts[5]) + posts.map((u) => line([P(u, y1 + v - 0.06, 0.1), P(u, y1 + v - 0.06, 0.92)], S(C.white), 2.4)).join("");
  const r = (a: number, b: number, z: number) => P(a, y1 + b, z);
  const [a, b] = [x - 0.2, x + w + 0.2];
  s += poly([r(a, 0.1, 1.06), r(b, 0.1, 1.06), r(b, v + 0.14, 0.86), r(a, v + 0.14, 0.86)], S(C.tile, 0.14)) + poly([r(a, v + 0.14, 0.86), r(b, v + 0.14, 0.86), r(b, v + 0.14, 0.79), r(a, v + 0.14, 0.79)], S(C.tileD));
  let grooves = "";
  for (let u = a + 0.17; u < b; u += 0.17) grooves += `M${r(u, 0.1, 1.06).map(f).join(" ")}L${r(u, v + 0.14, 0.86).map(f).join(" ")}`;
  s += `<path d="${grooves}" stroke="${S(mix(C.tile, "#5a1f1a", 0.42), 0.05)}" stroke-width=".9" opacity=".5"/>`;
  return [
    house(x, y, w, d, { c: "#fffaf0", shutters: look.blinds, door: look.blinds, seed: 6 }),
    { b: [x - 0.1, y1 + 0.06, 0, x + w + 0.1, y1 + v + 0.14, 1.06], s, sh: shadow(rect(x - 0.1, y1, x + w + 0.1, y1 + v), 0.9), pool: [...P(x + w / 2, y1 + v), 70, 34] },
    smoke(x + 0.7, y + 0.45, 1.95, { k: 0.9 }),
    { b: [x + 0.55, y + 0.3, 1.4, x + 0.8, y + 0.55, 1.95], s: box(x + 0.55, y + 0.3, 1.45, x + 0.8, y + 0.55, 1.95, "#c98a6a") + box(x + 0.51, y + 0.26, 1.95, x + 0.84, y + 0.59, 2.02, C.white) },
  ].flat() as Piece[];
}

/** Celeiro, com o silo e os fardos de feno. */
function barn(x: number, y: number, look: Look): Piece[] {
  const [w, d, h] = [2.0, 1.75, 1.0];
  const [x1, y1] = [x + w, y + d];
  let s = hall(x, y, x1, y1, { h, rise: 1.05, c: look.barn, roof: "#6b6f86", profile: [[0, 0], [0.17, 0.58], [0.5, 1], [0.83, 0.58], [1, 0]] });
  const L = wall("L", x, y, x1, y1);
  const R = wall("R", x, y, x1, y1);
  for (let u = 0.2; u < w; u += 0.2) s += L.l([[u, 0], [u, h + (u < 0.35 || u > 1.65 ? 0.25 : 0.55)]], mix(look.barn, "#2a1020", 0.25), 0.6);
  for (let u = 0.2; u < d; u += 0.2) s += R.l([[u, 0], [u, h - 0.12]], mix(look.barn, "#2a1020", 0.25), 0.6);
  // Portão com os xis brancos e a janelinha do feno.
  s += L.q(0.52, 0, 1.48, 0.98, C.white, 0.01) + L.q(0.58, 0, 0.98, 0.92, mix(look.barn, "#2a1020", 0.12), 0.015) + L.q(1.02, 0, 1.42, 0.92, mix(look.barn, "#2a1020", 0.12), 0.015);
  for (const u of [0.58, 1.02]) s += L.l([[u, 0], [u + 0.4, 0.92]], C.white, 1.5, 0.02) + L.l([[u + 0.4, 0], [u, 0.92]], C.white, 1.5, 0.02);
  s += L.q(0.76, 1.18, 1.24, 1.6, C.white, 0.01) + L.q(0.82, 1.18, 1.18, 1.54, isNight() ? LIT : "#5b3a30", 0.015) + L.c(0.94, 1.26, 0.1, "#e9c25a", 0.02) + L.c(1.08, 1.25, 0.1, "#d9ac44", 0.02);
  s += win(R, 0.42, 0.36, 0.34, 0.34, { sill: false }) + win(R, 1.05, 0.36, 0.34, 0.34, { sill: false });
  const [sx, sy, r, top] = [x - 0.5, y + 0.45, 0.42, 2.15];
  let silo = prism(circ(sx, sy, r, 24), 0, top, "#dfe3ea", { top: false });
  for (let v = 0.3; v < top; v += 0.34) silo += line(circ(sx, sy, r, 24).filter(([a, b]) => a - sx + b - sy > -0.05).sort((a, b) => a[0] - a[1] - (b[0] - b[1])).map(([a, b]) => P(a, b, v)), S("#b4bccb"), 0.8);
  const [dx, dy] = P(sx, sy, top);
  silo += `<path d="M${f(dx - r * 33.9)} ${f(dy)}A${f(r * 33.9)} ${f(r * 32)} 0 0 1 ${f(dx + r * 33.9)} ${f(dy)}A${f(r * 33.9)} ${f(r * 17)} 0 0 1 ${f(dx - r * 33.9)} ${f(dy)}Z" fill="${S(look.barn, 0.1)}"/>` + ellipse(dx - 5, dy - 5, 2.4, 3.4, S("#ffffff"), ' opacity=".4"');
  const bale = (a: number, b: number, z: number): Piece => {
    const m = wall("L", a, b, a + 0.4, b + 0.34, z);
    return { b: [a, b, z, a + 0.4, b + 0.34, z + 0.28], s: box(a, b, z, a + 0.4, b + 0.34, z + 0.28, "#e9c25a") + m.l([[0.12, 0], [0.12, 0.28]], "#b98a3a", 1) + m.l([[0.28, 0], [0.28, 0.28]], "#b98a3a", 1), sh: z ? "" : shadow(rect(a, b, a + 0.4, b + 0.34), 0.3) };
  };
  return [
    { b: [x, y, 0, x1, y1 + 0.1, h + 1.05], s, sh: shadow(rect(x, y, x1, y1), 1.5), pool: [...P(x + 1, y1 + 0.35), 46, 22] },
    { b: [sx - r, sy - r, 0, sx + r, sy + r, top + 0.4], s: silo, sh: shadow(circ(sx, sy, r, 12), top) },
    bale(x + 0.02, y1 + 0.3, 0), bale(x - 0.42, y1 + 0.24, 0), bale(x - 0.2, y1 + 0.27, 0.28),
  ];
}

/** Casa do moinho, com a roda na parede do riacho. */
function mill(x: number, y: number): Piece[] {
  const [x1, y1] = [x + 1.15, y + 0.95];
  let s = hall(x, y, x1, y1, { h: 1.05, rise: 0.55, c: "#e9dcc6", roof: "#b9674a" }) + box(x, y, 0, x1, y1, 0.3, "#b9ada2", { top: false });
  const R = wall("R", x, y, x1, y1);
  s += door(R, 0.3, 0.36, 0.72, "#7a4a2f") + wall("L", x, y, x1, y1).c(0.575, 1.18, 0.13, isNight() ? LIT : "#8fc3d8", 0.01);
  const [cx, cy, cz, r] = [x + 0.56, y1 + 0.16, 0.6, 0.72];
  const at = (a: number, q: number, dy = 0): Pt => P(cx + q * Math.cos(a), cy + dy, cz + q * Math.sin(a));
  const hub = at(0, 0);
  const ring = (q: number, dy: number) => Array.from({ length: 37 }, (_, i) => at((i / 36) * TAU, q, dy));
  let w = line(ring(r, 0), S(C.woodD), 2.4) + line(ring(r * 0.72, 0), S(C.woodD), 1.5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    w += line([at(a, 0), at(a, r)], S(C.wood), 1.5) + poly([at(a, r * 0.72), at(a, r * 1.1), at(a, r * 1.1, 0.2), at(a, r * 0.72, 0.2)], S(i % 2 ? "#a86a3d" : "#c48a55"));
  }
  w += line(ring(r, 0.2), S(C.wood, 0.1), 2.2) + line(ring(r * 0.72, 0.2), S(C.wood, 0.1), 1.3) + circle(...at(0, 0, 0.2), 3, S(C.woodD));
  const size: Box = [cx - r, cy, 0, cx + r, cy + 0.2, cz + r];
  const splash = P(cx + 0.15, cy + 0.25, 0.02);
  return [
    { b: [x, y, 0, x1, y1, 1.6], s, sh: shadow(rect(x, y, x1, y1), 1.2) },
    { b: size, s: w, view: [hub[0] - r * 24 - 8, hub[1] - 36, hub[0] + r * 24 + 4, hub[1] + 38], move: spin(-12000, [hub[0] - 2.4, hub[1] + 1.2], "L") },
    { b: [cx - 0.2, cy + 0.21, 0, cx + 0.4, cy + 0.3, 0.1], s: [[-8, 0, 3.4], [-2, 2.4, 4], [5, 4.4, 3.6], [11, 6, 2.8]].map(([dx, dy, q]) => ellipse(splash[0] + dx, splash[1] + dy, q, q * 0.6, T("#ffffff"), ' opacity=".9"')).join(""), view: [splash[0] - 13, splash[1] - 4, splash[0] + 15, splash[1] + 9], move: { ms: 700, swing: true, soft: true, pivot: splash, frames: [{ at: 0, sx: 1, sy: 1 }, { at: 1, sx: 1.08, sy: 1.2 }] } },
  ];
}

/** O terreiro: o café secando ao sol em leiras, e quem passa o rodo. */
function dryingYard(x0: number, y0: number, x1: number, y1: number): string {
  let s = flat(rect(x0 - 0.1, y0 - 0.1, x1 + 0.1, y1 + 0.1), 0, S("#c98a6a")) + flat(rect(x0, y0, x1, y1), 0, S("#e3b48c", 0.06));
  const tones = ["#8e3b2b", "#b4512f", "#d9973c", "#7a3526", "#c76b35"];
  const n = 6;
  const h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const [a, b] = [y0 + (i + 0.16) * h, y0 + (i + 0.84) * h];
    s += flat(rr(x0 + 0.14, a, x1 - 0.14, b, 0.1, 4), 0, S(tones[i % 5], 0.05));
    s += joints([0.3, 0.55, 0.8].map((t): [Pt, Pt] => [[x0 + 0.2, a + (b - a) * t], [x1 - 0.2, a + (b - a) * t]]), S(mix(tones[i % 5], "#ffe0b0", 0.35)), 0.8);
  }
  return s;
}
/** Quem trabalha na roça: chapéu de palha e, na mão, o rodo. */
function farmer(x: number, y: number, c: string, rake = true): Piece {
  const who = person(x, y, { c, skin: "#9b6a4c", hair: "#f0cf7f", legs: "#4a5a86" });
  const [px, py] = P(x, y);
  const hat = ellipse(px, py - 18.4, 4.6, 1.7, S("#e9c25a"));
  const tool = rake ? line([[px + 3, py - 9], [px + 11, py + 1.5]], S(C.woodD), 1.1) + line([[px + 8.6, py + 3], [px + 13.4, py + 0.6]], S(C.woodD), 1.7) : "";
  return { ...who, s: who.s + hat + tool, view: [px - 7, py - 23, px + 15, py + 5] };
}

/** Estação de trem, com a plataforma coberta. */
function station(x: number, y: number, look: Look): Piece[] {
  const [w, d, h] = [2.5, 0.95, 1.12];
  const [x1, y1] = [x + w, y + d];
  const L = wall("L", x, y, x1, y1);
  let s = box(x, y, 0, x1, y1, h, "#f4cf7a", { top: false }) + L.q(0, 0, w, 0.2, "#c9744f") + wall("R", x, y, x1, y1).q(0, 0, d, 0.2, "#c9744f");
  s += door(L, 1.05, 0.4, 0.78, look.blinds) + win(L, 0.28, 0.34, 0.4, 0.46, { a: 0.08 }) + win(L, 1.82, 0.34, 0.4, 0.46, { a: 0.08 }) + win(wall("R", x, y, x1, y1), 0.32, 0.38, 0.32, 0.42, {});
  s += gable(x, y, x1, y1, h, 0.62, "#f4cf7a");
  const b = wall("L", x + 0.42, y1 + 0.2, x1 - 0.42, y1 + 0.24, h - 0.14);
  const board = b.q(0, 0, b.w, 0.36, look.blinds) + b.l([[0.04, 0.04], [b.w - 0.04, 0.04], [b.w - 0.04, 0.32], [0.04, 0.32], [0.04, 0.04]], C.white, 0.7) + sign(b, "ESTAÇÃO", 0.1, 0.155, { width: 1.05 });
  let floor = box(x - 0.35, y1, 0, x1 + 0.9, y1 + 0.52, 0.13, "#e5d3b3") + line([P(x - 0.35, y1 + 0.46, 0.13), P(x1 + 0.9, y1 + 0.46, 0.13)], T("#f7c948"), 1.3);
  floor += box(x + 0.1, y1 + 0.08, 0.13, x + 0.62, y1 + 0.24, 0.27, C.wood);
  return [
    { b: [x, y, 0, x1, y1, h + 0.62], s, sh: shadow(rect(x, y, x1, y1), h + 0.3) },
    { b: [x - 0.35, y1 + 0.01, 0, x1 + 0.9, y1 + 0.52, 0.13], s: floor, pool: [...P(x + w / 2, y1 + 0.4), 64, 32] },
    { b: [x + 0.42, y1 + 0.2, h - 0.2, x1 - 0.42, y1 + 0.24, h + 0.3], s: board },
    person(x1 + 0.15, y1 + 0.24, { z: 0.13, c: C.teal, skin: "#e0a882", hair: "#7a4a2a" }), person(x1 + 0.52, y1 + 0.2, { z: 0.13, c: C.pink, skin: "#8a5a40", legs: "#5b6272" }),
    box2(x1 - 0.1, y1 + 0.3),
  ];
}
/** As malas na plataforma. */
function box2(x: number, y: number): Piece {
  return { b: [x - 0.1, y - 0.02, 0.13, x + 0.14, y + 0.12, 0.36], s: box(x - 0.1, y, 0.13, x + 0.14, y + 0.12, 0.32, "#a86a3d") + line([P(x - 0.02, y + 0.06, 0.32), P(x - 0.02, y + 0.06, 0.37), P(x + 0.06, y + 0.06, 0.37), P(x + 0.06, y + 0.06, 0.32)], S(C.woodD), 0.9) };
}

/** Maria-fumaça: a locomotiva (0) e os vagões. */
function steamTrain(x: number, i: number, look: Look): Piece {
  const [len, w] = [1.62, 0.62];
  const y = RAILS_Y - w / 2;
  const at = (a: number, b: number, z: number) => P(x + a, y + b, z);
  const red = "#d23b30";
  const wheel = (a: number, r: number) => circle(...at(a, w, r * 0.034), r, S("#22283c")) + circle(...at(a, w, r * 0.034), r * 0.72, S(red)) + circle(...at(a, w, r * 0.034), r * 0.3, S("#f4d9a0"));
  let s = line([at(-0.1, w / 2, 0.2), at(0, w / 2, 0.2)], S("#22283c"), 2);
  const sh = shadow(rect(x, y, x + len, y + w), 0.7);
  const b: Box = [x, y, 0, x + len, y + w, 1.2];
  if (i) {
    s += box(x, y, 0.14, x + len, y + w, 0.24, "#22283c") + box(x + 0.02, y + 0.02, 0.24, x + len - 0.02, y + w - 0.02, 0.86, look.cars, { top: false });
    const L = wall("L", x + 0.02, y + 0.02, x + len - 0.02, y + w - 0.02, 0.24);
    const R = wall("R", x + 0.02, y + 0.02, x + len - 0.02, y + w - 0.02, 0.24);
    s += L.q(0, 0.14, L.w, 0.18, "#f4d9a0") + R.q(0, 0.14, R.w, 0.18, "#f4d9a0") + R.q(0.16, 0.02, 0.42, 0.48, mix(look.cars, "#1d1230", 0.3));
    for (let k = 0; k < 5; k++) s += L.q(0.1 + k * 0.295, 0.24, 0.32 + k * 0.295, 0.5, isNight() ? LIT : "#cdeaf2") + (k % 2 ? "" : L.c(0.21 + k * 0.295, 0.31, 0.055, k ? "#8a5a40" : "#e0a882", 0.01, 10));
    s += box(x - 0.04, y - 0.04, 0.86, x + len + 0.04, y + w + 0.04, 0.95, "#f4d9a0", { topColor: mix(look.cars, "#1d1230", 0.25) }) + wheel(0.28, 4) + wheel(0.52, 4) + wheel(1.12, 4) + wheel(1.36, 4);
    return { b, s, sh };
  }
  // A fumaça fica para trás, como quem está andando.
  const [cx, cy] = at(1.3, w / 2, 1.12);
  const puffs = [[-3, -7, 5, 0.85], [-13, -15, 6.6, 0.7], [-27, -23, 8.4, 0.5], [-45, -30, 10, 0.28]].map(([dx, dy, r, o]) => circle(cx + dx, cy + dy, r, T("#ffffff"), ` opacity="${isNight() ? o * 0.5 : o}"`) + circle(cx + dx + r * 0.6, cy + dy + r * 0.3, r * 0.7, T("#ffffff"), ` opacity="${isNight() ? o * 0.5 : o}"`)).join("");
  s += box(x, y, 0.14, x + len, y + w, 0.24, red) + poly([at(len, 0.06, 0.2), at(len, w - 0.06, 0.2), at(len + 0.2, w - 0.16, 0.03), at(len + 0.2, 0.16, 0.03)], S("#f4d9a0", -0.1));
  // Caldeira: deitada, com os anéis dourados.
  const body = look.train;
  const tube = (a0: number, a1: number, r: number, c: string) => {
    const z = 0.52;
    const prof = Array.from({ length: 13 }, (_, k): Pt => [w / 2 + r * Math.cos(Math.PI * (k / 12)), z + r * Math.sin(Math.PI * (k / 12))]);
    let q = "";
    for (let k = 0; k < 12; k++) {
      const [m, n] = [prof[k], prof[k + 1]];
      const t = Math.PI * ((k + 0.5) / 12);
      const tone = S(c, K(0, Math.cos(t), Math.sin(t)));
      q += poly([at(a0, m[0], m[1]), at(a1, m[0], m[1]), at(a1, n[0], n[1]), at(a0, n[0], n[1])], tone, seam(tone));
    }
    return box(x + a0, y + w / 2 - r, 0.24, x + a1, y + w / 2 + r, z, c, { top: false }) + q + poly([...prof.map(([m, n]) => at(a1, m, n)), at(a1, w / 2 - r, 0.24), at(a1, w / 2 + r, 0.24)], S(c, KR));
  };
  s += tube(0.5, 1.54, 0.25, body) + [0.86, 1.18].map((a) => line(Array.from({ length: 11 }, (_, k): Pt => at(a, w / 2 + 0.25 * Math.cos((k / 12) * Math.PI), 0.52 + 0.25 * Math.sin((k / 12) * Math.PI))), S("#f4cf7a"), 1.7)).join("");
  s += circle(...at(1.56, w / 2, 0.5), 4.6, S("#f4cf7a", -0.1)) + circle(...at(1.56, w / 2, 0.5), 3.1, isNight() ? "#fff0b8" : S("#fff6dc"));
  const chimney0 = at(1.3, w / 2, 0.76);
  const [hx, hy] = chimney0;
  s += `<path d="M${f(hx - 2.4)} ${f(hy + 1)}L${f(hx - 4.4)} ${f(hy - 10)}H${f(hx + 4.4)}L${f(hx + 2.4)} ${f(hy + 1)}Z" fill="${S(body, -0.05)}"/>` + ellipse(hx, hy - 10, 4.4, 1.9, S("#f4cf7a")) + ellipse(hx, hy - 10, 2.9, 1.1, S("#1a1620"));
  s += circle(...at(1.02, w / 2, 0.82), 3.4, S("#f4cf7a"));
  // Cabine.
  s += box(x + 0.02, y + 0.02, 0.24, x + 0.52, y + w - 0.02, 0.98, body, { top: false }) + wall("L", x + 0.02, y, x + 0.52, y + w - 0.02, 0.24).q(0.1, 0.34, 0.4, 0.62, isNight() ? LIT : "#cdeaf2") + wall("L", x + 0.02, y, x + 0.52, y + w - 0.02, 0.24).q(0, 0.14, 0.5, 0.18, "#f4cf7a");
  s += box(x - 0.05, y - 0.05, 0.98, x + 0.58, y + w + 0.05, 1.07, red) + wheel(0.28, 5.4) + wheel(0.72, 5.4) + wheel(1.12, 5.4) + wheel(1.42, 3.4) + line([at(0.28, w + 0.01, 0.16), at(1.12, w + 0.01, 0.16)], S("#f4d9a0"), 1.5);
  return { b, s: puffs + s, sh, view: [cx - 64, cy - 44, P(x + len + 0.25, y)[0] + 2, P(x + len, y + w)[1] + 5], glow: [...at(1.56, w / 2, 0.5), 16] };
}

/** Igrejinha no alto do morro. */
function chapel(x: number, y: number, z: number, trim: string): Piece[] {
  const [w, d, h] = [1.25, 1.55, 0.95];
  const [x1, y1] = [x + w, y + d];
  const white = "#fffaf0";
  let s = hall(x, y, x1, y1, { z, h, rise: 0.62, c: white, roof: C.tile });
  const R = wall("R", x, y, x1, y1, z);
  s += R.q(0, 0, d, 0.14, trim) + R.q(0, 0, 0.07, h, trim) + [0.42, 1.0].map((u) => R.q(u - 0.14, 0.28, u + 0.14, 0.66, trim) + R.c(u, 0.66, 0.14, trim) + R.q(u - 0.09, 0.32, u + 0.09, 0.66, isNight() ? LIT : "#8fc3d8", 0.01) + lamp0(R.m(u, 0.66, 0.01), isNight() ? LIT : S("#8fc3d8", KR))).join("");
  const L0 = wall("L", x, y, x1, y1, z);
  s += L0.q(0, 0, w, 0.14, trim) + L0.q(0, 0, 0.07, h, trim) + L0.q(w - 0.07, 0, w, h, trim);
  // Torre com o sino.
  const [a, b, t] = [x + w / 2 - 0.27, y1 - 0.02, 2.0];
  let q = box(a, b, z, a + 0.54, b + 0.46, z + t, white, { top: false });
  const L = wall("L", a, b, a + 0.54, b + 0.46, z);
  const S0 = wall("R", a, b, a + 0.54, b + 0.46, z);
  q += L.q(0, 0, 0.06, t, trim) + L.q(0.48, 0, 0.54, t, trim) + S0.q(0, 0, 0.06, t, trim) + S0.q(0.4, 0, 0.46, t, trim) + L.b(-0.03, 1.2, 0.57, 1.27, 0, 0.04, trim) + S0.b(-0.03, 1.2, 0.49, 1.27, 0, 0.04, trim);
  q += door(L, 0.14, 0.26, 0.6, trim, { a: 0.12 }) + L.c(0.27, 0.95, 0.1, trim) + L.c(0.27, 0.95, 0.06, isNight() ? LIT : "#8fc3d8", 0.005);
  for (const m of [L, S0]) q += m.q(m.w / 2 - 0.13, 1.38, m.w / 2 + 0.13, 1.7, "#3a3040") + m.c(m.w / 2, 1.7, 0.13, "#3a3040") + m.c(m.w / 2, 1.58, 0.085, "#f0c040", 0.01) + m.q(m.w / 2 - 0.1, 1.48, m.w / 2 + 0.1, 1.54, "#f0c040", 0.01);
  const top = P(a + 0.27, b + 0.23, z + t + 0.62);
  q += box(a - 0.05, b - 0.05, z + t, a + 0.59, b + 0.51, z + t + 0.06, white) + cone(rect(a - 0.05, b - 0.05, a + 0.59, b + 0.51), z + t + 0.06, [a + 0.27, b + 0.23, z + t + 0.62], C.tile) + line([[top[0], top[1] + 1], [top[0], top[1] - 9]], S("#f0c040"), 1.6) + line([[top[0] - 3, top[1] - 6], [top[0] + 3, top[1] - 6]], S("#f0c040"), 1.6);
  return [
    { b: [x, y, z, x1, y1 - 0.02, z + 1.6], s }, { b: [a, b, z, a + 0.54, b + 0.46, z + t + 0.9], s: q, glow: [...P(a + 0.27, b + 0.46, z + 1.6), 26], pool: [...P(a + 0.27, b + 0.9, z), 34, 17] },
  ];
}
const lamp0 = ([x, y]: Pt, c: string) => circle(x, y, 2.3, c);

/* ------------------------------------------------------------------ */
/* Bichos                                                              */
/* ------------------------------------------------------------------ */

/** Vaca malhada. `far`: quanto passeia; 0, fica pastando. */
function cow(x: number, y: number, far: number, k = 1, spots = "#4a3a3a"): Piece {
  const [px, py] = P(x, y);
  const q = (a: number, b: number) => `${f(px + a * k)} ${f(py + b)}`;
  const coat = S("#fffaf2", 0.08);
  const eats = far === 0;
  const leg = (a: number, c: string) => line([[px + a * k, py - 5], [px + a * k, py]], c, 2);
  let s = leg(-5, S("#d9d0c6")) + leg(5, S("#d9d0c6")) + `<path d="M${q(-8.6, -11)}q${f(-3.4 * k)} 2 ${f(-2.4 * k)} 7" fill="none" stroke="${S("#d9d0c6")}" stroke-width="1.1"/>`;
  s += `<rect x="${f(px - 9)}" y="${f(py - 13)}" width="18" height="9.4" rx="4.2" fill="${coat}"/>` + leg(-6.8, coat) + leg(6.6, coat) + `<path d="M${q(-7, -13)}q${f(5 * k)} -.4 ${f(6.4 * k)} 1.6q${f(-0.6 * k)} 4 ${f(-4 * k)} 3.6q${f(-4 * k)} -1 ${f(-2.4 * k)} -5.2z" fill="${S(spots)}"/>` + ellipse(px + 3.6 * k, py - 7, 2.8, 2, S(spots)) + ellipse(px - 3 * k, py - 3.8, 2, 1.3, S("#f2b0a8"));
  const head = eats ? [10.6, -5] : [10.6, -14];
  s += `<path d="M${q(6, -12)}L${q(head[0] + 1, head[1] + 2)}L${q(head[0] - 2, head[1] + 4)}L${q(5, -6)}Z" fill="${coat}"/>` + ellipse(px + head[0] * k, py + head[1], 3.4, 2.8, coat) + ellipse(px + (head[0] + 2.6) * k, py + head[1] + 1.2, 2.2, 1.8, S("#f2b0a8"));
  s += ellipse(px + (head[0] - 2.6) * k, py + head[1] - 2, 1.9, 1, S(spots)) + circle(px + (head[0] + 0.4) * k, py + head[1] - 0.8, 0.6, "#2a1a18") + line([[px + (head[0] - 1) * k, py + head[1] - 2.4], [px + (head[0] - 0.2) * k, py + head[1] - 4.6]], S("#cdbda3"), 1);
  const size: Box = [x - 0.25, y - 0.12, 0, x + 0.25, y + 0.12, 0.5];
  const sh = ellipse(px + 3, py, 11, 3, "#17324a");
  return eats ? { b: size, s, sh } : trot({ b: size, s, sh, view: [px - 17, py - 21, px + 17, py + 3] }, "x", far, 34, [px, py]);
}
/** Arara voando sobre a serra, com a vila em movimento. */
function macaw(px: number, py: number, k: number, ms: number, from: number, wings: string): Piece {
  const q = (a: number, b: number) => `${f(px + a * k)} ${f(py + b * k)}`;
  const s = `<path d="M${q(-4, 1)}L${q(-15, 4.6)}L${q(-4.6, 2.8)}Z" fill="${T("#2f6db0")}"/>` + `<path d="M${q(-5, 0.6)}Q${q(1, -2)} ${q(6, 0)}Q${q(1, 3.6)} ${q(-5, 2.4)}Z" fill="${T(wings)}"/>` + `<path d="M${q(1.6, 0)}Q${q(-1, -6)} ${q(-7, -10)}L${q(-3, -1)}Z" fill="${T(wings)}"/><path d="M${q(-7, -10)}L${q(-2, -6)}L${q(-4.4, -3.6)}Z" fill="${T("#2f6db0")}"/><path d="M${q(-2, -6)}L${q(-0.4, -4)}L${q(-3.4, -2.4)}L${q(-4.4, -3.6)}Z" fill="${T("#f7c948")}"/>` + circle(px + 6.4 * k, py + 0.2 * k, 2 * k, T(wings)) + `<path d="M${q(7.8, -0.8)}L${q(10.4, 1)}L${q(7.6, 1.8)}Z" fill="${T("#3b2620")}"/>`;
  return {
    b: inSky(px, py), only: "life", s, view: [px - 16 * k, py - 11 * k, px + 11 * k, py + 6 * k],
    move: loop(ms, (t) => {
      const u = Math.min(1, t / 0.55);
      return { x: 430 * u, y: -34 * Math.sin(u * Math.PI) + 12 * u, sy: 1 - 0.42 * Math.abs(Math.sin(u * 40)), o: u < 0.05 || u > 0.94 ? 0 : 1 };
    }, { n: 90, pivot: [px, py], from }),
  };
}
/** Vaga-lumes, à noite. */
function fireflies(): Piece[] {
  return [[3.0, 10.6, 0.5], [4.2, 11.8, 0.4], [1.9, 12.1, 0.6], [12.4, 10.6, 0.7], [13.6, 12.2, 0.6], [8.3, 9.3, 0.5], [3.2, 7.4, 1.4], [7.8, 3.4, 1.3]].map(([x, y, z], i): Piece => {
    const [px, py] = P(x, y, z);
    return {
      b: [x, y, z, x + 0.1, y + 0.1, z + 0.1], only: "life", s: circle(px, py, 5, "#d8ff7a", ' opacity=".22"') + circle(px, py, 1.3, "#f0ffb0"), view: around(px, py, 5.5),
      move: loop(5200 + i * 730, (t) => ({ x: 9 * Math.sin(TAU * t), y: 4 * Math.sin(2 * TAU * t), o: Math.max(0, Math.sin(TAU * 2 * t + i)) }), { n: 24, from: (i * 0.23) % 1 }),
    };
  });
}
/** Fogueira: de dia, só a lenha; de noite, acesa. */
function bonfire(x: number, y: number): Piece[] {
  const [px, py] = P(x, y);
  const logs = line([[px - 6, py + 1], [px + 5, py - 2.4]], S(C.woodD), 2.6) + line([[px - 5, py - 2.4], [px + 6, py + 1]], S(C.wood), 2.6);
  const stones = Array.from({ length: 8 }, (_, i) => ellipse(px + 9 * Math.cos((i / 8) * TAU), py - 0.6 + 4.4 * Math.sin((i / 8) * TAU), 2, 1.4, S("#a99d93"))).join("");
  const size: Box = [x - 0.2, y - 0.2, 0, x + 0.2, y + 0.2, 0.3];
  if (!isNight()) return [{ b: size, s: stones + logs }];
  const flame = (k: number, c: string) => `<path d="M${f(px - 5 * k)} ${f(py - 2)}Q${f(px - 6 * k)} ${f(py - 9 * k)} ${f(px - 0.6 * k)} ${f(py - 17 * k)}Q${f(px + 0.4 * k)} ${f(py - 11 * k)} ${f(px + 3.4 * k)} ${f(py - 12 * k)}Q${f(px + 7 * k)} ${f(py - 6 * k)} ${f(px + 4.6 * k)} ${f(py - 2)}Z" fill="${c}"/>`;
  return [
    { b: size, s: stones + logs, glow: [px, py - 7, 30], pool: [px, py, 52, 26] },
    { b: [x + 0.21, y + 0.21, 0, x + 0.25, y + 0.25, 0.6], s: flame(1, "#ff8a3c") + flame(0.62, "#ffd45e"), view: [px - 8, py - 19, px + 8, py], move: { ms: 420, swing: true, soft: true, pivot: [px, py - 1], frames: [{ at: 0, sx: 1, sy: 1 }, { at: 1, sx: 0.84, sy: 1.16 }] } },
    { b: [x + 0.26, y + 0.26, 0.3, x + 0.3, y + 0.3, 1], only: "life", s: circle(px, py - 16, 1.1, "#ffc46b"), view: around(px, py - 16, 2), move: rise(1900, 0.2, [px, py - 16], [5, -22], 1) },
  ];
}

/* ------------------------------------------------------------------ */
/* O que abre                                                          */
/* ------------------------------------------------------------------ */

function hills(add: Add<ThemeStep<"serra">>, round: number) {
  const look = LOOKS[round % LOOKS.length];
  const berry = (points: Pt[], z: number) => points.map(([x, y], i) => ({ ...bush(x, y, { z, sc: 0.95, tone: i % 3 === 0 ? 2 : 0, berries: "#e2352b" }), sh: "" }));
  const row = (y: number, from: number, n: number, step = 0.48): Pt[] => Array.from({ length: n }, (_, i): Pt => [from + i * step, y]);
  add(null, () => footbridge("in", AREA, VIEW));
  add(null, () => [
    araucaria(1.5, 3.1, 2.6, 2.0, 0.9), araucaria(3.7, 1.7, 2.6, 2.2), araucaria(5.9, 1.5, 1.75, 2.1, 0.95), araucaria(1.6, 5.5, 1.75, 2.0, 0.9), araucaria(8.6, 1.5, 0.85, 2.2), araucaria(9.9, 2.2, 0, 2.5), araucaria(14.3, 3.1, 0, 2.4),
    ipe(14.5, 7.0, { sc: 1.1, seed: 4, falling: 3 }), tree(14.6, 13.0, { sc: 0.85, tone: 1 }), tree(1.6, 9.3, { sc: 0.95, kind: 1 }), bush(8.0, 8.9, { tone: 1 }), bush(11.0, 7.35), bush(13.6, 9.6, { tone: 2 }), flowers(6.6, 12.7, { n: 9, seed: 4 }),
    farmer(5.6, 12.55, C.blue, false), dog(6.6, 12.25, 1.5), isNight() ? fireflies() : [macaw(-250, 40, 1, 26000, 0.1, "#e2352b"), macaw(-268, 52, 0.85, 26000, 0.085, "#e2352b")], bonfire(6.1, 11.3),
    walk(person(8.9, 10.1, { c: C.yellow, skin: "#8a5a40", legs: "#5b6272" }), "y", 9.6, 11.0, 9),
  ]);
  add("pasto", () => [
    fenceAround(1.35, 9.9, 4.7, 12.7), cow(2.3, 10.7, 1.5), cow(3.9, 11.7, 0, -1, "#8a5a3c"), cow(2.2, 12.1, 0), cow(3.9, 10.45, 0, -1),
  ]);
  add(null, () => lot(10.5, 1.9, 13.6, 3.7), "fazenda");
  add("fazenda", () => farmhouse(10.4, 1.5, look));
  add(null, () => lot(10.9, 10.3, 14.5, 12.7), "lavoura");
  add("lavoura", () => [
    coffeeField(11.1, 10.35, 7, 4, 0.55, 0.66), berry(row(6.75, 1.5, 6), 0.85), berry(row(7.5, 1.5, 5), 0.85), berry(row(3.6, 6.3, 4), 0.85), berry(row(2.85, 7.1, 4), 0.85), berry(row(2.1, 7.5, 3), 0.85), berry(row(5.0, 1.5, 4), 1.75), berry(row(2.4, 4.9, 3), 1.75),
    farmer(14.0, 9.95, C.coral, false),
  ]);
  add("terreiro", () => [ground(dryingYard(10.7, 4.85, 13.9, 6.85)), walk(farmer(11.9, 5.85, "#ffffff"), "x", 10.9, 13.6, 18), farmer(13.3, 5.1, C.teal)]);
  add("cachoeira", () => [
    ground(river()), falls(UPPER, 0.85, 1.75), falls(LOWER, 0, 0.85), current(), plankBridge(), mill(8.7, 5.75), duck(7.3, 6.45, 1), duck(12.3, 8.75, 0.8, "#f4d68a"),
  ]);
  add(null, () => lot(5.1, 8.9, 7.3, 10.5), "celeiro");
  add("celeiro", () => barn(5.35, 8.75, look));
  add("estacao", () => [ground(rails(X0, X1, RAILS_Y, 0.2) + crossing()), station(8.9, 12.25, look)].flat());
  add("trem", () => [0, 1, 2].map((i) => drive(steamTrain(8.4 - i * 1.72, i, look), "x", 1, { seconds: 15, every: 24, road: [X0, X1] })));
  add("igrejinha", () => [chapel(2.0, 1.45, 2.6, look.trim), flag(3.55, 3.05, 2.6, { c: look.trim, h: 20 }), footbridge("out", AREA, VIEW)]);
}
/** A passagem de nível: tábuas entre os trilhos, no caminho que vem da ponte. */
function crossing(): string {
  const lines: [Pt, Pt][] = [];
  for (let y = RAILS_Y - 0.34; y < RAILS_Y + 0.36; y += 0.14) lines.push([[1.35, y], [2.3, y]]);
  return joints(lines, S("#b9814f", 0.05), 2.2);
}
/** Cerca de madeira do pasto: o fundo, os lados e a frente. */
function fenceAround(x0: number, y0: number, x1: number, y1: number): Piece[] {
  const run = (a: Pt, b: Pt): Piece => {
    const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.55);
    const at = (t: number, z: number) => P(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z);
    const s = [0.16, 0.34].map((z) => line([at(0, z), at(1, z)], S("#c48a55"), 1.5)).join("") + Array.from({ length: n + 1 }, (_, i) => line([at(i / n, 0), at(i / n, 0.44)], S("#a86a3d"), 2.2)).join("");
    return { b: [Math.min(a[0], b[0]) - 0.02, Math.min(a[1], b[1]) - 0.02, 0, Math.max(a[0], b[0]) + 0.02, Math.max(a[1], b[1]) + 0.02, 0.45], s };
  };
  return [run([x0, y0], [x1, y0]), run([x0, y0], [x0, y1]), run([x1, y0], [x1, y1]), run([x0, y1], [x1, y1])];
}

export const land: Land = { area: AREA, ground: hillsGround, fill: hills, view: VIEW, clouds: [[0.86, 0.12, 1.05], [0.08, 0.2, 0.9], [0.95, 0.33, 0.7]] };
