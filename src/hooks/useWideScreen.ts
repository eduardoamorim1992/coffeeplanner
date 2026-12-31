import { useSyncExternalStore } from "react";

/** A largura em que as telas ganham a coluna da direita (lg, no Tailwind). */
const WIDE = "(min-width: 1024px)";

export function useWideScreen(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", cb);
      return () => query.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => false
  );
}
