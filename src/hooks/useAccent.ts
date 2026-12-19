import { useSyncExternalStore } from "react";

export type AccentId =
  | "crimson"
  | "ocean"
  | "emerald"
  | "violet"
  | "amber"
  | "graphite"
  | "pink";

/** Temas de cor disponíveis (o swatch é só a bolinha de prévia no seletor). */
export const ACCENTS: { id: AccentId; label: string; swatch: string }[] = [
  { id: "crimson", label: "Vermelho", swatch: "hsl(0 78% 55%)" },
  { id: "ocean", label: "Azul", swatch: "hsl(213 90% 56%)" },
  { id: "emerald", label: "Verde", swatch: "hsl(155 72% 43%)" },
  { id: "violet", label: "Roxo", swatch: "hsl(260 82% 64%)" },
  { id: "amber", label: "Âmbar", swatch: "hsl(33 92% 52%)" },
  { id: "graphite", label: "Grafite", swatch: "hsl(220 12% 58%)" },
  { id: "pink", label: "Rosa", swatch: "hsl(330 82% 64%)" },
];

const STORAGE_KEY = "accent";
const DEFAULT: AccentId = "crimson";
const listeners = new Set<() => void>();

export function readStoredAccent(): AccentId {
  try {
    const v = localStorage.getItem(STORAGE_KEY) as AccentId | null;
    return v && ACCENTS.some((a) => a.id === v) ? v : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

let current: AccentId = readStoredAccent();

/** Aplica o tema de cor via `data-accent` no <html>, salva e avisa todas as telas. */
export function setAccent(next: AccentId): void {
  current = next;
  document.documentElement.dataset.accent = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* modo privado sem storage */
  }
  listeners.forEach((l) => l());
}

export function useAccent() {
  const accent = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current
  );
  return { accent, setAccent, accents: ACCENTS };
}
