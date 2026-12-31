import { describe, expect, it } from "vitest";
import { capitalizeFirst, kpiCompletedColor, kpiPendingColor, kpiRateColor, rateBarColor, rateLevel } from "./utils";

describe("capitalizeFirst", () => {
  it("só a primeira letra vira maiúscula", () => {
    expect(capitalizeFirst("dezembro de 2026")).toBe("Dezembro de 2026");
    expect(capitalizeFirst("segunda-feira")).toBe("Segunda-feira");
    expect(capitalizeFirst("ótimo")).toBe("Ótimo");
    expect(capitalizeFirst("")).toBe("");
  });
});

describe("cores dos indicadores", () => {
  it("zero fica neutro", () => {
    expect(kpiCompletedColor(0)).toBe("text-muted-foreground");
    expect(kpiPendingColor(0)).toBe("text-muted-foreground");
    expect(kpiRateColor(0, 0)).toBe("text-muted-foreground");
  });

  it("taxa por faixa, a mesma em todas as telas: 70% e 40%", () => {
    expect(rateLevel(70, 10)).toBe("good");
    expect(rateLevel(69, 10)).toBe("attention");
    expect(rateLevel(40, 10)).toBe("attention");
    expect(rateLevel(39, 10)).toBe("bad");
    expect(rateLevel(0, 0)).toBe("none");
    expect(kpiRateColor(74, 10)).toContain("success");
    expect(kpiRateColor(50, 10)).toContain("warning");
    expect(kpiRateColor(30, 10)).toContain("danger");
    expect(rateBarColor(74, 10)).toContain("success");
  });

  it("pendentes na cor de atenção, concluídas na de concluída", () => {
    expect(kpiPendingColor(3)).toContain("warning");
    expect(kpiCompletedColor(3)).toContain("success");
  });
});
