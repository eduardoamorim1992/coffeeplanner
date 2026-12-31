import { useLayoutEffect, useRef, type RefObject } from "react";

const MOVE_MS = 320;
/** Sem o movimento, a linha que mudou de lugar fica marcada por mais tempo. */
const STILL_MS = 1500;

const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * Quando a lista se arruma, cada linha desliza do lugar antigo para o novo, e as
 * que a pessoa tocou (`moved`) passam por cima das outras. Até tudo parar, a
 * lista não aceita toques: ninguém acerta sem querer a linha que está passando.
 *
 * `ids`: as linhas na ordem da tela, uma para cada filho do elemento.
 * `scene`: quando muda (outro filtro, outra página), é outra lista, e não há o que acompanhar.
 */
export function useListMotion<E extends HTMLElement>(ids: string[], moved: ReadonlySet<string>, scene = ""): RefObject<E> {
  const ref = useRef<E>(null);
  const last = useRef<{ scene: string; ids: string[]; tops: Map<string, number> } | null>(null);

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) {
      last.current = null;
      return;
    }
    const rows = ids.map((id, i) => [id, list.children[i] as HTMLElement | undefined] as const);
    const before = last.current;
    last.current = { scene, ids, tops: new Map(rows.map(([id, el]) => [id, el?.offsetTop ?? 0])) };
    if (!before || before.scene !== scene || sameOrder(before.ids, ids)) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const [id, el] of rows) {
      const from = before.tops.get(id);
      if (!el || from === undefined || from === el.offsetTop) continue;
      if (!still) {
        el.animate?.([{ transform: `translateY(${from - el.offsetTop}px)` }, { transform: "none" }], {
          duration: MOVE_MS,
          easing: "cubic-bezier(0.2, 0, 0, 1)",
        });
      }
      if (moved.has(id)) {
        el.dataset.moved = "";
        window.setTimeout(() => delete el.dataset.moved, still ? STILL_MS : MOVE_MS);
      }
    }
    list.dataset.settling = "";
    window.setTimeout(() => delete list.dataset.settling, MOVE_MS);
  });

  return ref;
}
