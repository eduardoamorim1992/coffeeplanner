/** A vila em cada etapa: junta o céu, a ilha e as peças no desenho pronto para a tela, parado ou em movimento. */
import { placeAt, type ThemeId } from "../steps";
import { CITY } from "./city";
import { type Box, type Piece, P, circle, ellipse, f, isNight, line, paint, rng, rr, setNight, shadow } from "./engine";
import type { Area, Land } from "./land";
import { glimmer, loop, reach, toKeyframes, type Leg, type Move } from "./life";
import { inSky } from "./pieces";

export const SKY = { day: "#d7e9f2", night: "#121a2c" };

/* ------------------------------------------------------------------ */
/* A ilha de cada etapa                                                */
/* ------------------------------------------------------------------ */

/** O desenho de cada tipo de bairro só é baixado quando a vila da pessoa chega a ele. */
const PLACES: Record<ThemeId, () => Promise<{ land: Land }>> = {
  praia: () => import("./beach"),
  parque: () => import("./fair"),
  serra: () => import("./farm"),
  avenida: () => import("./avenue"),
};
const ready = new Map<ThemeId, Land>();
/** Baixa o que falta para desenhar uma etapa. */
export async function prepare(stage: number): Promise<void> {
  const { theme } = placeAt(stage);
  if (theme && !ready.has(theme)) ready.set(theme, (await PLACES[theme]()).land);
}

function landAt(stage: number): Land {
  const { theme } = placeAt(stage);
  return theme ? ready.get(theme) : [...CITY].reverse().find((land) => land.from <= stage);
}

/** Uma peça e a etapa em que ela apareceu. */
type Item = Piece & { at: number };

function compose(stage: number, life = false) {
  const place = placeAt(stage);
  const land = landAt(stage);
  const born = "from" in land ? (land.from as number) : place.first + 1;
  const stageOf = (id: string) => place.first + 1 + place.steps.findIndex((s) => s.id === id);
  const items: Item[] = [];
  const put = (list: Piece[], at: number) => {
    for (const p of list) if (p.only !== (life ? "still" : "life")) items.push({ ...p, at });
  };
  put(sky(land), 0);
  land.fill((from, make, until) => {
    const at = from ? stageOf(from) : born;
    if (stage >= at && !(until && stage >= stageOf(until))) put([make()].flat(2), at);
  }, place.round);
  return { land, items, order: paint(items.filter((q) => q.s)) };
}

/* ------------------------------------------------------------------ */
/* Céu e chão                                                          */
/* ------------------------------------------------------------------ */

