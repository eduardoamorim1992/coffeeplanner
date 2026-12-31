import { useEffect, useRef, useState, type RefObject } from "react";
import { useTheme } from "@/hooks/useTheme";
import { villageChange, villageImage, type Sheet } from "@/lib/village/images";
import { stageAt, VILLAGE_STEPS } from "@/lib/village/steps";
import { markSeen, seenStage } from "@/lib/village/store";

/** O tempo de as novidades crescerem (.village-pop, no index.css). */
const GROW_MS = 1800;

/** A vila está à vista? Num navegador sem esse recurso, conta como sim. */
function useInView(ref: RefObject<Element>): boolean {
  const [inView, setInView] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined" || !ref.current) return;
    const io = new IntersectionObserver((list) => setInView(list[list.length - 1].isIntersecting), { threshold: 0.25 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}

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
  className = "",
}: {
  points: number;
  /** A vila começou a crescer na tela, a partir da etapa `from`. */
  onGrow?: (from: number) => void;
  className?: string;
}) {
  const stage = stageAt(points);
  const dark = useTheme().theme === "dark";
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box);
  const [picture, setPicture] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const growRef = useRef(onGrow);
  growRef.current = onGrow;

  useEffect(() => {
    let live = true;
    let change: Sheet[] = [];
    const run = async () => {
      const from = Math.min(seenStage() ?? stage, stage);
      const before = await villageImage(from, dark);
      if (!live) return;
      setPicture(before);
      if (from === stage) markSeen(stage);
      if (from === stage || !inView) return;

      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!still) change = await villageChange(from, stage, dark);
      if (!live) return;
      markSeen(stage);
      growRef.current?.(from);
      setSheets(change);
      const [after] = await Promise.all([villageImage(stage, dark), new Promise((go) => setTimeout(go, still ? 0 : GROW_MS))]);
      if (!live) return;
      setPicture(after);
      setSheets([]);
    };
    // Sem conexão para baixar o desenho, fica só o céu.
    run().catch(() => {});
    return () => {
      live = false;
      setSheets([]);
      change.forEach((s) => s.url && URL.revokeObjectURL(s.url));
    };
  }, [stage, dark, inView]);

  return (
    <div
      ref={box}
      role="img"
      aria-label={describe(stage)}
      data-village-in-view={inView || undefined}
      className={`village-scene ${className}`}
    >
      {picture ? <img src={picture} alt="" /> : null}
      {sheets.map((s, i) =>
        s.url ? (
          <img key={i} src={s.url} alt="" className={i === 0 ? "village-back" : ""} />
        ) : (
          <div key={i} dangerouslySetInnerHTML={{ __html: s.html }} />
        )
      )}
    </div>
  );
}
