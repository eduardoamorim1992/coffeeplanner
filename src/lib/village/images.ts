/**
 * Os desenhos da vila prontos para a tela. O código que desenha só é baixado
 * quando a vila aparece, e cada desenho é feito com o navegador à toa.
 */
const art = async () => {
  const module = await import("./art/scene");
  await new Promise<void>((go) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => go(), { timeout: 800 });
    else setTimeout(go, 50);
  });
  return module;
};

/** Endereço de um desenho que já está pronto para aparecer sem piscar. */
async function toUrl(svg: string): Promise<string> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => {});
  return url;
}

const ready = new Map<string, Promise<string>>();

/** A vila numa etapa. Fica guardada até a aba fechar: são poucas por visita. */
export function villageImage(stage: number, dark: boolean): Promise<string> {
  const key = `${stage}-${dark}`;
  let image = ready.get(key);
  if (!image) {
    image = art().then(({ drawStage }) => toUrl(drawStage(stage, dark)));
    ready.set(key, image);
    // Não baixou? Na próxima vez, tenta de novo.
    image.catch(() => ready.delete(key));
  }
  return image;
}

/**
 * `html`: as novidades, que crescem uma a uma; `url`: o que fica parado atrás e na frente delas.
 * `away`: a ilha aumentou, e a câmera se afasta.
 */
export type Sheet = { html: string; url?: undefined; away?: undefined } | { url: string; html?: undefined; away?: Away };
export type Away = { scale: number; origin: string };

/** As folhas da passagem entre duas etapas, de trás para a frente. */
export async function villageChange(from: number, to: number, dark: boolean): Promise<Sheet[]> {
  const { drawChange, drawStage, pullBack } = await art();
  const layers = drawChange(from, to, dark);
  if (!layers) return [{ url: await toUrl(drawStage(to, dark)), away: pullBack(from, to) ?? undefined }];
  return Promise.all(layers.map(async ({ grows, svg }): Promise<Sheet> => (grows ? { html: svg } : { url: await toUrl(svg) })));
}
