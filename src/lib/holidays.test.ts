import { describe, expect, it } from "vitest";
import { getHolidayName } from "./holidays";

describe("getHolidayName", () => {
  it("reconhece feriados fixos", () => {
    expect(getHolidayName("2026-12-25")).toBe("Natal");
    expect(getHolidayName("2026-04-21")).toBe("Tiradentes");
    expect(getHolidayName("2026-11-20")).toBe("Consciência Negra");
  });

  it("calcula feriados móveis a partir da Páscoa", () => {
    // Páscoa 2026: 5 de abril
    expect(getHolidayName("2026-04-03")).toBe("Sexta-feira Santa");
    expect(getHolidayName("2026-02-17")).toBe("Carnaval");
    expect(getHolidayName("2026-06-04")).toBe("Corpus Christi");
    // Páscoa 2027: 28 de março
    expect(getHolidayName("2027-03-26")).toBe("Sexta-feira Santa");
  });

  it("retorna null para dias comuns e entradas inválidas", () => {
    expect(getHolidayName("2026-12-19")).toBeNull();
    expect(getHolidayName("")).toBeNull();
  });
});
