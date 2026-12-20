import { describe, expect, it } from "vitest";
import { gerarSenhaTemporaria } from "../../api/_lib/senha";

describe("gerarSenhaTemporaria", () => {
  it("três blocos de 4, sem caracteres que confundem, com maiúscula, minúscula e número", () => {
    const vistas = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const s = gerarSenhaTemporaria();
      expect(s).toMatch(/^[A-HJKMNP-Za-hjkmnp-z2-9]{4}-[A-HJKMNP-Za-hjkmnp-z2-9]{4}-[A-HJKMNP-Za-hjkmnp-z2-9]{4}$/);
      expect(s).toMatch(/[A-Z]/);
      expect(s).toMatch(/[a-z]/);
      expect(s).toMatch(/\d/);
      vistas.add(s);
    }
    expect(vistas.size).toBe(200);
  });
});
