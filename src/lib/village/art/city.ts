/** A vila do café: a ilha que começa com a cafeteria e vira cidade. */
import { STAGE, type StepId } from "../steps";
import { S, circ, flat } from "./engine";
import { drive, walk } from "./life";
import { type Add, type Area, type Land, A, B, G, block, dirt, footbridge, ground, island, meadow, paving, roads, waves } from "./land";
import {
  C, balloon, bed, bench, bike, bush, butterflies, cafe, clock, coffeeField, coreto, dog, duck, fence, flowers, fusca, house, ipe, kombi, lamp, lot, palm, person, pond, shop, tableSet, tower, tree,
} from "./pieces";

const BARISTA = { c: "#ffffff", apron: true, skin: "#b97a56" };
/** Alguém que passeia pela calçada, ao longo de um eixo, entre dois pontos. */
const stroll = (x: number, y: number, look: Parameters<typeof person>[2], axis: "x" | "y", low: number, high: number, seconds: number) =>
  walk(person(x, y, look), axis, low, high, seconds);
/** O meio do cruzamento. */
const CROSS = (A + B) / 2;

/** O começo: a cafeteria, os caminhos de terra e dois terrenos. */
function village(add: Add<StepId>) {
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
  add("jardim", () => butterflies(6.95, 3.0));
  add("mesas", () => [
    tableSet(4.45, 6.3), tableSet(5.45, 6.32, false), bike(6.75, 6.95),
    stroll(3.4, 7.75, { c: C.blue, skin: "#e0a882", hair: "#7a4a2a" }, "x", 1.6, 6.9, 15), dog(4.7, 8.15, -1.5),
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
function town(add: Add<StepId>) {
  // Quarteirão do café.
  add(null, () => [cafe(3.75, 3.75, 2), ...shop("pao", 4.1, 1.35, 2.0, 2.05), ...shop("livro", 1.35, 3.95, 2.05, 1.95)]);
  add(null, () => [tableSet(4.3, 6.42), tableSet(5.3, 6.42), tableSet(6.42, 4.35), bike(2.0, 6.98)]);
  add(null, () => [
    tree(1.45, 3.05, { sc: 1.25 }), tree(3.1, 1.45, { sc: 1.2, kind: 1, tone: 1 }), tree(2.5, 3.2, { kind: 2, tone: 2 }), bush(1.7, 1.7, { tone: 1 }), bush(2.6, 2.6),
  ]);
  add(null, () => [[3.5, 7.02], [7.02, 11.9], [9.55, 7.02], [12.5, 7.02], [7.02, 3.35], [12.4, 9.18], [9.18, 12.4]].map(([x, y]) => lamp(x, y)));
  add(null, () => [person(6.45, 5.35, BARISTA), stroll(2.6, 6.87, { c: C.yellow, skin: "#c98d68", legs: "#5b6272" }, "x", 1.1, 3.5, 11)]);
  // Quarteirão das casas; o terreno do relógio fica para a etapa seguinte da ilha.
  add(null, () => [...lot(9.95, 1.75, 11.9, 3.7), tree(12.35, 2.1, { sc: 1.1, tone: 1, kind: 1 })]);
  add(null, () => lot(9.75, 4.65, 12.5, 6.4), "casas");
  add("casas", () => [
    house(9.75, 4.7, 1.45, 1.6, { c: C.pink, shutters: C.blue, door: C.blue, floors: 2, balcony: true, solo: false, seed: 4 }),
    house(11.2, 4.7, 1.45, 1.6, { c: C.yellow, shutters: C.teal, door: C.teal, seed: 6 }),
    tree(12.3, 3.6, { sc: 0.95, kind: 2 }), bush(9.75, 4.2), bush(11.0, 4.3, { tone: 1 }),
    stroll(10.75, 6.62, { c: C.teal, skin: "#e0a882", hair: "#7a4a2a" }, "x", 9.6, 12.4, 13),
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
    ipe(11.1, 11.1, { sc: 1.45, falling: 4 }),
    ...bed(9.62, 9.62, 10.4, 10.4, 3), ...bed(11.75, 11.75, 12.45, 12.45, 6, ["#f7c948", "#ffffff", "#f08c6c"]),
    bench(9.85, 11.5), bench(11.55, 9.8, "y"), tree(12.2, 10.1, { sc: 0.95 }), tree(10.0, 12.3, { sc: 0.95, kind: 1, tone: 1 }),
    person(10.35, 11.05, { c: C.coral, skin: "#9b6a4c" }), dog(9.9, 11.25, 0.7),
  ]);
  add("fusca", () => [
    drive(fusca(7.38, 10.3, "#79b4dc", "y"), "y", 1, { seconds: 12, every: 21, road: [0.7, 13.1], cross: CROSS }),
    stroll(6.9, 2.4, { c: C.lilac, skin: "#8a5a40", hair: "#2a1a18" }, "y", 1.3, 6.4, 19),
  ]);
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
function city(add: Add<StepId>) {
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
  add(null, () => [ground(square(c, 9.38, 15.6, 0.35, 0.35)), ipe(c, c, { sc: 1.45, falling: 4 }), ...lot(13.05, 13.05, 15.15, 15.15)], "coreto");
  add(null, () => [
    ...bed(10.6, 9.6, 11.5, 9.95, 3), ...bed(9.6, 10.6, 9.95, 11.5, 14), bench(10.55, 13.55), bench(13.55, 10.55, "y"), bench(9.75, 12.85),
    tree(11.1, 15.0, { sc: 0.85, kind: 1, tone: 1 }), tree(15.1, 11.2, { sc: 0.85, kind: 2 }), bush(9.75, 13.2, { tone: 1 }), bush(13.3, 9.75, { tone: 1 }),
  ]);
  add("coreto", () => [
    ground(paving(9.38, c - 0.35, 15.6, c + 0.35, "#f3e4c8", 0.35) + paving(c - 0.35, 9.38, c + 0.35, 15.6, "#f3e4c8", 0.35) + waves(c, c, 2.05) + pond(14.35, 14.35, 0.92)),
    coreto(c, c),
    ipe(10.15, 14.4, { sc: 1.25, seed: 4, falling: 3 }), ipe(14.6, 10.15, { sc: 1.25, seed: 9, falling: 2 }), palm(15.1, 12.95), palm(12.95, 15.1, 2.0),
    duck(14.1, 14.35), duck(14.6, 14.1, -1), duck(14.35, 14.75, 1, "#f7e3a0"),
    person(12.2, 11.75, { z: 0.42, c: C.navy, skin: "#9b6a4c", hair: "#b98a4a", legs: "#5b6272" }), stroll(12.2, 14.2, { c: C.mint, skin: "#8a5a40" }, "y", 13.7, 15.3, 9),
    dog(10.1, 12.2, 0.6),
  ]);
  // Postes, carros e gente.
  add(null, () => [[3.5, 7.02], [0.7, 7.02], [7.02, 12.6], [7.02, 15.3], [9.55, 7.02], [15.3, 7.02], [7.02, 3.35], [7.02, 0.7], [15.3, 9.18], [9.18, 15.3]].map(([x, y]) => lamp(x, y)));
  // Os tempos são combinados: todos voltam a cada 26 segundos, e ninguém bate no cruzamento (scene.test.ts confere).
  const street = { every: 26, cross: CROSS };
  add(null, () => drive(fusca(7.38, 3.0, "#79b4dc", "y"), "y", 1, { ...street, seconds: 14 }));
  add(null, () => [
    person(6.45, 5.35, BARISTA), stroll(6.9, 2.2, { c: C.lilac, skin: "#8a5a40", hair: "#7a4a2a", legs: "#5b6272" }, "y", 0.9, 6.5, 21),
    stroll(11.0, 6.62, { c: C.teal, skin: "#e0a882", hair: "#2a1a18" }, "x", 9.8, 12.2, 12),
    stroll(13.9, 6.62, { c: C.yellow, skin: "#8a5a40", hair: "#b98a4a", legs: "#5b6272" }, "x", 12.7, 15.1, 14),
    person(10.35, 11.9, { c: C.coral, skin: "#9b6a4c" }), stroll(2.6, 6.87, { c: C.red, skin: "#c98d68", hair: "#7a4a2a", legs: "#5b6272" }, "x", 1.0, 3.5, 12),
  ]);
  add("kombi", () => [
    drive(kombi(10.3, 8.16), "x", 1, { ...street, seconds: 16 }), drive(fusca(2.3, 7.36, C.yellow, "x", -1), "x", -1, { ...street, seconds: 15 }),
    drive(fusca(8.22, 13.3, "#ef8f7a", "y", -1), "y", -1, { ...street, seconds: 14 }),
    stroll(6.6, 13.9, { c: C.blue, skin: "#e0a882", hair: "#2a1a18" }, "y", 12.3, 15.2, 13),
    stroll(14.3, 12.2, { c: C.lilac, skin: "#c98d68", hair: "#b98a4a", legs: "#5b6272" }, "x", 13.9, 15.3, 8),
    stroll(13.9, 9.2, { c: C.pink, skin: "#e0a882", hair: "#7a4a2a", legs: "#5b6272" }, "x", 9.6, 15.0, 22),
    stroll(6.9, 9.75, { c: C.yellow, skin: "#c98d68", hair: "#2a1a18" }, "y", 9.4, 12.2, 14),
    balloon(-76, -66),
  ]);
  // A cidade está completa: a ponte leva ao primeiro bairro.
  add("kombi", () => [ground(dirt([[15.85, 0.15], [15.6, 1.5], [15.68, 4], [15.65, 6.45]], 0.42, 8)), footbridge("out", FULL, VIEW)]);
}

/** A cidade completa: o tamanho da ilha e o quadro. */
const FULL: Area = [0, 0, 16, 16];
const VIEW: Land["view"] = [-420, -110, 840, 560];
/** A ilha cresce duas vezes. `from`: a etapa em que cada tamanho começa. */
export const CITY: (Land & { from: number })[] = [
  { from: 0, area: [1, 1, 9.2, 9.2], ground: villageGround, fill: village, view: [-222, -26, 444, 296], clouds: [[0.86, 0.14, 0.75], [0.945, 0.26, 0.45], [0.1, 0.2, 0.55]] },
  { from: STAGE.ruas, area: [0.7, 0.7, 13.1, 13.1], ground: cityGround, fill: town, view: [-315, -34, 630, 420], clouds: [[0.82, 0.13, 0.95], [0.94, 0.25, 0.6], [0.11, 0.21, 0.75]] },
  { from: STAGE.vizinhos, area: FULL, ground: cityGround, fill: city, view: VIEW, clouds: [[0.64, 0.09, 1.1], [0.94, 0.27, 0.8], [0.07, 0.35, 0.8]] },
];
