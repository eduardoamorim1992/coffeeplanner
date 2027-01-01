/**
 * Os desenhos da vila prontos para a tela. O código que desenha só é baixado
 * quando a vila aparece, e cada desenho é feito com o navegador à toa.
 */
import type { Part } from "./art/scene";
import { placeAt } from "./steps";

/** Espera o navegador ficar à toa, no máximo por esses milissegundos. */
const idle = (timeout: number) =>
  new Promise<void>((go) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => go(), { timeout });
    else setTimeout(go, 50);
  });
const art = async (stage: number) => {
  const module = await import("./art/scene");
  await module.prepare(stage);
  await idle(800);
  return module;
};

const toUrl = (svg: string): string => URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
/** Endereço de um desenho que já está pronto para aparecer sem piscar. */
async function toReadyUrl(svg: string): Promise<string> {
  const img = new Image();
  img.src = toUrl(svg);
  await img.decode().catch(() => {});
  return img.src;
}

/** Guarda o que foi feito para cada etapa até a aba fechar: são poucas por visita. */
function once<T>(make: (stage: number, dark: boolean) => Promise<T>) {
  const ready = new Map<string, Promise<T>>();
  return (stage: number, dark: boolean): Promise<T> => {
    const key = `${stage}-${dark}`;
    let made = ready.get(key);
    if (!made) {
      made = make(stage, dark);
      ready.set(key, made);
      // Não baixou? Na próxima vez, tenta de novo.
      made.catch(() => ready.delete(key));
    }
    return made;
  };
}

/** A vila numa etapa, parada. */
export const villageImage = once(async (stage, dark) => toReadyUrl((await art(stage)).drawStage(stage, dark)));

/** Um pedaço da vila em movimento. */
export type LifePart = Omit<Part, "svg"> & { url: string };
/** Quantos pedaços ficam prontos de cada vez: são dezenas, e todos juntos travariam a tela. */
const AT_ONCE = 6;
/** A vila numa etapa, em pedaços que se mexem. */
export const villageLife = once(async (stage, dark) => {
  const parts = (await art(stage)).drawLife(stage, dark);
  const ready: LifePart[] = [];
  while (ready.length < parts.length) {
    await idle(100);
    const some = parts.slice(ready.length, ready.length + AT_ONCE);
    ready.push(...(await Promise.all(some.map(async ({ svg, ...part }) => ({ ...part, url: await toReadyUrl(svg) })))));
  }
  return ready;
});

/** Uma folha da passagem entre duas etapas. */
export type Sheet = {
  /** As novidades, que crescem uma a uma. */
  html?: string;
  /** O que fica parado atrás e na frente delas. */
  url?: string;
  /** O quadro inteiro. `away`: a ilha aumentou, e a câmera se afasta. `slide`: é outro lugar, mais para a frente (1) ou para trás (-1). */
  whole?: { away?: { scale: number; origin: string }; slide?: 1 | -1 };
};

/** As folhas da passagem entre duas etapas, de trás para a frente. */
export async function villageChange(from: number, to: number, dark: boolean): Promise<Sheet[]> {
  const all = async (whole: Sheet["whole"]) => [{ url: await villageImage(to, dark), whole }];
  if (placeAt(from) !== placeAt(to)) return all({ slide: from < to ? 1 : -1 });
  const { drawChange, pullBack } = await art(to);
  const layers = drawChange(from, to, dark);
  if (!layers) return all({ away: pullBack(from, to) ?? undefined });
  return Promise.all(layers.map(async ({ grows, svg }): Promise<Sheet> => (grows ? { html: svg } : { url: await toReadyUrl(svg) })));
}
