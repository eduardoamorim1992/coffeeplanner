import { describe, expect, it } from "vitest";
import { getISOWeek } from "./dates";

describe("getISOWeek", () => {
  it.each([
    ["2026-01-01", 1], // quinta: semana 1 de 2026
    ["2026-12-27", 52], // domingo
    ["2026-12-28", 53], // 2026 tem 53 semanas
    ["2027-01-03", 53], // domingo ainda na semana 53 de 2026
    ["2027-01-04", 1],
    ["2021-01-01", 53], // sexta pertence à última semana de 2020
    ["2024-12-30", 1], // segunda já é semana 1 de 2025
  ])("%s → semana %i", (iso, week) => {
    const [y, m, d] = iso.split("-").map(Number);
    expect(getISOWeek(new Date(y, m - 1, d))).toBe(week);
  });
});
