import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { lastStage, placeAt, placeNumber, STAGE, VILLAGE_STEPS } from "../steps";
import { land as avenue } from "./avenue";
import { land as beach } from "./beach";
import { CITY } from "./city";
import { P } from "./engine";
import { land as fair } from "./fair";
import { land as farm } from "./farm";
import { drawChange, drawLife, drawStage, prepare, pullBack, SKY, traffic } from "./scene";

const CITY_LAST = VILLAGE_STEPS.length;
/** A cidade e um bairro de cada tipo. */
const LAST = lastStage(placeNumber(4));
const stages = Array.from({ length: LAST + 1 }, (_, i) => i);
/** Os lugares completos. */
const FULL = [0, 1, 2, 3, 4].map((i) => lastStage(placeNumber(i)));

beforeAll(async () => {
  for (const stage of FULL) await prepare(stage);
});

/** O que há de errado no desenho. Ler com o DOMParser levaria meio segundo por etapa. */
function problems(svg: string): string[] {
  const open: string[] = [];
  const found: string[] = svg.match(/NaN|undefined|Infinity/g) ?? [];
  for (const [, end, tag, self] of svg.matchAll(/<(\/?)([\w:]+)[^<>]*?(\/?)>/g)) {
    if (end) {
      const last = open.pop();
      if (last !== tag) found.push(`</${tag}> fecha <${last}>`);
    } else if (!self) open.push(tag);
  }
  const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  const loose = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]).filter((id) => !ids.has(id));
  return [...found, ...open.map((t) => `<${t}> aberto`), ...loose.map((id) => `sem #${id}`)];
}
const frame = (svg: string) => /viewBox="([^"]+)"/.exec(svg)?.[1] ?? "";
const count = (svg: string, what: RegExp) => svg.match(what)?.length ?? 0;
const light = [
  ["de dia", false],
  ["de noite", true],
] as const;

