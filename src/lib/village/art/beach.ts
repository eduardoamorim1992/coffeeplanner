/** A praia: o mar na frente, o calçadão no meio e as casas atrás. */
import type { ThemeStep } from "../steps";
import {
  type Box, type Piece, type Pt,
  K, P, S, T,
  blobShadow, box, circ, circle, cone, ellipse, f, flat, frustum, isNight, line, mix, poly, prism, rect, rng, rr, shadow, wall,
} from "./engine";
import { type Add, type Area, type Land, aside, curve, dirt, footbridge, ground, island, joints, meadow, street } from "./land";
import { drive, glimmer, loop, trot, walk, type Move } from "./life";
import { C, LIT, around, bench, bike, bush, dog, flag, flats, fusca, house, kombi, lamp, lot, palm, parasol, person, shop, tree } from "./pieces";

const AREA: Area = [0.8, 0.8, 15.2, 15.2];
const [X0, Y0, X1, Y1] = AREA;
const VIEW: Land["view"] = [-420, -110, 840, 560];
const SAND = "#f3dcae";

/** A beira do mar, da ponta da esquerda até a borda da direita. */
const COAST: Pt[] = [[3.7, Y1], [3.6, 14.3], [3.95, 13], [4.9, 11.9], [6.6, 11.2], [9, 10.9], [11.5, 10.9], [13.5, 10.6], [X1, 10.2]];
/** A mesma linha, `d` passos mar adentro. */
function shore(d: number): Pt[] {
  const p = aside(COAST, () => d);
  p[0][1] = Y1;
  p[p.length - 1][0] = X1;
  return curve(p);
}
const R = 0.55;
/** A quina arredondada da frente da ilha, da direita para a esquerda. */
const corner = Array.from({ length: 10 }, (_, i): Pt => {
  const t = (i / 9) * (Math.PI / 2);
  return [X1 - R + R * Math.cos(t), Y1 - R + R * Math.sin(t)];
});

