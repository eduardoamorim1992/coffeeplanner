import { useEffect, useRef, useState, type CSSProperties } from "react";
import { VillageLife } from "@/components/village/VillageLife";
import { useAwake } from "@/hooks/useAwake";
import { useInView } from "@/hooks/useInView";
import { useTheme } from "@/hooks/useTheme";
import { villageChange, villageImage, villageLife, type LifePart, type Sheet } from "@/lib/village/images";
import { placeAt, stageAt, stops } from "@/lib/village/steps";
import { markSeen, seenStage, wantsStill } from "@/lib/village/store";

/** O tempo de as novidades crescerem ou de a câmera ir a outro lugar (.village-*, no index.css). */
const GROW_MS = 1800;
/** Sem ninguém mexendo na página por esse tempo, a vila para e poupa bateria. */
const REST_MS = 3 * 60_000;

/** Onde fica anotada a última etapa que a pessoa viu. */
export type VillageMemory = { seen: () => number | null; mark: (stage: number) => void };
const ACCOUNT: VillageMemory = { seen: seenStage, mark: markSeen };

function describe(stage: number): string {
  if (stage === 0) return "Desenho da sua vila: a cafeteria e dois terrenos vazios.";
  const { theme, where, first, steps } = placeAt(stage);
  const open = stage - first;
  return `Desenho da sua vila${theme ? `, ${where}` : ""}, com ${open} de ${steps.length} novidades. A última: ${steps[open - 1].name}.`;
}

/** O que está na tela. `sheets`: as folhas da passagem para o próximo desenho; `done`: não há mais nada para crescer. */
type Show = { stage: number; dark: boolean; url: string; sheets: Sheet[]; done: boolean };

/** As folhas de uma passagem só servem uma vez; os quadros inteiros ficam guardados. */
const release = (sheets: Sheet[]) => sheets.forEach((s) => s.url && !s.whole && URL.revokeObjectURL(s.url));

/**
 * O desenho da vila, de dia no tema claro e de noite no escuro. O que abriu desde
 * a última visita cresce na frente da pessoa, quando ela está olhando; depois,
 * carros, gente e bichos andam por ela.
 */
export function VillageScene({
  points,
  visit,
  onGrow,
  night,
  memory = ACCOUNT,
  moving = true,
  className = "",
}: {
  points: number;
  /** Mostra esta etapa, de um lugar que já ficou completo, em vez de onde a vila está. */
  visit?: number;
  /** A vila começou a crescer na tela, a partir da etapa `from`. */
  onGrow?: (from: number) => void;
  /** De noite? Sem isso, segue o tema da pessoa. */
  night?: boolean;
  /** Fora da conta da pessoa (na página de vendas), a vila tem outra memória. */
  memory?: VillageMemory;
  /** Carros, gente e bichos andam? */
  moving?: boolean;
  className?: string;
}) {
  const stage = stageAt(points);
  const { theme } = useTheme();
  const dark = night ?? theme === "dark";
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { threshold: 0.25 });
  const awake = useAwake(REST_MS);
  const [show, setShow] = useState<Show>();
  const onScreen = useRef<number>();
  const growRef = useRef(onGrow);
  growRef.current = onGrow;

  useEffect(() => {
    let live = true;
    let change: Sheet[] = [];
    // Se a tela mudou enquanto se esperava, o resto fica para quem veio depois.
    const on = async <T,>(work: Promise<T>): Promise<T> => {
      const done = await work;
      if (!live) throw new Error("interrompida");
      return done;
    };
    const run = async () => {
      const still = wantsStill();
      const own = visit === undefined;
      const from = own ? Math.min(memory.seen() ?? stage, stage) : visit;
      // Veio de outro lugar? A câmera sai de lá.
      const far = !still && onScreen.current !== undefined && placeAt(onScreen.current) !== placeAt(from);
      let at = far ? onScreen.current : from;
      let url = await on(villageImage(at, dark));
      const put = (sheets: Sheet[] = [], done = false) => {
        onScreen.current = at;
        setShow({ stage: at, dark, url, sheets, done });
      };
      const go = async (next: number, begin = () => {}) => {
        if (!still) change = await on(villageChange(at, next, dark));
        begin();
        put(change);
        [url] = await on(Promise.all([villageImage(next, dark), new Promise((ok) => setTimeout(ok, still ? 0 : GROW_MS))]));
        at = next;
        put();
        release(change);
        change = [];
      };

      put();
      if (far) await go(from);
      if (own && from === stage) memory.mark(stage);
      if (own && from < stage && inView) {
        const begin = () => {
          memory.mark(stage);
          growRef.current?.(from);
        };
        const [first, ...rest] = still ? [stage] : stops(from, stage);
        await go(first, begin);
        for (const next of rest) await go(next);
      }
      put([], true);
    };
    // Sem conexão para baixar o desenho, fica o que já estava na tela ou só o céu.
    run().catch(() => {});
    // As folhas de um crescimento interrompido ficam na tela até o próximo desenho estar pronto.
    return () => {
      live = false;
      release(change);
    };
  }, [stage, visit, dark, inView, memory]);

  const [life, setLife] = useState<{ of: string; parts: LifePart[] }>();
  const { stage: at, dark: dim, done } = show ?? {};
  const key = `${at}-${dim}`;
  const alive = life?.of === key;
  const lively = moving && inView && awake && !wantsStill();
  useEffect(() => {
    if (!done || !lively || alive) return;
    let live = true;
    villageLife(at, dim).then(
      (parts) => live && setLife({ of: `${at}-${dim}`, parts }),
      () => {}
    );
    return () => {
      live = false;
    };
  }, [done, lively, alive, at, dim]);

  const sheets = show?.sheets ?? [];
  const { away, slide } = sheets[0]?.whole ?? {};
  const camera = away ? { "--away": away.scale, transformOrigin: away.origin } : slide ? { "--way": slide } : undefined;
  const style = camera as CSSProperties;
  const [leave, enter] = away ? ["village-away", "village-arrive"] : slide ? ["village-leave", "village-enter"] : ["", "village-back"];
  return (
    <div
      ref={box}
      role="img"
      aria-label={describe(visit ?? stage)}
      data-village-in-view={inView || undefined}
      className={`village-scene ${className}`}
    >
      {show ? <img src={show.url} alt="" className={leave} style={style} /> : null}
      {alive ? <VillageLife key={key} parts={life.parts} playing={lively} leaving={sheets.length > 0 && !leave} className={leave} style={style} /> : null}
      {sheets.map((s, i) =>
        s.url ? (
          <img key={i} src={s.url} alt="" className={i === 0 ? enter : ""} style={style} />
        ) : (
          <div key={i} dangerouslySetInnerHTML={{ __html: s.html }} />
        )
      )}
    </div>
  );
}
