import { describe, expect, it } from "vitest";
import { capitalizeFirst, kpiCompletedColor, kpiPendingColor, kpiRateColor } from "./utils";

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

  it("taxa por faixa", () => {
    expect(kpiRateColor(95, 10)).toBe("text-green-500");
    expect(kpiRateColor(70, 10)).toBe("text-amber-500");
    expect(kpiRateColor(30, 10)).toBe("text-red-500");
  });

  it("pendentes em âmbar, concluídas em verde", () => {
    expect(kpiPendingColor(3)).toBe("text-amber-500");
    expect(kpiCompletedColor(3)).toBe("text-green-500");
  });
});
