import { useCallback, useEffect, useRef, useState } from "react";

/** Quanto a lista espera, depois do último toque, para se arrumar. */
export const SETTLE_MS = 700;

type Row = { id: string; completed: boolean };

const NONE = new Map<string, never>();
const NOBODY = new Set<string>();

/**
 * Concluir leva a atividade para o fim da lista. Se ela saísse na hora, a de
 * baixo subiria para debaixo do dedo e um segundo toque pegaria a errada. Por
 * isso a marca aparece na hora, mas a lista só se arruma quando a pessoa para.
 */
export function useSettle<T extends Row>() {
  const [state, setState] = useState<{ held: ReadonlyMap<string, T>; moved: ReadonlySet<string> }>({ held: NONE, moved: NOBODY });
  const { held, moved } = state;
  const timer = useRef<number>();

  const wait = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState((s) => ({ held: NONE, moved: new Set(s.held.keys()) })), SETTLE_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Chame antes de concluir ou reabrir: a atividade guarda o lugar que tinha. */
  const hold = useCallback(
    (row: T) => {
      setState((s) => (s.held.has(row.id) ? s : { ...s, held: new Map(s.held).set(row.id, row) }));
      wait();
    },
    [wait]
  );

  /** A pessoa voltou a tocar na lista: espera mais um pouco. */
  const touch = useCallback(() => {
    if (held.size > 0) wait();
  }, [held, wait]);

  /**
   * `place` filtra e ordena as atividades como estavam antes do toque; volta a
   * mesma lista com elas como estão agora. As que já saíram dos dados, porque a
   * tela só busca pendentes, continuam à vista até a lista se arrumar.
   */
  const arrange = useCallback(
    (rows: T[], place: (rows: T[]) => T[]): T[] => {
      if (held.size === 0) return place(rows);
      const now = new Map(rows.map((r) => [r.id, r]));
      const before = rows.map((r) => {
        const was = held.get(r.id);
        return was ? { ...r, completed: was.completed } : r;
      });
      for (const was of held.values()) {
        if (now.has(was.id)) continue;
        before.push(was);
        now.set(was.id, { ...was, completed: !was.completed });
      }
      return place(before).map((r) => now.get(r.id) ?? r);
    },
    [held]
  );

  return { hold, touch, arrange, moved };
}
