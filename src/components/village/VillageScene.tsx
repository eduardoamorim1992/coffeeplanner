import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useInView } from "@/hooks/useInView";
import { useTheme } from "@/hooks/useTheme";
import { villageChange, villageImage, type Sheet } from "@/lib/village/images";
import { stageAt, VILLAGE_STEPS } from "@/lib/village/steps";
import { markSeen, seenStage } from "@/lib/village/store";

/** O tempo de as novidades crescerem (.village-pop, no index.css). */
const GROW_MS = 1800;

/** Onde fica anotada a última etapa que a pessoa viu. */
export type VillageMemory = { seen: () => number | null; mark: (stage: number) => void };
const ACCOUNT: VillageMemory = { seen: seenStage, mark: markSeen };

function describe(stage: number): string {
  if (stage === 0) return "Desenho da sua vila: a cafeteria e dois terrenos vazios.";
  return `Desenho da sua vila, com ${stage} de ${VILLAGE_STEPS.length} novidades. A última: ${VILLAGE_STEPS[stage - 1].name}.`;
}

/**
 * O desenho da vila, de dia no tema claro e de noite no escuro. O que abriu desde
 * a última visita cresce na frente da pessoa, quando ela está olhando.
 */
export function VillageScene({
  points,
  onGrow,
  night,
  memory = ACCOUNT,
  className = "",
}: {
  points: number;
  /** A vila começou a crescer na tela, a partir da etapa `from`. */
  onGrow?: (from: number) => void;
  /** De noite? Sem isso, segue o tema da pessoa. */
  night?: boolean;
  /** Fora da conta da pessoa (na página de vendas), a vila tem outra memória. */
  memory?: VillageMemory;
  className?: string;
}) {
  const stage = stageAt(points);
  const { theme } = useTheme();
  const dark = night ?? theme === "dark";
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { threshold: 0.25 });
  const [picture, setPicture] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const growRef = useRef(onGrow);
  growRef.current = onGrow;

  useEffect(() => {
    let live = true;
    let change: Sheet[] = [];
    const run = async () => {
      const from = Math.min(memory.seen() ?? stage, stage);
      const before = await villageImage(from, dark);
      if (!live) return;
      setPicture(before);
      setSheets([]);
      if (from === stage) memory.mark(stage);
      if (from === stage || !inView) return;

      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!still) change = await villageChange(from, stage, dark);
      if (!live) return;
      memory.mark(stage);
      growRef.current?.(from);
      setSheets(change);
      const [after] = await Promise.all([villageImage(stage, dark), new Promise((go) => setTimeout(go, still ? 0 : GROW_MS))]);
      if (!live) return;
      setPicture(after);
      setSheets([]);
    };
    // Sem conexão para baixar o desenho, fica só o céu.
    run().catch(() => {});
    // As folhas de um crescimento interrompido ficam na tela até o próximo desenho estar pronto.
    return () => {
      live = false;
      change.forEach((s) => s.url && URL.revokeObjectURL(s.url));
    };
  }, [stage, dark, inView, memory]);

  const away = sheets[0]?.away;
  const camera = away ? ({ "--away": away.scale, transformOrigin: away.origin } as CSSProperties) : undefined;
  return (
    <div
      ref={box}
      role="img"
      aria-label={describe(stage)}
      data-village-in-view={inView || undefined}
      className={`village-scene ${className}`}
    >
      {picture ? <img src={picture} alt="" className={away ? "village-away" : ""} style={camera} /> : null}
      {sheets.map((s, i) =>
        s.url ? (
          <img key={i} src={s.url} alt="" className={away ? "village-arrive" : i === 0 ? "village-back" : ""} style={camera} />
        ) : (
          <div key={i} dangerouslySetInnerHTML={{ __html: s.html }} />
        )
      )}
    </div>
  );
}