/** O lado do mar, como num aquário: quanto mais fundo, mais escuro. */
function aquarium(): string {
  const outline: Pt[] = [];
  for (let x = COAST[0][0]; x < X1 - R; x += 0.3) outline.push([x, Y1]);
  outline.push(...[...corner].reverse());
  for (let y = Y1 - R - 0.3; y > COAST[COAST.length - 1][1]; y -= 0.3) outline.push([X1, y]);
  outline.push([X1, COAST[COAST.length - 1][1]]);
  // Cada camada: a cor, a altura de cima e o tamanho da onda.
  const layers: [string, number, number, number][] = [["#b9ecec", 0, 0, 0], ["#6fcbd9", -0.09, 0.03, 2.3], ["#4bafcd", -0.38, 0.06, 1.2], ["#3995bd", -0.7, 0.05, 1.7], ["#2f7da6", -1, 0.04, 1.1]];
  let s = "";
  for (const [c, top, wave, rate] of layers) {
    for (let i = 1; i < outline.length; i++) {
      const [a, b] = [outline[i - 1], outline[i]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const col = S(c, K(-(b[1] - a[1]) / len, (b[0] - a[0]) / len, 0) * 0.8);
      const z = (k: number) => top + wave * Math.sin(k * 0.3 * rate * 2);
      s += poly([P(...a, z(i - 1)), P(...b, z(i)), P(...b, -1.25), P(...a, -1.25)], col, ` stroke="${col}" stroke-width=".5"`);
    }
  }
  // No fundo, algas e uma estrela-do-mar.
  const m = wall("L", X0, Y0, X1, Y1);
  for (const [u, h] of [[4.2, 0.34], [4.45, 0.24], [7.3, 0.3], [10.6, 0.36], [10.85, 0.22], [12.9, 0.28]]) {
    s += m.l([[u, -1.22], [u - 0.06, -1.22 + h * 0.35], [u + 0.05, -1.22 + h * 0.7], [u, -1.22 + h]], "#4f9a6a", 1.8);
  }
  return s + m.p(circ(8.9, -1.12, 0.11, 10, 0.3).map(([a, b], i): Pt => (i % 2 ? [8.9 + (a - 8.9) * 0.45, -1.12 + (b + 1.12) * 0.45] : [a, b])), "#f0935f");
}

/** Areia, mar e o caminho que sai da ponte. */
function beachGround(area: Area): string {
  const sand: Pt[] = [
    ...curve([[X1, 7.3], [12, 7.35], [8.5, 7.3], [5, 7.5], [3.2, 8.5], [2.8, 10.4], [2.75, 12.4], [2.9, 14], [3, Y1]]), ...curve(COAST),
  ];
  const sea = (d: number, c: string) => flat([...shore(d), ...corner], 0, c);
  const g = rng(5);
  let s = island(area, 14) + flat(sand, 0, S(SAND, 0.1));
  s += dirt([[1.0, 15.0], [1.35, 13.6], [1.4, 11.2], [1.5, 9], [2.4, 7.1], [4.4, 6.0], [8, 5.7], [11.6, 5.6], [13.9, 4.6], [14.5, 2.6], [15, 1]], 0.85, 6);
  s += meadow([1, 1, 15, 7], 42, 31, [[1, 4.9, 15, 6.6]]) + meadow([0.95, 7.6, 2.6, 15], 12, 8, [[1, 7, 1.9, 15]]);
  for (let i = 0; i < 90; i++) {
    const [x, y] = [3.4 + g() * 11.6, 7.7 + g() * 3];
    s += ellipse(...P(x, y), 1 + g(), 0.5, T(g() > 0.5 ? "#e0bf85" : "#fff0cf"), ' opacity=".8"');
  }
  s += flat([...shore(-0.42), ...corner], 0, S("#e2c08a", 0.05)) + sea(0, S("#a6e6e2", 0.1)) + sea(0.55, S("#7fd6d9", 0.06)) + sea(1.5, S("#5cc0d2", 0.04)) + sea(2.9, S("#48acc9", 0.03));
  return s + aquarium();
}

/** As ondas chegando: duas linhas de espuma e o brilho do sol na água. */
function surf(): Piece[] {
  const band = (d: number, w: number) => [...shore(d), ...shore(d + w).reverse()].map(([x, y]) => P(x, y));
  const b: Box = [3.6, 10.1, -0.2, X1, Y1, -0.1];
  const wave = (d: number, from: number): Piece => {
    const p = band(d, 0.17);
    const [dx, dy] = [24 * 0.75, -12 * 0.75];
    return {
      b, only: "life", s: poly(p, T("#ffffff"), ' opacity=".9"'), view: [P(3.7, Y1)[0] - 2, P(X1, 10.2)[1] - 60, P(X1, 10.2)[0] + 2, P(3.7, Y1)[1] + 44],
      move: { ms: 6400, from, soft: false, frames: [{ at: 0, x: -dx, y: -dy, o: 0 }, { at: 0.4, x: -dx * 0.5, y: -dy * 0.5, o: 0.9 }, { at: 0.78, x: 0, y: 0, o: 0.95 }, { at: 1, x: dx * 0.12, y: dy * 0.12, o: 0 }] },
    };
  };
  const glints = [[6, 13.9], [7.7, 12.4], [11.9, 11.9], [13.6, 13.4], [12.3, 14.7], [8.6, 14.6], [5.3, 13]].map(([x, y], i): Piece => {
    const [px, py] = P(x, y);
    return {
      b, s: `<path d="M${f(px - 8)} ${f(py)}q4 -2.4 8 0t8 0" fill="none" stroke="${T("#ffffff")}" stroke-width="1.3" stroke-linecap="round" opacity=".75"/>`,
      view: [px - 10, py - 4, px + 10, py + 4], move: glimmer(1800 + i * 330, 0, 0.1),
    };
  });
  return [{ b, only: "still", s: poly(band(-0.02, 0.17), T("#ffffff"), ' opacity=".9"') }, wave(0, 0.3), wave(0, 0.8), ...glints];
}

/** Um peixe nadando no lado do mar. */
function fish(x: number, z: number, c: string, far: number): Piece {
  const m = wall("L", X0, Y0, X1, Y1);
  const [u, k] = [x - X0, Math.sign(far)];
  const at = (a: number, b: number): Pt => [u + a * k, z + b];
  const s = m.p([at(0.17, 0), at(0.06, 0.08), at(-0.08, 0.05), at(-0.13, 0), at(-0.08, -0.05), at(0.06, -0.08)], c) + m.p([at(-0.1, 0), at(-0.22, 0.08), at(-0.19, 0), at(-0.22, -0.08)], mix(c, "#ffffff", 0.25)) + circle(...m.m(...at(0.09, 0.02)), 0.6, "#1f2a44");
  const [px, py] = m.m(u, z);
  return trot({ b: [x - 0.2, Y1 + 0.1, z - 0.1, x + 0.2, Y1 + 0.14, z + 0.1], s, view: around(px, py, 9) }, "x", far, 13 + Math.abs(far) * 3, [px, py]);
}

/** O calçadão de ondas. */
function promenade(y0: number, y1: number): string {
  let s = flat(rect(X0 + 0.1, y0, X1, y1), 0, S("#f7efe0", 0.08));
  const h = (y1 - y0) / 3;
  for (let k = 0; k < 3; k++) {
    const mid = y0 + (k + 0.5) * h;
    const wave = Array.from({ length: 74 }, (_, i): Pt => {
      const x = X0 + 0.1 + (i / 73) * (X1 - X0 - 0.1);
      return [x, mid + 0.09 * Math.sin(x * 4)];
    });
    s += flat([...wave.map(([x, y]): Pt => [x, y - 0.075]), ...wave.map(([x, y]): Pt => [x, y + 0.075]).reverse()], 0, T("#6d7387"), ' opacity=".85"');
  }
  return s + joints([[[X0 + 0.1, y1], [X1, y1]], [[X0 + 0.1, y0], [X1, y0]]], T("#cdbda3"), 1.4);
}

/* ------------------------------------------------------------------ */
/* As peças da praia                                                   */
/* ------------------------------------------------------------------ */

/** Quiosque redondo, com telhado de palha e cocos no balcão. */
function kiosk(x: number, y: number): Piece {
  const straw = ["#dcb566", "#c89c49"];
  const post = (a: number, b: number) => line([P(a, b), P(a, b, 1.22)], S(C.woodD), 2.2);
  let s = prism(circ(x, y, 1, 24), 0, 0.08, "#c98f58") + post(x - 0.55, y - 0.55) + person(x - 0.05, y - 0.05, { z: 0.1, c: "#ffffff", skin: "#8a5a40", hair: "#2a1a18" }).s;
  s += frustum(x, y, 0.62, 0.66, 0.08, 0.6, "#f4c95d") + prism(circ(x, y, 0.74, 24), 0.6, 0.68, C.wood);
  for (let i = 0; i < 9; i++) {
    const t = -0.55 + (i / 8) * 2.7;
    const [a, b] = [x + 0.56 * Math.cos(t), y + 0.56 * Math.sin(t)];
    s += circle(...P(a, b, 0.76), 2.3, S("#6fae55")) + circle(P(a, b, 0.76)[0] - 0.6, P(a, b, 0.76)[1] - 0.7, 1, S("#a8d27e"));
  }
  s += post(x + 0.72, y - 0.5) + post(x - 0.5, y + 0.72) + post(x + 0.55, y + 0.55);
  // Duas camadas de palha, com a beirada desfiada.
  const roof = (r: number, z0: number, z1: number) => {
    const edge = circ(x, y, r, 26);
    const fringe = edge.filter(([a, b]) => a - x + b - y > -0.4).map(([a, b], i) => line([P(a, b, z0), P(a + (a - x) * 0.05, b + (b - y) * 0.05, z0 - 0.1 - (i % 3) * 0.03)], S(straw[i % 2]), 2)).join("");
    return fringe + cone(edge, z0, [x, y, z1], straw[0], straw[1]);
  };
  s += roof(1.12, 1.2, 1.95) + roof(0.62, 1.62, 2.2) + circle(...P(x, y, 2.22), 1.8, S(C.woodD));
  for (const [a, b] of [[x + 0.95, y + 0.35], [x + 0.35, y + 0.95]]) s += line([P(a, b), P(a, b, 0.34)], S(C.metal), 1.4) + ellipse(...P(a, b, 0.36), 3.6, 1.9, S(C.red, 0.1));
  return { b: [x - 1.05, y - 1.05, 0, x + 1.05, y + 1.05, 2.2], s, sh: shadow(circ(x, y, 1, 14), 1.1), pool: [...P(x, y), 50, 26] };
}

/** Guarda-sol com a canga ou a espreguiçadeira. */
function sunSpot(x: number, y: number, c: string, chair: boolean): Piece[] {
  const towel = mix(c, C.white, 0.2);
  const [a, b] = [x + 0.16, y + 0.14];
  let s: string;
  if (chair) {
    s = line([P(a + 0.05, b + 0.62), P(a + 0.05, b + 0.62, 0.14)], S(C.metal), 1) + box(a, b + 0.18, 0.1, a + 0.3, b + 0.72, 0.15, "#ffffff");
    s += poly([P(a, b + 0.18, 0.13), P(a + 0.3, b + 0.18, 0.13), P(a + 0.3, b, 0.42), P(a, b, 0.42)], S(towel, 0.15));
  } else {
    s = flat(rect(a, b, a + 0.34, b + 0.74), 0.01, S(towel, 0.12));
    for (const k of [0.16, 0.46]) s += flat(rect(a, b + k, a + 0.34, b + k + 0.1), 0.012, S("#ffffff", 0.1));
  }
  return [
    { b: [a, b, 0, a + 0.34, b + 0.74, 0.3], s },
    { b: [x - 0.1, y - 0.1, 0, x + 0.1, y + 0.1, 1.1], s: parasol(x, y, { c, r: 0.52, h: 1.02 }), sh: blobShadow(x, y, 0.5, 0.8), view: [P(x, y)[0] - 27, P(x, y)[1] - 44, P(x, y)[0] + 27, P(x, y)[1] + 3] },
  ];
}

/** A rede de vôlei, com a bola de um lado para o outro. */
function volleyball(x: number, y: number): Piece[] {
  const len = 1.5;
  const net = (z: number) => line([P(x, y, z), P(x, y + len, z)], S("#ffffff"), 1);
  let s = line([P(x, y), P(x, y, 1)], S(C.navy), 1.8) + poly([P(x, y, 0.56), P(x, y + len, 0.56), P(x, y + len, 0.96), P(x, y, 0.96)], T("#ffffff"), ' opacity=".4"') + net(0.56) + net(0.76) + net(0.96);
  for (let i = 1; i < 9; i++) s += line([P(x, y + (i * len) / 9, 0.56), P(x, y + (i * len) / 9, 0.96)], S("#ffffff"), 0.5);
  s += line([P(x, y + len), P(x, y + len, 1)], S(C.navy), 1.8);
  const mid = y + len / 2;
  const [bx, by] = P(x - 0.85, mid, 0.85);
  const ball = circle(bx, by, 2.5, S("#fff6d8")) + line([[bx - 2.1, by - 0.6], [bx + 2, by + 0.9]], T("#f0932b"), 0.9);
  const arc: Move = loop(3400, (t) => {
    // Vai em arco até o outro lado e volta mais alta.
    const [k, up] = t < 0.5 ? [t * 2, 24] : [2 - t * 2, 31];
    const q = t < 0.5 ? t * 2 : t * 2 - 1;
    return { x: 24 * 1.7 * k, y: 12 * 1.7 * k - up * 4 * q * (1 - q) };
  }, { n: 28, path: [{ until: 1, b: [x - 0.1, y + len + 0.3, 0.9, x + 0.1, y + len + 0.4, 2] }] });
  return [
    { b: [x - 0.05, y - 0.05, 0, x + 0.05, y + len + 0.05, 1], s },
    person(x - 0.95, mid, { c: C.red, skin: "#8a5a40", legs: "#8a5a40", hair: "#2a1a18" }), person(x + 0.9, mid, { c: C.blue, skin: "#e0a882", legs: "#e0a882" }),
    { b: [x - 0.9, mid - 0.1, 0.8, x - 0.8, mid + 0.1, 1], s: ball, view: around(bx, by, 3.5), move: arc },
  ];
}

/** Píer de madeira que entra no mar. */
function pier(x: number, y0: number, y1: number): Piece[] {
  const w = 0.78;
  const post = (a: number, b: number) => line([P(a, b, -0.02), P(a, b, 0.5)], S(C.woodD), 2.6) + circle(...P(a, b, 0.51), 1.3, S(C.wood, 0.2));
  let s = "";
  for (let y = y0 + 0.5; y <= y1; y += 0.75) s += line([P(x + w, y, -0.02), P(x + w, y, 0.16)], S(C.woodD), 2.4);
  s += box(x, y0, 0.14, x + w, y1, 0.22, "#c48a55");
  const planks: [Pt, Pt][] = [];
  for (let y = y0 + 0.16; y < y1 - 0.05; y += 0.16) planks.push([[x, y], [x + w, y]]);
  s += `<g transform="translate(0 ${f(P(0, 0, 0.22)[1])})">${joints(planks, S("#9a623d"), 0.7, ' opacity=".7"')}</g>`;
  const back = [y0 + 0.5, y0 + 1.5, y0 + 2.5].map((y) => post(x + 0.04, y)).join("");
  s += back + [y0 + 0.5, y0 + 1.5, y1 - 0.06].map((y) => post(x + w - 0.04, y)).join("") + post(x + 0.04, y1 - 0.06);
  return [
    { b: [x, y0, 0, x + w, y1, 0.24], s, sh: shadow(rect(x, y0, x + w, y1), 0.2) },
    { ...person(x + 0.35, y1 - 0.3, { z: 0.22, c: C.mint, skin: "#c98d68", hair: "#f7c948" }), sh: "" },
    // A vara de pescar.
    { b: [x + 0.35, y1, 0.3, x + 0.4, y1 + 0.5, 1], s: line([P(x + 0.4, y1 - 0.25, 0.62), P(x + 0.35, y1 + 0.5, 1)], S(C.woodD), 0.9) + line([P(x + 0.35, y1 + 0.5, 1), P(x + 0.35, y1 + 0.55, 0)], T("#ffffff"), 0.4) },
  ];
}

/** Jangada com a vela colorida. */
function jangada(x: number, y: number, c: string): Piece {
  const [len, w] = [1.3, 0.48];
  const mid = y + w / 2;
  let s = `<path d="M${P(x - 0.5, mid).map(f).join(" ")}q8 -1 14 5" fill="none" stroke="${T("#ffffff")}" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>`;
  s += prism([[x, y], [x + len, y], [x + len + 0.28, mid], [x + len, y + w], [x, y + w]], 0, 0.1, "#b97f4c", { topColor: "#d9a066" });
  s += line([P(x + 0.05, mid, 0.1), P(x + len + 0.1, mid, 0.1)], S("#9a623d"), 0.8);
  s += person(x + 0.22, mid, { z: 0.1, c: "#ffffff", skin: "#8a5a40", hair: "#f7d24c" }).s;
  const at = (a: number, z: number) => P(x + a, mid, z);
  const sail = (k: number): Pt[] => [at(0.86, 0.2), at(0.86, 0.2 + 1.6 * k), at(0.86 - 0.5 * k, 0.34 + 0.8 * k), at(0.86 - 0.98 * k, 0.24 + 0.14 * k)];
  s += line([at(0.9, 0.1), at(0.9, 1.9)], S(C.woodD), 1.5) + poly(sail(1), S("#fff6e4")) + poly(sail(0.55), S(c));
  s += line([at(0.9, 0.2), at(-0.16, 0.4)], S(C.woodD), 1);
  return { b: [x - 0.2, y, 0, x + len + 0.3, y + w, 1.9], s, sh: shadow(rect(x, y, x + len, y + w), 0.1) };
}

/** Piscina com a borda branca. */
function pool(x0: number, y0: number, x1: number, y1: number): string {
  const ripple = (x: number, y: number) => {
    const [px, py] = P(x, y);
    return `<path d="M${f(px - 7)} ${f(py)}q3.5 -2 7 0t7 0" fill="none" stroke="${T("#ffffff")}" stroke-width="1" stroke-linecap="round" opacity=".8"/>`;
  };
  return (
    flat(rr(x0 - 0.16, y0 - 0.16, x1 + 0.16, y1 + 0.16, 0.25, 5), 0, S("#fffaf0", 0.1)) + flat(rr(x0, y0, x1, y1, 0.18, 5), 0, S("#3ba7c4")) + flat(rr(x0 + 0.02, y0 + 0.08, x1, y1, 0.18, 5), 0, S("#6fd0e0", 0.06)) +
    ripple(x0 + (x1 - x0) * 0.35, y0 + (y1 - y0) * 0.45) + ripple(x0 + (x1 - x0) * 0.68, y0 + (y1 - y0) * 0.7)
  );
}

/** Farol listrado em cima das pedras. À noite, a luz dá a volta. */
function lighthouse(x: number, y: number, c: string): Piece[] {
  const g = rng(4);
  const rock = (r: number) => circ(x, y, r, 11).map(([a, b]): Pt => [a + (g() - 0.5) * 0.22, b + (g() - 0.5) * 0.22]);
  let s = prism(rock(0.95), 0, 0.26, "#a99d93") + prism(rock(0.78), 0.26, 0.44, "#b9ada2");
  const [z0, z1, n] = [0.44, 3.7, 6];
  const r = (z: number) => 0.56 - ((z - z0) / (z1 - z0)) * 0.2;
  for (let i = 0; i < n; i++) {
    const [a, b] = [z0 + ((z1 - z0) * i) / n, z0 + ((z1 - z0) * (i + 1)) / n];
    s += frustum(x, y, r(a), r(b), a, b, i % 2 ? C.white : c, 30);
  }
  // Porta e janelinhas, de frente para quem olha.
  const spot = (z: number): Pt => P(x + r(z) * 0.707, y + r(z) * 0.707, z);
  const [dx, dy] = spot(0.5);
  s += `<path d="M${f(dx - 4.4)} ${f(dy)}v-10a4.4 4.4 0 0 1 8.8 0v10z" fill="${S(C.white, -0.05)}"/><path d="M${f(dx - 3)} ${f(dy)}v-9.6a3 3 0 0 1 6 0v9.6z" fill="${S(C.navy)}"/>`;
  for (const z of [1.85, 2.9]) {
    const [wx, wy] = spot(z);
    s += `<path d="M${f(wx - 2.4)} ${f(wy)}v-5a2.4 2.4 0 0 1 4.8 0v5z" fill="${isNight() ? LIT : S(C.navy, 0.15)}" stroke="${S(C.stone)}" stroke-width=".9"/>`;
  }
  s += prism(circ(x, y, 0.56, 26), z1, z1 + 0.1, C.white);
  const rail = circ(x, y, 0.53, 14);
  s += rail.slice(8, 13).map(([a, b]) => line([P(a, b, z1 + 0.1), P(a, b, z1 + 0.36)], S(C.navy), 0.9)).join("");
  s += isNight() ? poly([...circ(x, y, 0.27, 20).map(([a, b]) => P(a, b, z1 + 0.1)), ...circ(x, y, 0.27, 20).map(([a, b]) => P(a, b, z1 + 0.56))].sort((p, q) => p[0] - q[0]), "#fff0b8") : "";
  s += isNight() ? line([P(x, y, z1 + 0.14), P(x, y, z1 + 0.54)], "#ffeaa6", 12.5) : frustum(x, y, 0.27, 0.27, z1 + 0.1, z1 + 0.56, "#bfe3f0", 16);
  s += [0, 2, 4, 6].map((i) => circ(x, y, 0.28, 12)[i]).map(([a, b]) => line([P(a, b, z1 + 0.1), P(a, b, z1 + 0.56)], S(C.navy), 0.9)).join("");
  s += [0, 1, 2, 3, 4, 5, 6, 7].map((i) => rail[i]).map(([a, b]) => line([P(a, b, z1 + 0.1), P(a, b, z1 + 0.36)], S(C.navy), 0.9)).join("") + line([...rail.slice(0, 8)].map(([a, b]) => P(a, b, z1 + 0.36)), S(C.navy), 1.1);
  s += cone(circ(x, y, 0.38, 20), z1 + 0.56, [x, y, z1 + 1], c) + circle(...P(x, y, z1 + 1.04), 1.9, S(C.yellow));
  const [px, py] = P(x, y, z1 + 0.34);
  const out: Piece[] = [{ b: [x - 0.9, y - 0.9, 0, x + 0.9, y + 0.9, z1 + 1.1], s, sh: shadow(circ(x, y, 0.6, 10), 3), glow: [px, py, 36] }];
  if (isNight()) {
    const reach = 250;
    out.push({
      b: [30, 30, 3, 31, 31, 4], view: [px, py - 34, px + reach, py + 34],
      s: `<linearGradient id="facho" x1="0" x2="1"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".62"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></linearGradient><path d="M${f(px + 4)} ${f(py - 3)}L${f(px + reach)} ${f(py - 32)}V${f(py + 32)}L${f(px + 4)} ${f(py + 3)}Z" fill="url(#facho)"/>`,
      move: loop(9000, (t) => {
        const a = Math.cos(2 * Math.PI * t);
        return { sx: a, o: 0.25 + 0.75 * Math.abs(a) };
      }, { n: 36, pivot: [px, py] }),
    });
  }
  return out;
}

/** Pranchas de surfe fincadas na areia. */
function surfboards(x: number, y: number): Piece {
  const s = [["#f7c948", "#dc2626"], ["#6fc7d9", "#ffffff"], ["#f2a0a8", "#3f9e93"]].map(([c, band], i) => {
    const [px, py] = P(x + i * 0.24, y - i * 0.05);
    return `<path d="M${f(px)} ${f(py - 30)}c5 7 5.4 22 2.4 30h-4.8c-3 -8 -2.6 -23 2.4 -30z" fill="${S(c)}"/><path d="M${f(px)} ${f(py - 29)}V${f(py)}" stroke="${S(band)}" stroke-width="1.5"/>`;
  });
  return { b: [x - 0.1, y - 0.15, 0, x + 0.6, y + 0.05, 1], s: s.join(""), sh: shadow(rect(x - 0.05, y - 0.1, x + 0.55, y), 0.6) };
}

/** Gaivotas dando voltas em cima do mar. */
function gull(px: number, py: number, k: number, ms: number): Piece {
  const q = (a: number, b: number) => `${f(px + a * k)} ${f(py + b * k)}`;
  return {
    b: [29, 29, 5, 30, 30, 6], only: "life", view: around(px, py, 11 * k),
    s: `<path d="M${q(-9, -2)}Q${q(-4, -6)} ${q(0, 0)}Q${q(4, -6)} ${q(9, -2)}Q${q(4, -3.4)} ${q(0, 2.4)}Q${q(-4, -3.4)} ${q(-9, -2)}Z" fill="${T("#ffffff")}"/><path d="M${q(-9, -2)}L${q(-6.4, -3.6)}M${q(9, -2)}L${q(6.4, -3.6)}" stroke="${T("#50627f")}" stroke-width="${f(1.5 * k)}" stroke-linecap="round"/>`,
    move: loop(ms, (t) => {
      const a = 2 * Math.PI * t;
      return { x: 74 * Math.sin(a), y: 20 * (1 - Math.cos(a)) + 7 * Math.sin(2 * a), sy: 1 - 0.3 * Math.abs(Math.sin(5 * a)) };
    }, { n: 40, pivot: [px, py] }),
  };
}

/* ------------------------------------------------------------------ */
/* O que abre                                                          */
/* ------------------------------------------------------------------ */

const LOOKS = [
  { houses: [C.pink, C.yellow, C.mint], tower: C.red, hotel: C.teal },
  { houses: ["#8fbfe0", C.coral, "#cfe5b8"], tower: "#2f6db0", hotel: "#e8893c" },
  { houses: [C.lilac, C.mint, C.pink], tower: C.teal, hotel: C.coral },
  { houses: [C.yellow, "#8fbfe0", C.coral], tower: "#e8893c", hotel: "#2f6db0" },
];

function beach(add: Add<ThemeStep<"praia">>, round: number) {
  const look = LOOKS[round % LOOKS.length];
  add(null, () => [footbridge("in", AREA, VIEW), surf(), fish(6.2, -0.55, "#f7a13c", 1.5), fish(9.8, -0.8, "#f2a0a8", -1.7), fish(12.6, -0.45, "#f7d24c", 1.2)]);
  add(null, () => [
    bush(3.1, 3.4), bush(8.1, 1.5, { tone: 1 }), tree(1.6, 1.6, { sc: 1.15 }), tree(4.2, 1.5, { sc: 1.05, kind: 1, tone: 1 }), tree(6.6, 1.35, { sc: 1.1, kind: 2, tone: 2 }),
    tree(9.1, 1.4, { sc: 1.05, tone: 1 }), tree(14.4, 3.9, { sc: 0.95, kind: 1 }), bush(1.5, 4.3, { tone: 2 }), bush(14.3, 1.7), bush(2.35, 9.4, { tone: 1 }), bush(2.4, 14.5),
    walk(person(5.4, 9.7, { c: C.yellow, skin: "#8a5a40", legs: "#5b6272" }), "x", 4.4, 6.4, 11), dog(6.9, 10.35, 1.8), gull(20, 176, 1, 21000), gull(-130, 150, 0.8, 27000),
  ]);
  add("coqueiros", () => [
    palm(3.5, 8.2, 2.5), palm(6.6, 8.15, 2.2), palm(8.5, 8.0, 2.6), palm(10.4, 8.15, 2.3), palm(12.3, 8.0, 2.6), palm(14.6, 8.1, 2.3), palm(2.5, 10.9, 2.5), palm(1.0, 9.6, 2.2),
  ]);
  add("calcadao", () => [
    ground(street("x", 4.95, 6.35, AREA, [3.1, 9.3]) + promenade(6.55, 7.62)),
    ...[2.3, 5.1, 7.9, 10.7, 13.5].map((x) => lamp(x, 6.5)), bench(4.0, 7.34), bench(9.5, 7.34), bench(12.5, 7.34), bike(6.2, 7.5),
    walk(person(7.6, 7.05, { c: C.coral, skin: "#c98d68", legs: "#ffffff" }), "x", 2.2, 9.4, 27), walk(person(11.8, 7.05, { c: C.teal, skin: "#9b6a4c", hair: "#b98a4a" }), "x", 9.9, 14.9, 18),
    drive(fusca(6.1, 5.55, "#9fd3bd", "x"), "x", 1, { seconds: 15, every: 24, road: [X0, X1] }),
  ]);
  add("quiosque", () => [kiosk(4.9, 9.15), surfboards(6.3, 8.75)]);
  add("guardasois", () => [
    sunSpot(7.3, 9.0, C.red, true), sunSpot(8.7, 9.75, C.yellow, false), sunSpot(9.9, 8.85, "#2f6db0", true), sunSpot(11.2, 9.65, C.teal, false), sunSpot(6.3, 10.1, C.coral, false),
    volleyball(13.2, 8.5), person(8.2, 9.3, { c: "#f2647c", skin: "#c98d68", legs: "#c98d68" }), person(10.6, 10.2, { c: C.yellow, skin: "#8a5a40", legs: "#8a5a40", hair: "#2a1a18" }),
  ]);
  add(null, () => lot(1.9, 2.5, 7.0, 4.4), "casinhas");
  add("casinhas", () => look.houses.map((c, i) => house(2.0 + i * 1.72, 2.75, 1.5, 1.6, { c, shutters: C.white, door: [C.red, C.teal, C.navy][i], seed: 4 + i })));
  add("pier", () => [
    pier(9.5, 10.5, 13.5), jangada(10.7, 12.0, look.tower),
    drive(jangada(5.6, 14.35, C.yellow), "x", 1, { seconds: 30, every: 44, road: [4.1, X1] }),
  ]);
  add(null, () => lot(7.45, 2.4, 9.55, 4.4), "sorveteria");
  add("sorveteria", () => [shop("sorvete", 7.5, 2.5, 2.0, 1.85), person(8.9, 4.65, { c: C.lilac, skin: "#e0a882", hair: "#7a4a2a", legs: "#5b6272" })]);
  add(null, () => lot(10.4, 1.9, 13.6, 4.3), "hotel");
  add("hotel", () => [flats(10.3, 1.5, 2.9, 2.0, { accent: look.hotel, text: "HOTEL" }), ground(pool(13.75, 2.2, 14.75, 3.3)), flag(10.0, 4.3, 0, { h: 34, c: look.tower }), flag(13.45, 4.3, 0, { h: 34, c: look.hotel, lag: 0.4 })]);
  add(null, () => lot(1.95, 12.5, 2.95, 13.7), "farol");
  add("farol", () => [lighthouse(2.15, 13.2, look.tower), footbridge("out", AREA, VIEW), drive(kombi(11.6, 5.5), "x", 1, { seconds: 17, every: 48, road: [X0, X1] })]);
}

export const land: Land = { area: AREA, ground: beachGround, fill: beach, view: VIEW, clouds: [[0.8, 0.1, 1.1], [0.93, 0.28, 0.75], [0.12, 0.2, 0.9]] };
