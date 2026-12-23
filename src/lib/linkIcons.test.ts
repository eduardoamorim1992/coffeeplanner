import { describe, expect, it } from "vitest";
import { LINK_COLORS, LINK_ICON_GROUPS, cleanLinkVisual, linkColorHex, linkIconOption, searchLinkIcons } from "./linkIcons";

describe("ícones dos links", () => {
  const chaves = LINK_ICON_GROUPS.flatMap((g) => g.icons.map((i) => i.key));

  it("chaves únicas e no formato que o banco aceita", () => {
    expect(new Set(chaves).size).toBe(chaves.length);
    for (const k of chaves) expect(k).toMatch(/^[a-z0-9-]{1,40}$/);
    for (const c of LINK_COLORS) expect(c.key).toMatch(/^[a-z]{1,20}$/);
    expect(chaves.length).toBeGreaterThanOrEqual(50);
  });

  it("acha o ícone e a cor pela chave; chave desconhecida vira automático", () => {
    expect(linkIconOption("truck")?.label).toBe("Logística");
    expect(linkIconOption("nao-existe")).toBeNull();
    expect(linkIconOption(null)).toBeNull();
    expect(linkColorHex("azul")).toBe("#2563eb");
    expect(linkColorHex("roxo-neon")).toBeNull();
  });

  it("só manda para o banco o que existe na lista", () => {
    expect(cleanLinkVisual({ icone: "truck", cor: "azul" })).toEqual({ icone: "truck", cor: "azul" });
    expect(cleanLinkVisual({ icone: "<script>", cor: "#fff" })).toEqual({ icone: null, cor: null });
    expect(cleanLinkVisual(undefined)).toEqual({ icone: null, cor: null });
  });

  it("busca sem acento, pelo nome ou pelo grupo", () => {
    const logistica = searchLinkIcons("logistica");
    expect(logistica.flatMap((g) => g.icons.map((i) => i.key))).toEqual(["truck"]);
    const financas = searchLinkIcons("finanças");
    expect(financas).toHaveLength(1);
    expect(financas[0].icons.length).toBeGreaterThan(3);
    expect(searchLinkIcons("zzz")).toEqual([]);
    expect(searchLinkIcons("  ")).toBe(LINK_ICON_GROUPS);
  });
});
