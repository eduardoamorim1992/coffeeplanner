import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { LifePart } from "@/lib/village/images";

type Move = LifePart["move"];
const percent = (v: number) => `${v}%`;

/** Onde a volta está agora. Os ponteiros do relógio marcam a hora de verdade. */
function startOf({ ms, from, clock }: Move): number {
  if (!clock) return from * ms;
  const now = new Date();
  return (((now.getHours() * 60 + now.getMinutes()) * 60 + now.getSeconds()) * 1000) % ms;
}

/** O movimento próprio de quem anda, com passinhos, e o da hélice: o último quadro e a duração. */
const BEATS: Record<Move["beat"], [string, number]> = { hop: ["translateY(-6%)", 240], whirl: ["scaleX(-1)", 130] };

/**
 * Põe uma peça para andar. Tudo por aqui, e não por animação de CSS: a cada volta de
 * uma dessas, o React é avisado, e dezenas de pessoas a pé ocupariam o processador.
 */
function start(el: HTMLElement, move: Move): { run: Animation; clock?: Move }[] {
  const { frames, ms, swing, soft, clock, beat } = move;
  const run = el.animate(frames, { duration: ms, iterations: Infinity, direction: swing ? "alternate" : "normal", easing: soft ? "ease-in-out" : "linear" });
  run.currentTime = startOf(move);
  if (!beat) return [{ run, clock: clock ? move : undefined }];
  const [to, duration] = BEATS[beat];
  return [{ run }, { run: el.firstElementChild.animate([{ transform: "none" }, { transform: to }], { duration, iterations: Infinity, direction: "alternate", easing: "ease-out" }) }];
}

/**
 * A vila em movimento, por cima do desenho parado: cada coisa sai do lugar em que
 * está nele. Todas andam e param juntas, porque os carros têm hora combinada para
 * passar no cruzamento.
 */
export function VillageLife({
  parts,
  playing,
  leaving,
  className = "",
  style,
}: {
  parts: LifePart[];
  playing: boolean;
  /** Algo novo vai crescer: ela sai de cena. */
  leaving: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const runs = useRef<ReturnType<typeof start>>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([...box.current.querySelectorAll("img")].map((img) => img.decode?.())).then(
      () => live && setReady(true),
      () => {}
    );
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || !playing) return;
    if (runs.current.length === 0) {
      const els = [...box.current.children] as HTMLElement[];
      runs.current = parts.flatMap(({ move }, i) => (move && els[i].animate ? start(els[i], move) : []));
    } else {
      runs.current.forEach(({ run, clock }) => {
        if (clock) run.currentTime = startOf(clock);
        run.play();
      });
    }
    return () => runs.current.forEach(({ run }) => run.pause());
  }, [ready, playing, parts]);

  return (
    <div ref={box} className={`village-life ${className}`} style={style} data-on={(ready && !leaving) || undefined}>
      {parts.map(({ box: at, move, url }, i) => (
        <div
          key={i}
          style={{ left: percent(at.left), top: percent(at.top), width: percent(at.width), height: percent(at.height), transformOrigin: move?.origin }}
        >
          <img src={url} alt="" />
        </div>
      ))}
    </div>
  );
}
