/** O terreno: a ilha, as ruas, os caminhos e os pisos. E o que todo lugar da vila tem. */
import {
  type Piece, type Pt, type Wall,
  K, KL, KR, P, S, T,
  circ, circle, ellipse, f, flat, line, mix, poly, prism, pts, rect, rng, rr, seam, wall,
} from "./engine";

export type Area = [number, number, number, number];
/** O que uma novidade põe no desenho. */
type Make = () => Piece | (Piece | Piece[])[];
/**
 * Põe o que a novidade `from` traz (null: o que a ilha já tinha ao aparecer),
 * até a novidade `until` pôr outra coisa no lugar.
 */
export type Add<Id extends string = string> = (from: Id | null, make: Make, until?: Id) => void;
/** Uma ilha. `view`: o quadro, em 3 por 2. `clouds`: [x, y, tamanho] em frações do quadro. */
export type Land = {
  area: Area;
  ground: (area: Area) => string;
  /** `round`: quantos bairros desse tipo a pessoa já teve; muda as cores. */
  fill: (add: Add, round: number) => void;
  view: [number, number, number, number];
  clouds: number[][];
};
/** Só o chão, sem nada em pé. */
export const ground = (g: string): Piece => ({ b: [0, 0, 0, 0, 0, 0], s: "", g });