/** Nuvem chapada: bolas sobre uma base reta. */
const cloud = (x: number, y: number, k: number) => {
  const puff = (r: number, dx: number, dy: number) => `a${f(r * k)} ${f(r * k)} 0 0 1 ${f(dx * k)} ${f(dy * k)}`;
  return `<path d="M${f(x - 30 * k)} ${f(y)}${puff(9, 4, -17)}${puff(14, 25, -7)}${puff(11, 19, 9)}${puff(8, 8, 15)}Z" fill="#ffffff" opacity=".75"/>`;
};
/** As estrelas: [x, y, raio, brilho]. */
function stars([x, y, w, h]: Land["view"]): number[][] {
  const g = rng(21);
  return Array.from({ length: 60 }, () => [x + g() * w, y + g() * h * 0.5, (0.5 + g() * 0.7) * (w / 840), 0.3 + g() * 0.55]);
}
/** O que há no céu: nuvens de dia e, com a vila em movimento, pássaros; de noite, estrelas que piscam e uma cadente. */
function sky({ area: [x0, y0], view, clouds }: Land): Piece[] {
  const [x, y, w, h] = view;
  const u = w / 840;
  if (!isNight()) {
    return [
      ...clouds.map(([a, b, k], i): Piece => {
        const [cx, cy] = [x + w * a, y + h * b];
        const far = (i % 2 ? -1 : 1) * (22 + i * 7) * u;
        return {
          b: inSky(cx, cy), s: cloud(cx, cy, k), view: [cx - 32 * k, cy - 26 * k, cx + 28 * k, cy + 2 * k],
          move: loop(70000 + i * 16000, (t) => ({ x: far * Math.sin(2 * Math.PI * t) }), { n: 32 }),
        };
      }),
      flock(view),
    ];
  }
  // Só piscam as que estão fora da ilha: as outras ficam atrás dela.
  const open = ([sx, sy]: number[]) => sy / 12 + sx / 24 < 2 * x0 - 0.6 || sy / 12 - sx / 24 < 2 * y0 - 0.6;
  const twinkles = stars(view).filter((q) => q[2] > 1.02 * u && open(q)).slice(0, 9).map(([sx, sy, r], i): Piece => {
    const k = r * 3.4;
    return {
      b: inSky(sx, sy), only: "life", view: [sx - k, sy - k, sx + k, sy + k],
      s: `<path d="M${f(sx)} ${f(sy - k)}Q${f(sx)} ${f(sy)} ${f(sx + k)} ${f(sy)}Q${f(sx)} ${f(sy)} ${f(sx)} ${f(sy + k)}Q${f(sx)} ${f(sy)} ${f(sx - k)} ${f(sy)}Q${f(sx)} ${f(sy)} ${f(sx)} ${f(sy - k)}Z" fill="#eaf0ff"/>`,
      move: glimmer(1700 + i * 370, 0.9, 0),
    };
  });
  const [mx, my] = [x + w * 0.3, y + h * 0.05];
  const len = 46 * u;
  return [...twinkles, {
    b: inSky(mx, my), only: "life", view: [mx - 2, my - 2, mx + len + 2, my + len * 0.42 + 2],
    s: line([[mx, my], [mx + len * 0.6, my + len * 0.25]], "#8fa4d8", 0.8 * u) + line([[mx + len * 0.55, my + len * 0.23], [mx + len, my + len * 0.42]], "#ffffff", 1.5 * u),
    move: { ms: 19000, from: 0.3, frames: [{ at: 0, o: 0 }, { at: 0.5, x: -20 * u, y: -8 * u, o: 0 }, { at: 0.512, x: 20 * u, y: 8 * u, o: 1 }, { at: 0.53, x: 110 * u, y: 46 * u, o: 0 }, { at: 1, o: 0 }] },
  }];
}
/** Um bando de pássaros atravessando o céu. */
function flock([x, y, w, h]: Land["view"]): Piece {
  const u = w / 840;
  const [bx, by] = [x + w * 0.05, y + h * 0.07];
  const birds = [[0, 0, 1], [13, 7, 0.85], [-4, 13, 0.8], [25, 15, 0.7]].map(([dx, dy, k]) => {
    const q = k * u;
    return `<path d="M${f(bx + dx * u - 6 * q)} ${f(by + dy * u - 1.5 * q)}q${f(3.4 * q)} ${f(-3.4 * q)} ${f(6 * q)} ${f(1.5 * q)}q${f(2.6 * q)} ${f(-4.9 * q)} ${f(6 * q)} ${f(-1.5 * q)}" fill="none" stroke="#50627f" stroke-width="${f(1.5 * u)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  });
  return {
    b: inSky(bx, by), only: "life", s: birds.join(""), view: [bx - 12 * u, by - 7 * u, bx + 34 * u, by + 18 * u],
    move: {
      ms: 46000, from: 0,
      frames: [{ at: 0, o: 0 }, { at: 0.04, x: w * 0.06, y: -4 * u, o: 0.85 }, { at: 0.3, x: w * 0.42, y: 12 * u, o: 0.85 }, { at: 0.56, x: w * 0.8, y: -6 * u, o: 0.85 }, { at: 0.6, x: w * 0.86, y: -8 * u, o: 0 }, { at: 1, x: w * 0.86, o: 0 }],
    },
  };
}
/** O fundo: a cor do céu e, de noite, as estrelas e a lua. */
function backdrop(view: Land["view"]): string {
  const [x, y, w, h] = view;
  const back = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${isNight() ? SKY.night : SKY.day}"/>`;
  if (!isNight()) return back;
  const [mx, my, k] = [x + w * 0.87, y + h * 0.15, w / 840];
  return (
    back + stars(view).map(([sx, sy, r, o]) => circle(sx, sy, r, "#dfe7ff", ` opacity="${o.toFixed(2)}"`)).join("") +
    circle(mx, my, 18 * k, "#fff1c9") + circle(mx - 8 * k, my - 4.5 * k, 16 * k, SKY.night)
  );
}

const GLOWS =
  '<defs><radialGradient id="poca"><stop offset="0" stop-color="#ffd98a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>' +
  '<radialGradient id="halo"><stop offset="0" stop-color="#ffe3a0" stop-opacity=".6"/><stop offset="1" stop-color="#ffe3a0" stop-opacity="0"/></radialGradient></defs>';
const halo = (q: Piece) => (isNight() && q.glow ? circle(...q.glow, "url(#halo)") : "");
const shade = (list: string) => (list ? `<g opacity="${isNight() ? 0.32 : 0.2}">${list}</g>` : "");

/** Céu, ilha, chão e sombras: tudo o que fica embaixo das peças. */
function floor(land: Land, items: Piece[]): string {
  const dark = isNight();
  const [x0, y0, x1, y1] = land.area;
  // A sombra da ilha acompanha o tamanho dela, para caber no quadro.
  const k = Math.min(1, (x1 - x0) / 21);
  const cast = shadow(rr(x0, y0, x1, y1, 0.6, 5), 1.7 * k, -1.25 - 0.55 * k, dark ? "#05070d" : undefined);
  let s = backdrop(land.view) + `<g opacity="${dark ? 0.34 : 0.13}">${cast}</g>` + land.ground(land.area);
  s += items.map((q) => q.g ?? "").join("") + shade(items.map((q) => q.sh ?? "").join(""));
  if (dark) s += items.map((q) => (q.pool ? ellipse(...q.pool, "url(#poca)") : "")).join("");
  return s;
}

const svg = ([x, y, w, h]: number[], body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}">${body.includes("url(#") ? GLOWS : ""}${body}</svg>`;

/* ------------------------------------------------------------------ */
/* Parada                                                              */
/* ------------------------------------------------------------------ */

/** A vila pronta numa etapa. */
export function drawStage(stage: number, dark: boolean): string {
  setNight(dark);
  const { land, items, order } = compose(stage);
  return svg(land.view, floor(land, items) + order.map((q) => q.s).join("") + order.map(halo).join(""));
}

/* ------------------------------------------------------------------ */
/* Crescendo                                                           */
/* ------------------------------------------------------------------ */

/**
 * Quando a ilha aumenta, a câmera se afasta: o tamanho do quadro antigo dentro do
 * novo e o ponto que não sai do lugar. null: a ilha é a mesma.
 */
export function pullBack(from: number, to: number): { scale: number; origin: string } | null {
  const [a, b] = [landAt(from).view, landAt(to).view];
  if (a[2] === b[2]) return null;
  const fixed = (i: 0 | 1) => `${f(((b[i] - a[i]) / (a[i + 2] - b[i + 2])) * 100)}%`;
  return { scale: a[2] / b[2], origin: `${fixed(0)} ${fixed(1)}` };
}

/** Onde a peça aparece na tela: [x0, y0, x1, y1], com folga para o que passa da caixa. */
function onScreen({ b: [x0, y0, z0, x1, y1, z1], view }: Piece): Area {
  return view ?? [P(x0, y1)[0] - 4, P(x0, y0, z1)[1] - 4, P(x1, y0)[0] + 4, P(x1, y1, z0)[1] + 4];
}
const touch = (a: number[], b: number[]) => b[0] < a[2] && a[0] < b[2] && b[1] < a[3] && a[1] < b[3];

/**
 * Separa as peças em folhas empilhadas, com o menor número possível delas: as
 * paradas nas folhas pares e as que se mexem nas ímpares, cada uma na frente e
 * atrás do que deve. `order` vem de trás para a frente.
 */
function stack<Q>(order: Q[], moving: (q: Q) => boolean, area: (q: Q) => number[]): number[] {
  const areas = order.map(area);
  const level: number[] = [];
  order.forEach((q, i) => {
    level[i] = moving(q) ? 1 : 0;
    for (let j = 0; j < i; j++) {
      if (touch(areas[i], areas[j])) level[i] = Math.max(level[i], level[j] + (moving(order[j]) === moving(q) ? 0 : 1));
    }
  });
  return level;
}

/** Uma folha da passagem entre etapas. `grows`: as peças dela crescem uma a uma. */
export type Layer = { grows: boolean; svg: string };

/**
 * A passagem da etapa `from` para a `to`, em folhas empilhadas: as pares ficam
 * paradas e nas ímpares estão as novidades. null quando o quadro inteiro deve
 * mudar: a ilha é outra, ou são novidades demais de uma vez e tantas folhas
 * pesariam no celular.
 */
export function drawChange(from: number, to: number, dark: boolean): Layer[] | null {
  setNight(dark);
  const { land, items, order } = compose(to);
  if (landAt(from) !== land || placeAt(from) !== placeAt(to)) return null;
  const isNew = (q: Item) => q.at > from;
  const level = stack(order, isNew, onScreen);
  const last = Math.max(...level);
  if (last > 8) return null;
  const fresh = items.filter((q) => q.s && isNew(q));
  const wait = Math.min(90, 900 / fresh.length);
  return Array.from({ length: last + 1 }, (_, n) => {
    const pieces = order.filter((_, i) => level[i] === n);
    const grows = n % 2 === 1;
    const body = grows
      ? pieces.map((q) => `<g class="village-pop" style="animation-delay:${Math.round(250 + fresh.indexOf(q) * wait)}ms">${q.s}${halo(q)}</g>`)
      : pieces.map((q) => q.s).concat(pieces.map(halo));
    return { grows, svg: svg(land.view, (n === 0 ? floor(land, items) : "") + body.join("")) };
  });
}

/* ------------------------------------------------------------------ */
/* Em movimento                                                        */
/* ------------------------------------------------------------------ */

/** Um pedaço do quadro. `box`: lugar e tamanho, em partes de 100 do quadro. */
export type Part = {
  svg: string;
  box: { left: number; top: number; width: number; height: number };
  /** Como ele se mexe; sem isso, fica parado. */
  move?: { frames: Keyframe[]; ms: number; from: number; swing: boolean; soft: boolean; origin: string; clock: boolean; beat: Move["beat"] };
};

/**
 * A mesma vila em pedaços, de trás para a frente: folhas paradas e, entre elas,
 * o que se mexe. Cada coisa sai do lugar em que está no desenho parado.
 */
export function drawLife(stage: number, dark: boolean): Part[] {
  setNight(dark);
  const { land, items } = compose(stage, true);
  // Quem dá a volta passa por trás de umas peças e na frente de outras: cada trecho conta como uma peça.
  type Bit = Piece & { of: Item; window: [number, number] };
  const bits = items.filter((q) => q.s).flatMap((of): Bit[] => {
    const path: Leg[] = of.move?.path ?? [{ until: 1, b: of.b }];
    return path.map(({ until, b }, i) => ({ ...of, b, of, window: [i ? path[i - 1].until : 0, until] }));
  });
  const order = paint(bits);
  const area = (q: Bit) => (q.move ? reach(q.move, onScreen(q), [q.window]) : onScreen(q));
  const level = stack(order, (q) => Boolean(q.move), area);
  const [vx, vy, vw, vh] = land.view;
  const part = (a: number[], body: string): { box: Part["box"]; svg: string; size: [number, number]; at: [number, number] } => {
    const [x, y] = [Math.floor(a[0]), Math.floor(a[1])];
    const [w, h] = [Math.ceil(a[2]) - x, Math.ceil(a[3]) - y];
    const pc = (v: number) => +(v * 100).toFixed(4);
    return { svg: svg([x, y, w, h], body), box: { left: pc((x - vx) / vw), top: pc((y - vy) / vh), width: pc(w / vw), height: pc(h / vh) }, size: [w, h], at: [x, y] };
  };
  const out: Part[] = [];
  for (let n = 0; n <= Math.max(...level, 0); n++) {
    const here = order.filter((_, i) => level[i] === n);
    if (n % 2 === 0) {
      const all = here.flatMap((q) => [onScreen(q), ...(dark && q.glow ? [[q.glow[0] - q.glow[2], q.glow[1] - q.glow[2], q.glow[0] + q.glow[2], q.glow[1] + q.glow[2]]] : [])]);
      const edge = (i: number, pick: (...v: number[]) => number, frame: number) => (n ? pick(...all.map((a) => a[i])) : frame);
      const whole = [edge(0, Math.min, vx), edge(1, Math.min, vy), edge(2, Math.max, vx + vw), edge(3, Math.max, vy + vh)];
      const { svg, box } = part(whole, (n ? "" : floor(land, items.filter((q) => !q.move))) + here.map((q) => q.s).join("") + here.map(halo).join(""));
      out.push({ svg, box });
      continue;
    }
    for (const of of new Set(here.map((q) => q.of))) {
      const { move } = of;
      const windows = here.filter((q) => q.of === of).map((q) => q.window);
      const { svg, box, size, at } = part(onScreen(of), shade(of.sh ?? "") + of.s + halo(of));
      const pc = (i: 0 | 1) => `${f(((move.pivot?.[i] ?? at[i]) - at[i]) / size[i] * 100)}%`;
      out.push({
        svg, box,
        move: {
          frames: toKeyframes(move, size, windows), ms: move.ms, from: move.from ?? 0, origin: `${pc(0)} ${pc(1)}`,
          swing: Boolean(move.swing), soft: Boolean(move.soft), clock: Boolean(move.clock), beat: move.beat,
        },
      });
    }
  }
  return out;
}

/** O caminho de cada carro: serve para conferir que ninguém bate. */
export function traffic(stage: number): { ms: number; from: number; frames: { at: number; x?: number; y?: number; o?: number }[]; b: Box }[] {
  return compose(stage, true).items.filter((q) => q.move?.lane).map(({ move, b }) => ({ ms: move.ms, from: move.from ?? 0, frames: move.frames, b }));
}
