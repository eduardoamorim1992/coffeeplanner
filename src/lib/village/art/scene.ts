/** A vila em cada etapa: o terreno, as ruas, o lugar de cada peça e o desenho pronto para a tela. */
import { STAGE, type StepId } from "../steps";
import {
  type Piece, type Pt, type Wall,
  K, KL, KR, P, S, T,
  circ, circle, ellipse, f, flat, isNight, line, mix, paint, poly, prism, pts, rect, rng, rr, seam, setNight, shadow, wall,
} from "./engine";
import {
  C, balloon, bed, bench, bike, bush, cafe, clock, coffeeField, coreto, duck, fence, flowers, fusca, house, ipe, kombi, lamp, lot, palm, person, pond, shop, tableSet, tower, tree,
} from "./pieces";

export const SKY = { day: "#d7e9f2", night: "#121a2c" };

type Area = [number, number, number, number];
const G = {
  grass: "#a3cb69",
  grassL: "#b3d67a",
  side: "#86b554",
  soil: "#b97d50",
  soilD: "#9a623d",
  walk: "#ecdfc9",
  walkD: "#cdbda3",
  road: "#8f8c96",
  path: "#dcbd8d",
};
/** As duas ruas em cruz ocupam de A a B, em x e em y. */
const A = 7.2;
const B = 9;

/* ------------------------------------------------------------------ */
/* Terreno                                                             */
/* ------------------------------------------------------------------ */

/** A ilha: grama escorrendo sobre a terra. */
function island([x0, y0, x1, y1]: Area, seed: number): string {
  const depth = 1.25;
  const r = 0.55;
  const base = rr(x0, y0, x1, y1, r, 14);
  const g = rng(seed);
  // Camadas da terra: faixa escura embaixo, pedras no meio.
  let s = prism(base, -depth, -0.1, G.soil, { top: false }) + prism(base, -depth, -depth + 0.3, G.soilD, { top: false });
  for (const m of [wall("L", x0, y0, x1, y1), wall("R", x0, y0, x1, y1)]) {
    for (let i = 0; i < Math.round(m.w * 1.5); i++) {
      const u = r + g() * (m.w - 2 * r);
      const v = -0.62 - g() * 0.42;
      const stone = circ(u, v, 0.05 + g() * 0.07, 9).map(([a, b]): Pt => [a + (a - u) * 0.5, b]);
      s += m.p(stone, g() > 0.5 ? "#d6a274" : "#8f5a39", 0, ' opacity=".75"');
    }
  }
  s += flat(base, 0, S(G.grass, 0.06)) + prism(base, -0.18, 0, G.side, { top: false });
  // Franja de grama ondulada, que dobra a esquina da frente. Cada ponto: [x, y, para onde a borda olha].
  const edge: [number, number, number, number][] = [];
  const steps = (len: number) => Math.round(len / 0.05);
  const [w, d] = [x1 - x0 - 2 * r, y1 - y0 - 2 * r];
  for (let i = 0; i <= steps(w); i++) edge.push([x0 + r + (i * w) / steps(w), y1, 0, 1]);
  for (let i = 1; i < 16; i++) {
    const t = ((90 - (90 * i) / 16) * Math.PI) / 180;
    edge.push([x1 - r + r * Math.cos(t), y1 - r + r * Math.sin(t), Math.cos(t), Math.sin(t)]);
  }
  for (let i = 0; i <= steps(d); i++) edge.push([x1, y1 - r - (i * d) / steps(d), 1, 0]);
  for (let i = 0; i < edge.length - 1; ) {
    const n = Math.min(4 + Math.floor(g() * 5), edge.length - 1 - i);
    const drop = 0.19 + g() * 0.2;
    const part = edge.slice(i, i + n + 1);
    const low = part.map(([x, y], j) => P(x, y, -drop - 0.08 * Math.sin((j / n) * Math.PI)));
    const [, , nx, ny] = part[Math.floor(n / 2)];
    const c = S(G.side, K(nx, ny, 0));
    s += poly([...part.map(([x, y]) => P(x, y)), ...low.reverse()], c, seam(c, 0.4));
    i += n;
  }
  return s;
}