describe("desenho da vila", () => {
  it.each(light)("%s, toda etapa sai inteira e diferente da anterior", (_, dark) => {
    const all = stages.map((s) => drawStage(s, dark));
    all.forEach((svg) => expect(problems(svg)).toEqual([]));
    expect(new Set(all).size).toBe(stages.length);
  });

  it("quando um tipo de bairro volta, vem com outras cores", () => {
    const again = (i: number) => [i, i + 4, i + 8].map((n) => drawStage(lastStage(placeNumber(n)), false));
    for (const i of [1, 2, 3, 4]) {
      const looks = again(i);
      expect(new Set(looks).size).toBe(3);
      looks.forEach((svg) => expect(problems(svg)).toEqual([]));
    }
  });

  it("é um SVG que o navegador entende", () => {
    const doc = new DOMParser().parseFromString(drawStage(3, true), "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.documentElement.tagName).toBe("svg");
  });

  it("sai sempre igual, mesmo alternando entre dia e noite", () => {
    const day = drawStage(10, false);
    drawStage(10, true);
    expect(drawStage(10, false)).toBe(day);
  });

  it("o quadro só muda quando a ilha cresce, sempre em 3 por 2", () => {
    const frames = stages.map((s) => frame(drawStage(s, false)));
    expect(stages.slice(1).filter((s) => frames[s] !== frames[s - 1])).toEqual([STAGE.ruas, STAGE.vizinhos]);
    for (const f of new Set(frames)) {
      const [, , w, h] = f.split(" ").map(Number);
      expect(w / h).toBeCloseTo(1.5);
    }
  });

  it("a ponte que sai de um lugar chega ao outro na mesma altura", () => {
    const city = CITY[CITY.length - 1];
    for (const { area: [x0, y0, x1, y1], view } of [city, beach, fair, farm, avenue]) {
      expect(view).toEqual(city.view);
      expect(P(x0, y1)[1]).toBeCloseTo(192);
      expect(P(x1, y0)[1]).toBeCloseTo(192);
    }
  });

  it("o céu é o mesmo fundo que a tela mostra enquanto o desenho não chega", () => {
    const css = readFileSync("src/index.css", "utf8");
    expect(css).toMatch(new RegExp(`\\.village-scene \\{[^}]*background-color: ${SKY.day}`));
    expect(css).toMatch(new RegExp(`\\.dark \\.village-scene \\{[^}]*background-color: ${SKY.night}`));
  });
});

describe("passagem entre etapas", () => {
  it.each(stages.slice(1))("para a %i, as novidades ficam em folhas separadas", (to) => {
    const layers = drawChange(to - 1, to, true);
    if (to === STAGE.ruas || to === STAGE.vizinhos || placeAt(to) !== placeAt(to - 1)) {
      expect(layers).toBeNull();
      return;
    }
    expect(layers.length).toBeGreaterThan(1);
    layers.forEach((l, i) => {
      expect(l.grows).toBe(i % 2 === 1);
      expect(problems(l.svg)).toEqual([]);
      expect(count(l.svg, /class="village-pop"/g) > 0).toBe(l.grows);
    });
  });

  it.each([13, 27, 36, 44, 55])("para a %i, toda peça está em alguma folha, uma vez só", (to) => {
    const shapes = (svg: string) => count(svg, /<(path|polygon|circle|ellipse|rect|polyline|line)\b/g);
    const layers = drawChange(to - 1, to, false);
    expect(layers.reduce((sum, l) => sum + shapes(l.svg), 0)).toBe(shapes(drawStage(to, false)));
  });

  it("quando a ilha aumenta, o desenho antigo encolhe até o lugar dele no novo", () => {
    expect(pullBack(1, STAGE.ruas - 1)).toBeNull();
    for (const [from, to] of [[STAGE.ruas - 1, STAGE.ruas], [STAGE.ruas, STAGE.vizinhos], [0, CITY_LAST]]) {
      const { scale, origin } = pullBack(from, to);
      const [ox, oy] = origin.split(" ").map((n) => parseFloat(n) / 100);
      const [[ax, ay, aw, ah], [bx, by, bw, bh]] = [from, to].map((s) => frame(drawStage(s, false)).split(" ").map(Number));
      // Os cantos do quadro antigo, já encolhido, medidos no desenho novo.
      expect(bx + (ox - ox * scale) * bw).toBeCloseTo(ax, 0);
      expect(by + (oy - oy * scale) * bh).toBeCloseTo(ay, 0);
      expect(scale * bw).toBeCloseTo(aw);
      expect(scale * bh).toBeCloseTo(ah);
    }
  });

  it("novidades demais de uma vez trocam o quadro inteiro", () => {
    expect(drawChange(STAGE.vizinhos, CITY_LAST, false)).toBeNull();
  });
});

describe("vila em movimento", () => {
  const scenes = [0, 5, STAGE.vizinhos - 1, ...FULL].flatMap((stage) => light.map(([when, dark]) => [stage, when, dark] as const));

  it.each(scenes)("na etapa %i, %s, cada pedaço sai inteiro e com um caminho que o navegador aceita", (stage, _, dark) => {
    const parts = drawLife(stage, dark);
    parts.forEach(({ svg }) => expect(problems(svg)).toEqual([]));
    const moves = parts.flatMap((p) => p.move ?? []);
    expect(moves.length).toBeGreaterThan(5);
    for (const { frames, ms, from, origin } of moves) {
      const at = frames.map((k) => k.offset);
      expect(at[0]).toBe(0);
      expect(at[at.length - 1]).toBe(1);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(JSON.stringify(frames) + origin).not.toMatch(/NaN|null|undefined|Infinity/);
      expect(frames.every((k) => k.opacity === undefined || (+k.opacity >= 0 && +k.opacity <= 1))).toBe(true);
      expect(ms).toBeGreaterThan(0);
      expect(from).toBeGreaterThanOrEqual(0);
      expect(from).toBeLessThanOrEqual(1);
    }
  });

  it("a primeira folha cobre o quadro inteiro, e o total cabe num celular", () => {
    for (const [stage, , dark] of scenes) {
      const parts = drawLife(stage, dark);
      expect(parts[0].box).toEqual({ left: 0, top: 0, width: 100, height: 100 });
      expect(parts[0].move).toBeUndefined();
      expect(parts.filter((p) => !p.move).length).toBeLessThanOrEqual(13);
      expect(parts.length).toBeLessThanOrEqual(105);
    }
  });

  /** O espaço de um carro na rua depois de tantos segundos; null quando ele está fora dela. */
  type Car = ReturnType<typeof traffic>[number];
  function boxAt({ ms, from, frames, b }: Car, seconds: number): { box: number[]; seen: number; moved: number } {
    const at = (from + (seconds * 1000) / ms) % 1;
    const i = Math.max(1, frames.findIndex((q) => q.at >= at));
    const [p, q] = [frames[i - 1], frames[i]];
    const mid = (k: "x" | "y" | "o") => p[k] + (q[k] - p[k]) * (q.at > p.at ? (at - p.at) / (q.at - p.at) : 0);
    // Da tela de volta para o mapa.
    const [dx, dy] = [mid("x") / 48 + mid("y") / 24, mid("y") / 24 - mid("x") / 48];
    return { box: [b[0] + dx, b[1] + dy, b[3] + dx, b[4] + dy], seen: mid("o"), moved: Math.hypot(dx, dy) };
  }

  it("carros, trens e barcos saem do lugar em que estão no desenho parado", () => {
    for (const stage of [STAGE.vizinhos - 1, ...FULL]) {
      const cars = traffic(stage);
      expect(cars.length).toBeGreaterThan(0);
      for (const car of cars) {
        const { seen, moved } = boxAt(car, 0);
        expect(moved).toBeLessThan(0.01);
        expect(seen).toBeCloseTo(1);
      }
    }
  });

  it("e ninguém bate", () => {
    for (const stage of [STAGE.vizinhos - 1, ...FULL]) {
      const cars = traffic(stage);
      for (let t = 0; t < 540; t += 0.2) {
        const here = cars.map((c) => boxAt(c, t)).filter((c) => c.seen > 0.2);
        here.forEach(({ box: a }, i) =>
          here.slice(i + 1).forEach(({ box: b }) => {
            const hit = a[0] < b[2] - 0.01 && b[0] < a[2] - 0.01 && a[1] < b[3] - 0.01 && b[1] < a[3] - 0.01;
            if (hit) throw new Error(`batida na etapa ${stage} aos ${t.toFixed(1)} s: ${a.map((v) => v.toFixed(1))} e ${b.map((v) => v.toFixed(1))}`);
          })
        );
      }
    }
  });
});
