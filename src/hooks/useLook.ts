import { useSyncExternalStore } from "react";

export type LookId = "classic" | "minimal" | "cyberpunk" | "cafe" | "comic" | "notebook";

/** Temas do sistema. As cores e formas de cada um estão em src/looks.css. */
export const LOOKS: {
  id: LookId;
  label: string;
  description: string;
  /** Letras do Google Fonts que só este tema usa: baixam quando ele aparece. */
  fonts?: string;
  /** Letra desenhada dos títulos. Nela o 7 parece 1, então os números ficam com a letra do texto. */
  titleFont?: string;
}[] = [
  { id: "classic", label: "Clássico", description: "O visual de sempre, com a cor de destaque que você escolher." },
  {
    id: "minimal",
    label: "Minimalista",
    description: "Preto e branco. Cor só no que pede atenção.",
    fonts: "family=Instrument+Sans:wght@400..700",
  },
  {
    id: "cyberpunk",
    label: "Ciberpunk",
    description: "Neon, brilho e cantos cortados.",
    fonts: "family=Chakra+Petch:wght@400;500;600;700",
  },
  {
    id: "cafe",
    label: "Café",
    description: "Latte, espuma e espresso, com cantos macios.",
    fonts: "family=Figtree:wght@400..700&family=Aleo:wght@400..700",
  },
  {
    id: "comic",
    label: "Quadrinhos",
    description: "Contorno grosso, sombra dura e cores de gibi.",
    fonts: "family=Shantell+Sans:wght@400..700",
    titleFont: "family=Bangers",
  },
  {
    id: "notebook",
    label: "Caderno",
    description: "Papel quadriculado e letra à mão. No escuro, vira lousa.",
    fonts: "family=Playpen+Sans:wght@400..700",
    titleFont: "family=Kalam:wght@400;700",
  },
];

export type AccentId = "crimson" | "ocean" | "emerald" | "violet" | "amber" | "graphite" | "pink";

/** Cores de destaque do Clássico (o swatch é só a bolinha de prévia no seletor). */
export const ACCENTS: { id: AccentId; label: string; swatch: string }[] = [
  { id: "crimson", label: "Vermelho", swatch: "hsl(0 78% 55%)" },
  { id: "ocean", label: "Azul", swatch: "hsl(213 90% 56%)" },
  { id: "emerald", label: "Verde", swatch: "hsl(155 72% 43%)" },
  { id: "violet", label: "Roxo", swatch: "hsl(260 82% 64%)" },
  { id: "amber", label: "Âmbar", swatch: "hsl(33 92% 52%)" },
  { id: "graphite", label: "Grafite", swatch: "hsl(220 12% 58%)" },
  { id: "pink", label: "Rosa", swatch: "hsl(330 82% 64%)" },
];

type Choice = { look: LookId; accent: AccentId };

const listeners = new Set<() => void>();

function readStored<T extends string>(key: keyof Choice, options: { id: T }[]): T {
  try {
    const saved = localStorage.getItem(key);
    return options.find((o) => o.id === saved)?.id ?? options[0].id;
  } catch {
    return options[0].id;
  }
}

let current: Choice = { look: readStored("look", LOOKS), accent: readStored("accent", ACCENTS) };

/** O que se pede da letra dos títulos. O que falta aqui (números, pontuação) sai na letra do texto. */
const TITLE_LETTERS =
  " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÀÁÂÃÄÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜàáâãäçèéêëìíîïñòóôõöùúûü";

/** Baixa as letras de um tema, uma vez só. */
export function loadLookFonts(id: LookId): void {
  if (document.head.querySelector(`link[data-look-fonts="${id}"]`)) return;
  const look = LOOKS.find((l) => l.id === id);
  const requests = [look?.fonts, look?.titleFont && `${look.titleFont}&text=${encodeURIComponent(TITLE_LETTERS)}`];
  for (const request of requests) {
    if (!request) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?${request}&display=swap`;
    link.dataset.lookFonts = id;
    document.head.append(link);
  }
}

/** Põe a escolha no <html>. A cor de destaque é só do Clássico: os outros temas têm as próprias cores. */
export function applyLook(): void {
  const root = document.documentElement;
  root.dataset.look = current.look;
  if (current.look === "classic") root.dataset.accent = current.accent;
  else delete root.dataset.accent;
  loadLookFonts(current.look);
}

function choose(patch: Partial<Choice>): void {
  current = { ...current, ...patch };
  applyLook();
  try {
    Object.entries(patch).forEach(([key, value]) => localStorage.setItem(key, value));
  } catch {
    /* modo privado sem storage */
  }
  listeners.forEach((l) => l());
}

export const setLook = (look: LookId) => choose({ look });
export const setAccent = (accent: AccentId) => choose({ accent });

export function useLook() {
  const choice = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current
  );
  return { ...choice, setLook, setAccent };
}
