import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DAILY_LIMIT, missingText, nextStep, openedText, STAGE, stageAt, VILLAGE_STEPS } from "./steps";

describe("etapas da vila", () => {
  it("abrem em ordem, uma de cada vez", () => {
    const at = VILLAGE_STEPS.map((s) => s.at);
    expect(at).toEqual([...new Set(at)].sort((a, b) => a - b));
    expect(new Set(VILLAGE_STEPS.map((s) => s.id)).size).toBe(VILLAGE_STEPS.length);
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

  it("depois da última, a vila está completa", () => {
    const last = VILLAGE_STEPS[VILLAGE_STEPS.length - 1].at;
    expect(nextStep(last)).toBeNull();
    expect(nextStep(last + 300)).toBeNull();
    expect(missingText(last)).toBe("Sua vila está completa.");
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