/** Tufos, moitinhas e flores espalhadas, fora das áreas ocupadas. */
function meadow([x0, y0, x1, y1]: Area, n: number, seed: number, avoid: Area[]): string {
  const g = rng(seed);
  let s = "";
  let k = 0;
  for (let i = 0; i < n * 6 && k < n; i++) {
    const x = x0 + g() * (x1 - x0);
    const y = y0 + g() * (y1 - y0);
    if (avoid.some(([a, b, c, d]) => x > a - 0.12 && x < c + 0.12 && y > b - 0.12 && y < d + 0.12)) continue;
    k++;
    const [px, py] = P(x, y);
    const t = g();
    if (t < 0.62) {
      const d = `M${f(px - 2.4)} ${f(py - 2.2)}L${f(px - 0.8)} ${f(py)}L${f(px)} ${f(py - 3.4)}L${f(px + 0.9)} ${f(py)}L${f(px + 2.6)} ${f(py - 2)}`;
      s += `<path d="${d}" fill="none" stroke="${T("#7fae4d")}" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (t < 0.86) s += ellipse(px, py, 5 + g() * 5, 2.2 + g() * 2, T(G.grassL), ' opacity=".7"');
    else s += circle(px - 1.6, py - 1, 1, T("#ffffff")) + circle(px + 1.2, py - 1.8, 1, T("#ffe27a")) + circle(px + 0.6, py + 0.6, 1, T("#ffffff"));
  }
  return s;
}

/** Vários riscos no chão, num traço só. */
const joints = (lines: [Pt, Pt][], c: string, w: number, extra = "") =>
  `<path d="${lines.map(([a, b]) => `M${P(...a).map(f).join(" ")}L${P(...b).map(f).join(" ")}`).join("")}" stroke="${c}" stroke-width="${w}" fill="none"${extra}/>`;

/** Quarteirão: calçada em volta e grama por dentro. */
function block(x0: number, y0: number, x1: number, y1: number): string {
  const w = 0.36;
  const lines: [Pt, Pt][] = [];
  for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.5) lines.push([[x, y0], [x, y0 + w]], [[x, y1 - w], [x, y1]]);
  for (let y = y0 + 0.5; y < y1 - 0.2; y += 0.5) lines.push([[x0, y], [x0 + w, y]], [[x1 - w, y], [x1, y]]);
  return flat(rr(x0, y0, x1, y1, 0.22), 0, S(G.walk, 0.1)) + joints(lines, T(G.walkD), 0.8) + flat(rr(x0 + w, y0 + w, x1 - w, y1 - w, 0.154), 0, S(G.grass, 0.06));
}

/** As ruas em cruz, com meio-fio, faixa do meio e faixas de pedestre, e o corte delas na borda da ilha. */
function roads([x0, y0, x1, y1]: Area): string {
  const z = -0.05;
  const col = S(G.road, 0.05);
  const strip = (a: Pt[], c: string, extra = "") => flat(a, z, c, extra);
  let s = "";
  for (const m of [wall("L", x0, y0, x1, y1), wall("R", x0, y0, x1, y1)] as Wall[]) {
    const [p, q] = m.side === "L" ? [A - x0, B - x0] : [y1 - B, y1 - A];
    const cut = "#73707c";
    s += m.q(p - 0.36, -0.12, q + 0.36, 0.004, G.walkD, 0.006) + m.q(p, -0.21, q, -0.05, cut, 0.008, seam(S(cut, m.k), 0.8));
  }
  s += strip(rect(A, y0, B, y1), col, seam(col, 0.8)) + strip(rect(x0, A, x1, B), col, seam(col, 0.8));
  const curb = (p: Pt, q: Pt, k: number) => poly([P(...p), P(...q), P(...q, z - 0.02), P(...p, z - 0.02)], S(G.walkD, k));
  s += curb([A, y0], [A, A], KR) + curb([A, B], [A, y1], KR) + curb([x0, A], [A, A], KL) + curb([B, A], [x1, A], KL);
  const mid = (A + B) / 2;
  const dashes = (from: number, to: number, at: (t: number) => Pt) => {
    let q = "";
    for (let t = from + 0.3; t < to - 0.3; t += 0.8) {
      if (t + 0.42 < A - 0.75 || t > B + 0.75) q += line([P(...at(t), z), P(...at(t + 0.42), z)], T("#f7edd9"), 1.6);
    }
    return q;
  };
  s += dashes(y0, y1, (t) => [mid, t]) + dashes(x0, x1, (t) => [t, mid]);
  const w = (B - A) / 5;
  for (let i = 0; i < 5; i++) {
    const t = A + (i + 0.22) * w;
    for (const [p, q] of [[A - 0.62, A - 0.16], [B + 0.16, B + 0.62]]) {
      s += strip(rect(t, p, t + w * 0.56, q), T("#fbf3e2")) + strip(rect(p, t, q, t + w * 0.56), T("#fbf3e2"));
    }
  }
  return s;
}

/** Caminho de terra com a borda mole. */
function dirt(points: Pt[], w: number, seed: number): string {
  const g = rng(seed);
  const last = points.length - 1;
  const side = (k: number) =>
    points.map(([x, y], i): Pt => {
      const [ax, ay] = points[Math.max(0, i - 1)];
      const [bx, by] = points[Math.min(last, i + 1)];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      const q = w / 2 + (g() - 0.5) * 0.1;
      return [x - ((by - ay) / len) * q * k, y + ((bx - ax) / len) * q * k];
    });
  const smooth = (p: Pt[]) => {
    const o: Pt[] = [];
    for (let i = 0; i < last; i++) {
      const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(last, i + 2)]];
      for (let t = 0; t < 1; t += 0.2) {
        const at = (k: 0 | 1) =>
          0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
        o.push([at(0), at(1)]);
      }
    }
    return [...o, p[last]];
  };
  return flat([...smooth(side(1)), ...smooth(side(-1)).reverse()], 0, S(G.path, 0.06));
}

/** Piso de lajotas. */
function paving(x0: number, y0: number, x1: number, y1: number, c = "#f0d9b5", step = 0.34): string {
  const lines: [Pt, Pt][] = [];
  for (let x = x0 + step; x < x1 - 0.05; x += step) lines.push([[x, y0], [x, y1]]);
  for (let y = y0 + step; y < y1 - 0.05; y += step) lines.push([[x0, y], [x1, y]]);
  return flat(rr(x0, y0, x1, y1, 0.05, 3), 0, S(c, 0.08)) + joints(lines, T(mix(c, "#8a6a4a", 0.35)), 0.7, ' opacity=".7"');
}

/** Calçada portuguesa em ondas, dentro de um círculo. */
function waves(cx: number, cy: number, r: number): string {
  const ring = circ(cx, cy, r, 48);
  let w = "";
  for (let k = -9; k <= 9; k++) {
    const top = Array.from({ length: 45 }, (_, i): Pt => {
      const t = -r + (2 * r * i) / 44;
      return [cx + t, cy + k * 0.42 + 0.13 * Math.sin(t * 4.4)];
    });
    w += flat([...top, ...top.map(([x, y]): Pt => [x, y + 0.19]).reverse()], 0, T("#6d7387"));
  }
  const clip = pts(ring.map(([x, y]) => P(x, y)));
  return (
    flat(circ(cx, cy, r + 0.14, 48), 0, S(G.walkD, 0.05)) +
    flat(ring, 0, S("#f7efe0", 0.08)) +
    `<clipPath id="ondas"><polygon points="${clip}"/></clipPath><g clip-path="url(#ondas)" opacity=".8">${w}</g>`
  );
}

/* ------------------------------------------------------------------ */
/* O que tem em cada etapa                                             */
/* ------------------------------------------------------------------ */

/** Uma peça e a etapa em que ela apareceu. */
type Item = Piece & { at: number };
/**
 * Põe o que a etapa `from` traz (sem etapa: o que a ilha já tinha ao crescer),
 * até a etapa `until` pôr outra coisa no lugar.
 */
type Add = (from: StepId | null, make: () => Piece | Piece[], until?: StepId) => void;
/** Só o chão, sem nada em pé. */
const ground = (g: string): Piece => ({ b: [0, 0, 0, 0, 0, 0], s: "", g });

const BARISTA = { c: "#ffffff", apron: true, skin: "#b97a56" };

/** O começo: a cafeteria, os caminhos de terra e dois terrenos. */
function village(add: Add) {
  add(null, () => cafe(3.9, 3.9, 1));
  add(null, () => person(6.4, 5.0, BARISTA));
  add("arvores", () => [
    tree(1.5, 3.1, { sc: 1.2 }), tree(2.75, 1.5, { sc: 1.05, kind: 1, tone: 1 }), tree(2.35, 3.15, { sc: 0.85, kind: 2, tone: 2 }),
    tree(8.75, 1.75, { sc: 1.05, tone: 1 }), tree(1.6, 8.75, { kind: 1, tone: 1 }),
    bush(1.75, 1.75, { tone: 1 }), bush(3.5, 2.6), bush(1.6, 2.35), bush(8.75, 2.6, { tone: 2 }), bush(2.45, 8.8), bush(8.8, 8.8, { tone: 1 }),
  ]);
  add("jardim", () => [
    fence(3.6, 6.6, 8.75), bench(2.0, 6.7), lamp(3.35, 6.95),
    flowers(6.95, 3.7, { seed: 4, r: 0.22, n: 7 }), flowers(7.05, 2.3, { seed: 3, r: 0.18, n: 6 }),
    flowers(1.5, 6.5, { seed: 7, r: 0.2, n: 6 }), flowers(8.8, 5.6, { seed: 9, r: 0.2, n: 7 }),
  ]);
  add("mesas", () => [
    tableSet(4.45, 6.3), tableSet(5.45, 6.32, false), bike(6.75, 6.95), person(3.4, 7.75, { c: C.blue, skin: "#e0a882", hair: "#7a4a2a" }),
  ]);
  add(null, () => lot(4.1, 1.35, 6.1, 3.35), "padaria");
  add("padaria", () => shop("pao", 4.1, 1.3, 2.0, 2.05));
  add(null, () => lot(1.25, 3.95, 3.3, 5.9), "livraria");
  add("livraria", () => shop("livro", 1.35, 3.95, 2.05, 1.95));
}
function villageGround(area: Area): string {
  const c = 7.85;
  return (
    island(area, 11) +
    dirt([[1.0, c], [2.4, c + 0.05], [4.2, c - 0.1], [6.2, c + 0.05], [7.9, c], [9.2, c + 0.05]], 1.0, 5) +
    dirt([[c, 1.0], [c + 0.05, 2.6], [c - 0.08, 4.4], [c + 0.05, 6.4], [c, 7.9], [c + 0.04, 9.2]], 1.0, 7) +
    dirt([[6.3, 5.45], [6.9, 5.42], [7.6, 5.4]], 0.5, 9) +
    paving(3.75, 5.8, 6.6, 6.75) + paving(5.8, 3.75, 6.6, 5.8) +
    meadow([1.25, 1.25, 9, 9], 54, 21, [[3.7, 3.7, 6.7, 6.9], [1, 7.2, 9.9, 8.5], [7.2, 1, 8.5, 9.9], [4, 1.3, 6.2, 3.4], [1.1, 3.8, 3.3, 6]])
  );
}

/** Com as ruas: quatro quarteirões e a cafeteria maior. */
function town(add: Add) {
  // Quarteirão do café.
  add(null, () => [cafe(3.75, 3.75, 2), ...shop("pao", 4.1, 1.35, 2.0, 2.05), ...shop("livro", 1.35, 3.95, 2.05, 1.95)]);
  add(null, () => [tableSet(4.3, 6.42), tableSet(5.3, 6.42), tableSet(6.42, 4.35), bike(2.0, 6.98)]);
  add(null, () => [
    tree(1.45, 3.05, { sc: 1.25 }), tree(3.1, 1.45, { sc: 1.2, kind: 1, tone: 1 }), tree(2.5, 3.2, { kind: 2, tone: 2 }), bush(1.7, 1.7, { tone: 1 }), bush(2.6, 2.6),
  ]);
  add(null, () => [[3.5, 7.02], [7.02, 11.9], [9.55, 7.02], [12.5, 7.02], [7.02, 3.35], [12.4, 9.18], [9.18, 12.4]].map(([x, y]) => lamp(x, y)));
  add(null, () => [person(6.45, 5.35, BARISTA), person(2.6, 7.05, { c: C.yellow, skin: "#c98d68", legs: "#5b6272" })]);
  // Quarteirão das casas; o terreno do relógio fica para a etapa seguinte da ilha.
  add(null, () => [...lot(9.95, 1.75, 11.9, 3.7), tree(12.35, 2.1, { sc: 1.1, tone: 1, kind: 1 })]);
  add(null, () => lot(9.75, 4.65, 12.5, 6.4), "casas");
  add("casas", () => [
    house(9.75, 4.7, 1.45, 1.6, { c: C.pink, shutters: C.blue, door: C.blue, floors: 2, balcony: true, solo: false, seed: 4 }),
    house(11.2, 4.7, 1.45, 1.6, { c: C.yellow, shutters: C.teal, door: C.teal, seed: 6 }),
    tree(12.3, 3.6, { sc: 0.95, kind: 2 }), bush(9.75, 4.2), bush(11.0, 4.3, { tone: 1 }), person(10.75, 6.62, { c: C.teal, skin: "#e0a882", hair: "#7a4a2a" }),
  ]);
  // Cafezal e mercado.
  add(null, () => lot(1.45, 9.75, 3.75, 11.95), "cafezal");
  add("cafezal", () => [...coffeeField(1.7, 9.95, 5, 5, 0.46, 0.58), tree(5.6, 12.25, { sc: 0.9, tone: 1, kind: 1 })]);
  add(null, () => lot(4.3, 9.75, 6.3, 11.85), "mercado");
  add("mercado", () => shop("maca", 4.2, 9.75, 2.05, 2.2));
  // Praça.
  add(null, () => lot(9.75, 9.75, 12.3, 12.3), "praca");
  add("praca", () => [
    ground(square(11.1, 9.38, 12.7, 0.25, 0.5)),
    ipe(11.1, 11.1, { sc: 1.45 }),
    ...bed(9.62, 9.62, 10.4, 10.4, 3), ...bed(11.75, 11.75, 12.45, 12.45, 6, ["#f7c948", "#ffffff", "#f08c6c"]),
    bench(9.85, 11.5), bench(11.55, 9.8, "y"), tree(12.2, 10.1, { sc: 0.95 }), tree(10.0, 12.3, { sc: 0.95, kind: 1, tone: 1 }),
    person(10.35, 11.05, { c: C.coral, skin: "#9b6a4c" }),
  ]);
  add("fusca", () => [fusca(7.38, 10.3, "#79b4dc", "y"), person(7.0, 2.4, { c: C.lilac, skin: "#8a5a40", hair: "#2a1a18" })]);
}
/** Os caminhos da praça em cruz, com o canteiro redondo do ipê no meio. */
function square(c: number, from: number, to: number, half: number, step: number): string {
  const stone = "#f3e4c8";
  return (
    paving(from, c - half, to, c + half, stone, step) + paving(c - half, from, c + half, to, stone, step) +
    flat(circ(c, c, 0.95, 32), 0, S(G.walkD, 0.05)) + flat(circ(c, c, 0.85, 32), 0, S("#f7efe0", 0.08))
  );
}
/** Ruas, quarteirões e o piso da cafeteria. */
function cityGround(area: Area): string {
  const [x0, y0, x1, y1] = area;
  const m = 0.35;
  return (
    island(area, 12) + roads(area) +
    block(x0 + m, y0 + m, A, A) + block(B, y0 + m, x1 - m, A) + block(x0 + m, B, A, y1 - m) + block(B, B, x1 - m, y1 - m) +
    paving(3.6, 5.95, 6.84, 6.84) + paving(5.95, 3.5, 6.84, 6.84)
  );
}

/** A vila inteira. */
function city(add: Add) {
  const c = 12.2;
  // Quarteirão do café.
  add(null, () => cafe(3.75, 3.75, 2), "sobrado");
  add("sobrado", () => [cafe(3.75, 3.75, 3), tableSet(6.4, 6.4, false)]);
  add(null, () => [...shop("pao", 4.1, 1.05, 2.05, 2.1), ...shop("livro", 1.25, 3.95, 2.05, 1.95), tableSet(4.2, 6.42), tableSet(5.2, 6.42), tableSet(6.42, 4.3), bike(2.0, 6.98)]);
  add(null, () => [
    tree(1.0, 2.9, { sc: 1.3 }), tree(2.9, 1.1, { sc: 1.25, kind: 1, tone: 1 }), tree(2.2, 3.2, { sc: 1.1, kind: 2, tone: 2 }), tree(3.5, 2.1),
    bush(1.3, 1.3), bush(2.2, 2.0, { tone: 1 }), ipe(0.85, 6.1, { pink: true, seed: 12 }), ipe(6.15, 0.75, { sc: 0.95, pink: true, seed: 5 }),
  ]);
  // Rua das casas, relógio e escritórios.
  add(null, () => [
    house(9.75, 4.7, 1.42, 1.6, { c: C.pink, shutters: C.blue, door: C.blue, floors: 2, balcony: true, solo: false, seed: 4 }),
    house(11.17, 4.7, 1.42, 1.6, { c: C.yellow, shutters: C.teal, door: C.teal, solo: false, seed: 5 }),
    house(12.59, 4.7, 1.42, 1.6, { c: "#7fb2dd", shutters: C.white, door: C.red, floors: 2, solo: false, seed: 6 }),
    house(14.01, 4.7, 1.42, 1.6, { c: C.mint, shutters: C.coral, door: "#8a4a3a", seed: 7 }),
    tree(9.95, 0.85, { sc: 0.95, tone: 1, kind: 1 }), tree(11.85, 3.2), tree(15.2, 3.9, { sc: 0.95, kind: 2, tone: 1 }),
    bush(11.7, 1.2), bush(9.8, 3.7), bush(15.1, 0.95, { tone: 1 }),
  ]);
  add(null, () => lot(9.7, 1.45, 11.5, 3.25), "relogio");
  add("relogio", () => clock(10.0, 1.7));
  add(null, () => lot(12.65, 1.15, 14.85, 3.35), "escritorios");
  add("escritorios", () => tower("vidro", 12.6, 1.1, 2.3, 2.2));
  // Cafezal, mercado, casa e prédio.
  add(null, () => [
    ...coffeeField(1.0, 12.75, 6, 5, 0.46, 0.56), ...shop("maca", 4.2, 9.75, 2.05, 2.2),
    house(4.35, 13.0, 1.8, 1.9, { c: C.coral, shutters: C.white, door: C.navy, frontR: true, seed: 9 }),
    tree(5.0, 12.5, { sc: 0.8, kind: 1, tone: 1 }), tree(4.0, 15.15, { sc: 0.8, tone: 2 }),
    bush(3.45, 10.1), bush(3.5, 11.4, { tone: 1 }), bush(6.25, 12.55, { tone: 1 }), bush(6.2, 15.1),
  ]);
  add(null, () => lot(0.95, 9.85, 3.15, 11.95), "predio");
  add("predio", () => tower("sacadas", 0.95, 9.85, 2.2, 2.1));
  // Praça.
  add(null, () => [ground(square(c, 9.38, 15.6, 0.35, 0.35)), ipe(c, c, { sc: 1.45 }), ...lot(13.05, 13.05, 15.15, 15.15)], "coreto");
  add(null, () => [
    ...bed(10.6, 9.6, 11.5, 9.95, 3), ...bed(9.6, 10.6, 9.95, 11.5, 14), bench(10.55, 13.55), bench(13.55, 10.55, "y"), bench(9.75, 12.85),
    tree(11.1, 15.0, { sc: 0.85, kind: 1, tone: 1 }), tree(15.1, 11.2, { sc: 0.85, kind: 2 }), bush(9.75, 13.2, { tone: 1 }), bush(13.3, 9.75, { tone: 1 }),
  ]);
  add("coreto", () => [
    ground(paving(9.38, c - 0.35, 15.6, c + 0.35, "#f3e4c8", 0.35) + paving(c - 0.35, 9.38, c + 0.35, 15.6, "#f3e4c8", 0.35) + waves(c, c, 2.05) + pond(14.35, 14.35, 0.92)),
    coreto(c, c),
    ipe(10.15, 14.4, { sc: 1.25, seed: 4 }), ipe(14.6, 10.15, { sc: 1.25, seed: 9 }), palm(15.1, 12.95), palm(12.95, 15.1, 2.0),
    duck(14.1, 14.35), duck(14.6, 14.1, -1), duck(14.35, 14.75, 1, "#f7e3a0"),
    person(12.2, 11.75, { z: 0.42, c: C.navy, skin: "#9b6a4c", hair: "#b98a4a", legs: "#5b6272" }), person(12.2, 14.2, { c: C.mint, skin: "#8a5a40" }),
  ]);
  // Postes, carros e gente.
  add(null, () => [[3.5, 7.02], [0.7, 7.02], [7.02, 12.6], [7.02, 15.3], [9.55, 7.02], [15.3, 7.02], [7.02, 3.35], [7.02, 0.7], [15.3, 9.18], [9.18, 15.3]].map(([x, y]) => lamp(x, y)));
  add(null, () => fusca(7.38, 10.9, "#79b4dc", "y"));
  add(null, () => [
    person(6.45, 5.35, BARISTA), person(6.98, 2.2, { c: C.lilac, skin: "#8a5a40", hair: "#7a4a2a", legs: "#5b6272" }),
    person(11.0, 6.62, { c: C.teal, skin: "#e0a882", hair: "#2a1a18" }), person(13.9, 6.62, { c: C.yellow, skin: "#8a5a40", hair: "#b98a4a", legs: "#5b6272" }),
    person(10.35, 12.2, { c: C.coral, skin: "#9b6a4c" }), person(2.6, 7.02, { c: C.red, skin: "#c98d68", hair: "#7a4a2a", legs: "#5b6272" }),
  ]);
  add("kombi", () => [
    kombi(10.3, 8.16), fusca(2.3, 7.36, C.yellow, "x", -1), fusca(8.22, 13.3, "#ef8f7a", "y", -1),
    person(6.6, 13.9, { c: C.blue, skin: "#e0a882", hair: "#2a1a18" }), person(13.6, 12.2, { c: C.lilac, skin: "#c98d68", hair: "#b98a4a", legs: "#5b6272" }),
    person(14.9, 9.2, { c: C.pink, skin: "#e0a882", hair: "#7a4a2a", legs: "#5b6272" }), person(6.9, 9.75, { c: C.yellow, skin: "#c98d68", hair: "#2a1a18" }),
    balloon(-76, -66),
  ]);
}

/* ------------------------------------------------------------------ */
/* Quadro                                                              */
/* ------------------------------------------------------------------ */

/**
 * A ilha cresce duas vezes. `view`: o quadro, em 3 por 2, igual em todas as
 * etapas da mesma ilha. `clouds`: [x, y, tamanho] em frações do quadro.
 */
const LANDS: { from: number; area: Area; ground: (a: Area) => string; fill: (add: Add) => void; view: number[]; clouds: number[][] }[] = [
  { from: 0, area: [1, 1, 9.2, 9.2], ground: villageGround, fill: village, view: [-222, -26, 444, 296], clouds: [[0.86, 0.14, 0.75], [0.945, 0.26, 0.45], [0.1, 0.2, 0.55]] },
  { from: STAGE.ruas, area: [0.7, 0.7, 13.1, 13.1], ground: cityGround, fill: town, view: [-315, -34, 630, 420], clouds: [[0.82, 0.13, 0.95], [0.94, 0.25, 0.6], [0.11, 0.21, 0.75]] },
  { from: STAGE.vizinhos, area: [0, 0, 16, 16], ground: cityGround, fill: city, view: [-420, -110, 840, 560], clouds: [[0.64, 0.09, 1.1], [0.94, 0.27, 0.8], [0.07, 0.35, 0.8]] },
];
const landAt = (stage: number) => LANDS[stage >= LANDS[2].from ? 2 : stage >= LANDS[1].from ? 1 : 0];

/** Nuvem chapada: bolas sobre uma base reta. */
const cloud = (x: number, y: number, k: number) => {
  const puff = (r: number, dx: number, dy: number) => `a${f(r * k)} ${f(r * k)} 0 0 1 ${f(dx * k)} ${f(dy * k)}`;
  return `<path d="M${f(x - 30 * k)} ${f(y)}${puff(9, 4, -17)}${puff(14, 25, -7)}${puff(11, 19, 9)}${puff(8, 8, 15)}Z" fill="#ffffff" opacity=".75"/>`;
};
/** O céu: nuvens de dia, estrelas e lua de noite. */
function sky([x, y, w, h]: number[], clouds: number[][]): string {
  const back = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${isNight() ? SKY.night : SKY.day}"/>`;
  if (!isNight()) return back + clouds.map(([a, b, k]) => cloud(x + w * a, y + h * b, k)).join("");
  const g = rng(21);
  let s = back;
  for (let i = 0; i < 60; i++) s += circle(x + g() * w, y + g() * h * 0.5, (0.5 + g() * 0.7) * (w / 840), "#dfe7ff", ` opacity="${(0.3 + g() * 0.55).toFixed(2)}"`);
  const [mx, my, k] = [x + w * 0.87, y + h * 0.15, w / 840];
  return s + circle(mx, my, 18 * k, "#fff1c9") + circle(mx - 8 * k, my - 4.5 * k, 16 * k, SKY.night);
}

const GLOWS =
  '<defs><radialGradient id="poca"><stop offset="0" stop-color="#ffd98a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="halo"><stop offset="0" stop-color="#ffe3a0" stop-opacity=".6"/><stop offset="1" stop-color="#ffe3a0" stop-opacity="0"/></radialGradient></defs>';
const halo = (q: Item) => (isNight() && q.glow ? circle(...q.glow, "url(#halo)") : "");

function compose(stage: number) {
  const land = landAt(stage);
  const items: Item[] = [];
  land.fill((from, make, until) => {
    const at = from ? STAGE[from] : land.from;
    if (stage < at || (until && stage >= STAGE[until])) return;
    for (const p of [make()].flat()) items.push({ ...p, at });
  });
  return { land, items, order: paint(items.filter((q) => q.s)) };
}

/** Céu, ilha, chão e sombras: tudo o que fica embaixo das peças. */
function floor({ land, items }: ReturnType<typeof compose>): string {
  const dark = isNight();
  const [x0, y0, x1, y1] = land.area;
  // A sombra da ilha acompanha o tamanho dela, para caber no quadro.
  const k = Math.min(1, (x1 - x0) / 21);
  const cast = shadow(rr(x0, y0, x1, y1, 0.6, 5), 1.7 * k, -1.25 - 0.55 * k, dark ? "#05070d" : undefined);
  let s = (dark ? GLOWS : "") + sky(land.view, land.clouds) + `<g opacity="${dark ? 0.34 : 0.13}">${cast}</g>` + land.ground(land.area);
  s += items.map((q) => q.g ?? "").join("") + `<g opacity="${dark ? 0.32 : 0.2}">${items.map((q) => q.sh ?? "").join("")}</g>`;
  if (dark) s += items.map((q) => (q.pool ? ellipse(...q.pool, "url(#poca)") : "")).join("");
  return s;
}

const svg = (view: number[], body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view.join(" ")}" width="${view[2]}" height="${view[3]}">${body}</svg>`;

/** A vila pronta numa etapa. */
export function drawStage(stage: number, dark: boolean): string {
  setNight(dark);
  const scene = compose(stage);
  return svg(scene.land.view, floor(scene) + scene.order.map((q) => q.s).join("") + scene.order.map(halo).join(""));
}

/**
 * Quando a ilha aumenta, a câmera se afasta: o tamanho do quadro antigo dentro do
 * novo e o ponto que não sai do lugar. null: a ilha é a mesma.
 */
export function pullBack(from: number, to: number): { scale: number; origin: string } | null {
  const [a, b] = [landAt(from).view, landAt(to).view];
  if (a === b) return null;
  const fixed = (i: 0 | 1) => `${f(((b[i] - a[i]) / (a[i + 2] - b[i + 2])) * 100)}%`;
  return { scale: a[2] / b[2], origin: `${fixed(0)} ${fixed(1)}` };
}

/** Onde a peça aparece na tela: [x0, y0, x1, y1], com folga para o que passa da caixa. */
function onScreen({ b: [x0, y0, z0, x1, y1, z1] }: Piece): Area {
  return [P(x0, y1)[0] - 4, P(x0, y0, z1)[1] - 4, P(x1, y0)[0] + 4, P(x1, y1, z0)[1] + 4];
}

/** Uma folha da passagem entre etapas. `grows`: as peças dela crescem uma a uma. */
export type Layer = { grows: boolean; svg: string };

/**
 * A passagem da etapa `from` para a `to`, em folhas empilhadas: as pares ficam
 * paradas e nas ímpares estão as novidades, para cada uma crescer na frente e
 * atrás do que deve. null quando o quadro inteiro deve mudar: a ilha aumentou,
 * ou são novidades demais de uma vez e tantas folhas pesariam no celular.
 */
export function drawChange(from: number, to: number, dark: boolean): Layer[] | null {
  setNight(dark);
  const scene = compose(to);
  const { items, order, land } = scene;
  if (landAt(from) !== land) return null;
  const isNew = (q: Item) => q.at > from;
  const boxes = order.map(onScreen);
  const level: number[] = [];
  order.forEach((q, i) => {
    const [x0, y0, x1, y1] = boxes[i];
    level[i] = isNew(q) ? 1 : 0;
    for (let j = 0; j < i; j++) {
      const [a0, b0, a1, b1] = boxes[j];
      if (a0 < x1 && x0 < a1 && b0 < y1 && y0 < b1) level[i] = Math.max(level[i], level[j] + (isNew(order[j]) === isNew(q) ? 0 : 1));
    }
  });
  const last = Math.max(...level);
  if (last > 6) return null;
  const fresh = items.filter((q) => q.s && isNew(q));
  const wait = Math.min(90, 900 / fresh.length);
  return Array.from({ length: last + 1 }, (_, n) => {
    const pieces = order.filter((_, i) => level[i] === n);
    const grows = n % 2 === 1;
    const body = grows
      ? pieces.map((q) => `<g class="village-pop" style="animation-delay:${Math.round(250 + fresh.indexOf(q) * wait)}ms">${q.s}${halo(q)}</g>`)
      : pieces.map((q) => q.s).concat(pieces.map(halo));
    return { grows, svg: svg(land.view, (n === 0 ? floor(scene) : dark ? GLOWS : "") + body.join("")) };
  });
}