export const G = {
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
/** Na vila do café, as duas ruas em cruz ocupam de A a B, em x e em y. */
export const A = 7.2;
export const B = 9;

/* ------------------------------------------------------------------ */
/* Terreno                                                             */
/* ------------------------------------------------------------------ */

/** A ilha: grama escorrendo sobre a terra. */
export function island([x0, y0, x1, y1]: Area, seed: number): string {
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
export function meadow([x0, y0, x1, y1]: Area, n: number, seed: number, avoid: Area[]): string {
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
export const joints = (lines: [Pt, Pt][], c: string, w: number, extra = "") =>
  `<path d="${lines.map(([a, b]) => `M${P(...a).map(f).join(" ")}L${P(...b).map(f).join(" ")}`).join("")}" stroke="${c}" stroke-width="${w}" fill="none"${extra}/>`;

/** Quarteirão: calçada em volta e grama por dentro. */
export function block(x0: number, y0: number, x1: number, y1: number): string {
  const w = 0.36;
  const lines: [Pt, Pt][] = [];
  for (let x = x0 + 0.5; x < x1 - 0.2; x += 0.5) lines.push([[x, y0], [x, y0 + w]], [[x, y1 - w], [x, y1]]);
  for (let y = y0 + 0.5; y < y1 - 0.2; y += 0.5) lines.push([[x0, y], [x0 + w, y]], [[x1 - w, y], [x1, y]]);
  return flat(rr(x0, y0, x1, y1, 0.22), 0, S(G.walk, 0.1)) + joints(lines, T(G.walkD), 0.8) + flat(rr(x0 + w, y0 + w, x1 - w, y1 - w, 0.154), 0, S(G.grass, 0.06));
}

/** As ruas em cruz, com meio-fio, faixa do meio e faixas de pedestre, e o corte delas na borda da ilha. */
export function roads([x0, y0, x1, y1]: Area): string {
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

/** Uma rua reta, de ponta a ponta da ilha, entre a e b. `zebra`: onde ficam as faixas de pedestre. */
export function street(axis: "x" | "y", a: number, b: number, [x0, y0, x1, y1]: Area, zebra: number[] = []): string {
  const X = axis === "x";
  const [from, to] = X ? [x0, x1] : [y0, y1];
  const at = (t: number, q: number): Pt => (X ? [t, q] : [q, t]);
  const band = (t0: number, t1: number, q0: number, q1: number, c: string) => flat([at(t0, q0), at(t1, q0), at(t1, q1), at(t0, q1)], 0, c);
  // O corte da rua na borda da frente da ilha.
  const m = X ? wall("R", x0, y0, x1, y1) : wall("L", x0, y0, x1, y1);
  const [p, q] = X ? [y1 - b, y1 - a] : [a - x0, b - x0];
  let s = m.q(p - 0.1, -0.12, q + 0.1, 0.004, G.walkD, 0.006) + m.q(p, -0.17, q, 0.004, "#73707c", 0.008);
  s += band(from, to, a - 0.1, b + 0.1, S(G.walkD, 0.05)) + band(from, to, a, b, S(G.road, 0.05));
  const mid = (a + b) / 2;
  for (let t = from + 0.3; t < to - 0.5; t += 0.8) {
    if (zebra.every((z) => t + 0.42 < z - 0.45 || t > z + 0.45)) s += line([P(...at(t, mid)), P(...at(t + 0.42, mid))], T("#f7edd9"), 1.6);
  }
  const w = (b - a) / 5;
  for (const z of zebra) for (let i = 0; i < 5; i++) s += band(z - 0.25, z + 0.25, a + (i + 0.22) * w, a + (i + 0.78) * w, T("#fbf3e2"));
  return s;
}

/** Passa uma curva macia por todos os pontos. */
export function curve(p: Pt[], step = 0.2): Pt[] {
  const last = p.length - 1;
  const out: Pt[] = [];
  for (let i = 0; i < last; i++) {
    const [a, b, c, d] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(last, i + 2)]];
    for (let t = 0; t < 1; t += step) {
      const at = (k: 0 | 1) =>
        0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  return [...out, p[last]];
}
/** A mesma linha, afastada para um dos lados. `d`: quanto, em cada ponto. */
export function aside(points: Pt[], d: (i: number) => number): Pt[] {
  const last = points.length - 1;
  return points.map(([x, y], i) => {
    const [ax, ay] = points[Math.max(0, i - 1)];
    const [bx, by] = points[Math.min(last, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const q = d(i);
    return [x - ((by - ay) / len) * q, y + ((bx - ax) / len) * q];
  });
}
/** Uma faixa de largura `w` ao longo de uma linha. */
export const strip = (points: Pt[], w: number): Pt[] => [...curve(aside(points, () => w / 2)), ...curve(aside(points, () => -w / 2)).reverse()];

/** Caminho de terra com a borda mole. */
export function dirt(points: Pt[], w: number, seed: number, c = G.path): string {
  const g = rng(seed);
  const edge = (k: number) => curve(aside(points, () => k * (w / 2 + (g() - 0.5) * 0.1)));
  return flat([...edge(1), ...edge(-1).reverse()], 0, S(c, 0.06));
}

/** Trilhos de trem ao longo de x, com os dormentes. `w`: do meio até cada trilho. */
export function rails(x0: number, x1: number, y: number, w: number): string {
  const sleepers: [Pt, Pt][] = [];
  for (let x = x0 + 0.06; x < x1; x += 0.26) sleepers.push([[x, y - w * 1.6], [x, y + w * 1.6]]);
  return flat(rect(x0, y - w * 2, x1, y + w * 2), 0, S("#d3c3a6", 0.05)) + joints(sleepers, S("#9a6a44"), 1.9) + joints([[[x0, y - w], [x1, y - w]], [[x0, y + w], [x1, y + w]]], S("#6f7689"), 1.5);
}

/** Piso de lajotas. */
export function paving(x0: number, y0: number, x1: number, y1: number, c = "#f0d9b5", step = 0.34): string {
  const lines: [Pt, Pt][] = [];
  for (let x = x0 + step; x < x1 - 0.05; x += step) lines.push([[x, y0], [x, y1]]);
  for (let y = y0 + step; y < y1 - 0.05; y += step) lines.push([[x0, y], [x1, y]]);
  return flat(rr(x0, y0, x1, y1, 0.05, 3), 0, S(c, 0.08)) + joints(lines, T(mix(c, "#8a6a4a", 0.35)), 0.7, ' opacity=".7"');
}

/** Calçada portuguesa em ondas, dentro de um círculo. */
export function waves(cx: number, cy: number, r: number): string {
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
/* A ponte entre os bairros                                            */
/* ------------------------------------------------------------------ */

/**
 * A ponte de madeira que liga um lugar ao outro. A de chegada vem da borda esquerda
 * do quadro até a ponta da ilha; a de saída vai da ponta direita até a borda.
 * Cada quadro mostra metade dela.
 */
export function footbridge(way: "in" | "out", [x0, y0, x1, y1]: Area, view: Land["view"]): Piece[] {
  const k = way === "in" ? -1 : 1;
  const [cx, cy] = k < 0 ? P(x0 + 0.2, y1 - 0.2) : P(x1 - 0.2, y0 + 0.2);
  const end = k < 0 ? view[0] : view[0] + view[2];
  const len = Math.abs(end - cx);
  // No meio da ponte, que cai na borda do quadro, ela afunda um pouco.
  const at = (d: number, up = 0): Pt => [cx + k * d, cy + 9 * (1 - (1 - d / len) ** 2) - up];
  const steps = Math.ceil(len / 4.6);
  const rope = (dy: number, up: number, c: string) => line(Array.from({ length: 13 }, (_, i) => at((i / 12) * len, up - dy)), c, 1.1);
  const ties = (dy: number) => Array.from({ length: Math.floor(len / 11) }, (_, i) => line([at((i + 0.7) * 11, 1 - dy), at((i + 0.7) * 11, 11 - dy)], S("#8d6a4c"), 0.7)).join("");
  const post = (dy: number) => line([at(1, -dy - 1), at(1, 14 - dy)], S("#7d4a2b"), 2.4) + circle(...at(1, 14.6 - dy), 1.5, S("#a86a3d"));
  let deck = "";
  for (let i = 0; i < steps; i++) {
    const [a, b] = [i * 4.6, Math.min(len + 1, i * 4.6 + 4)];
    const c = S(i % 3 ? "#b97f4c" : "#a86a3d", 0.04 * (i % 2));
    deck += poly([at(a, 4), at(b, 4), at(b, -4.4), at(a, -4.4)], c) + poly([at(a, -4.4), at(b, -4.4), at(b, -6), at(a, -6)], S("#7d4a2b"));
  }
  const back: Piece = {
    b: k < 0 ? [x0 - 2, y1, -0.3, x0, y1 + 2, 0] : [x1, y0 - 2, -0.3, x1 + 2, y0, 0],
    s: post(-4) + ties(-4) + rope(-4, 11, S("#8d6a4c")) + deck,
    view: k < 0 ? [end, cy - 22, cx + 3, cy + 18] : [cx - 3, cy - 22, end, cy + 18],
  };
  const front: Piece = { ...back, b: [back.b[0], back.b[1], 0.5, back.b[3], back.b[4], 1], s: ties(4.4) + rope(4.4, 11, S("#8d6a4c")) + post(4.4) };
  return [back, front];
}
