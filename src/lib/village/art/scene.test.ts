import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STAGE, VILLAGE_STEPS } from "../steps";
import { drawChange, drawStage, pullBack, SKY } from "./scene";

const LAST = VILLAGE_STEPS.length;
const stages = Array.from({ length: LAST + 1 }, (_, i) => i);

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

describe("desenho da vila", () => {
  it.each([
    ["de dia", false],
    ["de noite", true],
  ])("%s, toda etapa sai inteira e diferente da anterior", (_, dark) => {
    const all = stages.map((s) => drawStage(s, dark));
    all.forEach((svg) => expect(problems(svg)).toEqual([]));
    expect(new Set(all).size).toBe(stages.length);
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

  it("o céu é o mesmo fundo que a tela mostra enquanto o desenho não chega", () => {
    const css = readFileSync("src/index.css", "utf8");
    expect(css).toMatch(new RegExp(`\\.village-scene \\{[^}]*background-color: ${SKY.day}`));
    expect(css).toMatch(new RegExp(`\\.dark \\.village-scene \\{[^}]*background-color: ${SKY.night}`));
  });
});

describe("passagem entre etapas", () => {
  it.each(stages.slice(1))("para a %i, as novidades ficam em folhas separadas", (to) => {
    const layers = drawChange(to - 1, to, true);
    if (to === STAGE.ruas || to === STAGE.vizinhos) {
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

  it("toda peça da etapa nova está em alguma folha, uma vez só", () => {
    const shapes = (svg: string) => count(svg, /<(path|polygon|circle|ellipse|rect|polyline|line)\b/g);
    const layers = drawChange(12, 13, false);
    expect(layers.reduce((sum, l) => sum + shapes(l.svg), 0)).toBe(shapes(drawStage(13, false)));
  });

  it("quando a ilha aumenta, o desenho antigo encolhe até o lugar dele no novo", () => {
    expect(pullBack(1, STAGE.ruas - 1)).toBeNull();
    for (const [from, to] of [[STAGE.ruas - 1, STAGE.ruas], [STAGE.ruas, STAGE.vizinhos], [0, LAST]]) {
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
    expect(drawChange(STAGE.vizinhos, LAST, false)).toBeNull();
  });
});
