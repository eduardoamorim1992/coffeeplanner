import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { ACCENTS, LOOKS } from "@/hooks/useLook";

/**
 * Lê src/looks.css como o navegador leria (ordem e peso dos seletores) e confere, em cada
 * tema, no claro e no escuro, se dá para ler o texto (AA: 4,5) e ver bolinhas e barras (3).
 */
const css = readFileSync("src/looks.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
  selectors: selector.split(/,(?![^(]*\))/).map((s) => s.trim()),
  vars: [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()] as const),
}));

const root = document.documentElement;
const weight = (selector: string) => (selector.match(/\.|\[|:root/g) ?? []).length;

type Vars = Record<string, string>;
function varsOf(look: string, dark: boolean, accent?: string): Vars {
  root.className = dark ? "dark" : "";
  root.dataset.look = look;
  if (accent) root.dataset.accent = accent;
  else delete root.dataset.accent;
  const out: Vars = {};
  rules
    .map((r) => ({ ...r, weight: Math.max(-1, ...r.selectors.filter((s) => root.matches(s)).map(weight)) }))
    .filter((r) => r.weight >= 0)
    .sort((a, b) => a.weight - b.weight)
    .forEach((r) => r.vars.forEach(([name, value]) => (out[name] = value)));
  return out;
}

type Rgb = [number, number, number];
function rgb(vars: Vars, name: string): Rgb {
  const value = vars[`--${name}`];
  const ref = /^var\(--([\w-]+)\)$/.exec(value ?? "");
  if (ref) return rgb(vars, ref[1]);
  const hsl = /^([\d.]+) ([\d.]+)% ([\d.]+)%$/.exec(value ?? "");
  if (!hsl) throw new Error(`--${name}: "${value}" não é uma cor`);
  const [h, s, l] = [Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100];
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}
const over = (top: Rgb, alpha: number, under: Rgb): Rgb => top.map((c, i) => c * alpha + under[i] * (1 - alpha)) as Rgb;
function contrast(a: Rgb, b: Rgb): number {
  const lum = (c: Rgb) => {
    const [r, g, bl] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const STATUS = ["danger", "info", "quiet", "success", "warning"];

/** Tudo o que as telas põem uma cor em cima da outra: [texto, fundo, nome, mínimo]. */
function pairs(vars: Vars): [Rgb, Rgb, string, number][] {
  const c = (name: string) => rgb(vars, name);
  const out: [Rgb, Rgb, string, number][] = [];
  const surfaces = ["background", "card", "popover"];

  for (const s of surfaces) {
    const base = c(s);
    const text = (ink: string, bg: Rgb, where: string) => out.push([c(ink), bg, `${ink} em ${where}`, 4.5]);
    for (const ink of ["foreground", "muted-foreground", "primary-ink", ...STATUS.map((x) => `${x}-ink`)]) text(ink, base, s);
    for (const mark of ["primary", "ring", ...STATUS]) out.push([c(mark), base, `${mark} em ${s}`, 3]);
    for (const mark of STATUS) {
      // Linhas e avisos pintados com 10% da cor; etiquetas, com 15%.
      const row = over(c(mark), 0.1, base);
      text("foreground", row, `${mark}/10 sobre ${s}`);
      text("muted-foreground", row, `${mark}/10 sobre ${s}`);
      text(`${mark}-ink`, over(c(mark), 0.15, base), `${mark}/15 sobre ${s}`);
    }
    // Fora dos cartões, a cor principal só aparece mais fraca.
    text("primary-ink", over(c("primary"), s === "background" ? 0.1 : 0.15, base), `primary clarinho sobre ${s}`);
    out.push([c("primary-foreground"), over(c("primary"), 0.9, base), `botão com o mouse em cima, sobre ${s}`, 4.5]);
    out.push([c("danger-foreground"), over(c("danger-solid"), 0.9, base), `botão de excluir com o mouse em cima, sobre ${s}`, 4.5]);
  }
  for (const ink of ["foreground", "muted-foreground", "primary-ink"]) out.push([c(ink), c("muted"), `${ink} em muted`, 4.5]);
  out.push([c("primary-foreground"), c("primary"), "botão principal", 4.5]);
  out.push([c("danger-foreground"), c("danger-solid"), "botão de excluir", 4.5]);
  out.push([c("success-foreground"), c("success"), "visto da concluída", 3]);

  for (const s of ["sidebar-background", "sidebar-accent"]) {
    const base = c(s);
    for (const ink of ["sidebar-foreground", "sidebar-muted"]) out.push([c(ink), base, `${ink} em ${s}`, 4.5]);
    out.push([c("sidebar-primary"), base, `sidebar-primary em ${s}`, 3]);
    for (const mark of ["primary", "warning"])
      out.push([c(`sidebar-${mark}-ink`), over(c(`sidebar-${mark}`), 0.15, base), `número (${mark}) em ${s}`, 4.5]);
  }
  return out;
}

afterEach(() => {
  root.className = "";
  delete root.dataset.look;
  delete root.dataset.accent;
});

const others = LOOKS.map((l) => l.id).filter((id) => id !== "classic");
const modes = [
  ["claro", false],
  ["escuro", true],
] as const;

describe("temas em looks.css", () => {
  it.each(others)("%s: o escuro repete toda cor do claro", (id) => {
    const colors = (selector: string) =>
      rules
        .filter((r) => r.selectors.includes(selector))
        .flatMap((r) => r.vars.filter(([, value]) => /^[\d.]+ [\d.]+% [\d.]+%$/.test(value)).map(([name]) => name));
    const light = colors(`[data-look="${id}"]`);
    expect(light.length).toBeGreaterThan(25);
    expect(light.filter((name) => !colors(`.dark[data-look="${id}"]`).includes(name))).toEqual([]);
  });

  describe.each(modes)("no %s", (_, dark) => {
    const failures = (vars: Vars) =>
      pairs(vars)
        .map(([a, b, name, min]) => ({ name, min, got: contrast(a, b) }))
        .filter((p) => p.got < p.min)
        .map((p) => `${p.name}: ${p.got.toFixed(2)} (mínimo ${p.min})`)
        .join("\n");

    it.each(others)("%s: tudo se lê", (id) => {
      const list = failures(varsOf(id, dark));
      expect(list, list).toBe("");
    });
    it.each(ACCENTS.map((a) => a.id))("clássico com destaque %s: tudo se lê", (id) => {
      const list = failures(varsOf("classic", dark, id));
      expect(list, list).toBe("");
    });
  });
});
