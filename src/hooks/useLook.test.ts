import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Abre o sistema de novo, com o que ficou guardado no aparelho. */
async function openApp() {
  vi.resetModules();
  const look = await import("./useLook");
  look.applyLook();
  return look;
}

const onPage = () => ({ look: document.documentElement.dataset.look, accent: document.documentElement.dataset.accent });
const fontLinks = () => [...document.head.querySelectorAll<HTMLLinkElement>("link[data-look-fonts]")].map((l) => new URL(l.href));

beforeEach(() => localStorage.clear());

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  delete document.documentElement.dataset.look;
  delete document.documentElement.dataset.accent;
  document.head.querySelectorAll("link[data-look-fonts]").forEach((l) => l.remove());
});

describe("tema do sistema", () => {
  it("quem nunca escolheu fica no Clássico", async () => {
    await openApp();
    expect(onPage()).toEqual({ look: "classic", accent: "crimson" });
  });

  it("quem já tinha escolhido uma cor de destaque continua com ela", async () => {
    localStorage.setItem("accent", "ocean");
    await openApp();
    expect(onPage()).toEqual({ look: "classic", accent: "ocean" });
  });

  it("a escolha continua depois de recarregar", async () => {
    const { setLook } = await openApp();
    setLook("cyberpunk");
    expect(onPage().look).toBe("cyberpunk");

    await openApp();
    expect(onPage().look).toBe("cyberpunk");
  });

  it("a cor de destaque é só do Clássico e volta com ele", async () => {
    const { setLook, setAccent } = await openApp();
    setAccent("violet");
    setLook("cafe");
    expect(onPage()).toEqual({ look: "cafe", accent: undefined });

    setLook("classic");
    expect(onPage()).toEqual({ look: "classic", accent: "violet" });
  });

  it("um tema que não existe mais vira Clássico", async () => {
    localStorage.setItem("look", "vaporwave");
    await openApp();
    expect(onPage().look).toBe("classic");
  });

  it("muda mesmo quando o navegador não deixa guardar", async () => {
    const { setLook } = await openApp();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("sem espaço");
    });
    setLook("notebook");
    expect(onPage().look).toBe("notebook");
  });

  it("as letras de um tema baixam só quando ele aparece, e uma vez só", async () => {
    const { setLook } = await openApp();
    expect(fontLinks()).toEqual([]);

    setLook("cyberpunk");
    setLook("classic");
    setLook("cyberpunk");
    expect(fontLinks()).toHaveLength(1);
  });

  it("a letra desenhada dos títulos vem sem os números, porque nela o 7 parece 1", async () => {
    const { setLook } = await openApp();
    setLook("comic");

    const [body, title] = fontLinks();
    expect(body.searchParams.get("text")).toBeNull();
    expect(title.searchParams.get("family")).toBe("Bangers");
    expect(title.searchParams.get("text")).toContain("ã");
    expect(title.searchParams.get("text")).not.toMatch(/[0-9]/);
  });
});
