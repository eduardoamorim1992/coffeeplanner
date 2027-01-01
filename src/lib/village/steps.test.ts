import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAILY_LIMIT, lastStage, missingText, nextStep, openedText, placeAt, placeNumber, STAGE, stageAt, stops, VILLAGE_STEPS } from "./steps";

const CITY = VILLAGE_STEPS.length;

describe("etapas da vila", () => {
  it("abrem em ordem, uma de cada vez", () => {
    const at = VILLAGE_STEPS.map((s) => s.at);
    expect(at).toEqual([...new Set(at)].sort((a, b) => a - b));
    expect(new Set(VILLAGE_STEPS.map((s) => s.id)).size).toBe(CITY);
    VILLAGE_STEPS.forEach((s, i) => {
      expect(stageAt(s.at - 1)).toBe(i);
      expect(stageAt(s.at)).toBe(i + 1);
      expect(STAGE[s.id]).toBe(i + 1);
    });
  });

  it("dizem quanto falta para a próxima", () => {
    expect(nextStep(0)).toMatchObject({ done: 0, total: 1, missing: 1 });
    expect(nextStep(17)).toMatchObject({ done: 7, total: 10, missing: 3 });
    expect(missingText(17)).toBe("Faltam 3 atividades para abrir a padaria.");
    expect(missingText(19)).toBe("Falta 1 atividade para abrir a padaria.");
  });

  it("contam o que abriu", () => {
    expect(openedText(3, 4)).toBe("A padaria abriu!");
    expect(openedText(1, 4)).toBe("3 novidades na sua vila!");
  });

  it("o limite por dia é o mesmo do banco", () => {
    const sql = readFileSync("supabase/migrations/20261231200000_vila.sql", "utf8");
    expect(sql).toContain(`v.no_dia < ${DAILY_LIMIT};`);
  });
});

describe("a vila não tem fim", () => {
  it("com qualquer total de atividades, sempre falta pouco para a próxima novidade", () => {
    let before = -1;
    for (let points = 0; points <= 40_000; points++) {
      const stage = stageAt(points);
      const { step, done, total, missing } = nextStep(points);
      const right = stage >= before && done >= 0 && missing > 0 && done + missing === total && total <= 50 && stageAt(points + missing) === stage + 1 && stageAt(points + missing - 1) === stage && Boolean(step.name);
      // Um expect por ponto levaria segundos.
      if (!right) throw new Error(`com ${points} atividades`);
      before = stage;
    }
    expect(before).toBe(CITY + Math.floor((40_000 - 500) / 30));
  });

  it("depois da cidade vem um bairro atrás do outro, cada um começando pela ponte", () => {
    const places = Array.from({ length: 200 }, (_, i) => placeNumber(i));
    expect(new Set(places.map((p) => p.name)).size).toBe(200);
    places.slice(1).forEach((p, i) => {
      expect(p.first).toBe(lastStage(places[i]));
      expect(p.steps).toHaveLength(10);
      expect(p.steps[0].id).toBe("ponte");
      expect(p.steps.map((s) => s.at)).toEqual(Array.from({ length: 10 }, (_, k) => 500 + (i * 10 + k + 1) * 30));
      expect(placeAt(p.first + 1)).toBe(p);
      expect(placeAt(lastStage(p))).toBe(p);
    });
    expect(places.slice(0, 6).map((p) => p.name)).toEqual(["Vila do café", "Praia do Sol", "Parque das Luzes", "Serra do Café", "Avenida Central", "Praia das Conchas"]);
    // Acabaram os nomes de um tipo: eles voltam numerados.
    expect(placeNumber(1 + 4 * 6).name).toBe("Praia do Sol 2");
  });

  it("os textos concordam com o nome do lugar", () => {
    expect(missingText(500)).toBe("Faltam 30 atividades para chegar à Praia do Sol.");
    expect(missingText(829)).toBe("Falta 1 atividade para chegar ao Parque das Luzes.");
    expect(missingText(1094)).toBe("Faltam 6 atividades para inaugurar a montanha-russa.");
    expect(openedText(18, 19)).toBe("A ponte chegou à Praia do Sol!");
    expect(openedText(28, 29)).toBe("A ponte chegou ao Parque das Luzes!");
    expect([0, 1, 2].map((i) => placeNumber(i).where)).toEqual(["na vila do café", "na Praia do Sol", "no Parque das Luzes"]);
  });

  it("quem passou por vários lugares de uma vez vê os últimos, um por um", () => {
    expect(stops(3, 9)).toEqual([9]);
    expect(stops(18, 19)).toEqual([19]);
    expect(stops(16, 19)).toEqual([18, 19]);
    expect(stops(18, 37)).toEqual([28, 37]);
    expect(stops(0, 37)).toEqual([18, 28, 37]);
    expect(stops(0, 300)).toEqual([288, 298, 300]);
  });
});
