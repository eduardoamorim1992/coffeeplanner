import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Lock } from "lucide-react";
import { useInView } from "@/hooks/useInView";
import { useTheme } from "@/hooks/useTheme";
import { villageImage } from "@/lib/village/images";
import { lastStage, placeAt, placeNumber } from "@/lib/village/steps";
import { wantsStill } from "@/lib/village/store";

/** O desenho pequeno de um lugar. Só é feito quando aparece na fila. */
function Thumb({ stage, chosen }: { stage: number; chosen: boolean }) {
  const dark = useTheme().theme === "dark";
  const box = useRef<HTMLSpanElement>(null);
  const inView = useInView(box);
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!inView) return;
    let live = true;
    villageImage(stage, dark).then((u) => live && setUrl(u), () => {});
    return () => {
      live = false;
    };
  }, [stage, dark, inView]);
  return (
    <span ref={box} className={`village-scene block rounded-md ${chosen ? "ring-2 ring-primary" : "ring-1 ring-border"}`}>
      {url ? <img src={url} alt="" /> : null}
    </span>
  );
}

/** Os lugares da vila em fila: os que a pessoa já tem e o próximo, ainda fechado. */
export function VillagePlaces({ stage, chosen, onChoose }: { stage: number; chosen: number; onChoose: (index: number) => void }) {
  const last = placeAt(stage).index;
  const next = placeNumber(last + 1);
  const row = useRef<HTMLOListElement>(null);
  // A fila só cresce: o fim dela, onde a vila está, fica à vista.
  useLayoutEffect(() => {
    row.current.scrollLeft = row.current.scrollWidth;
  }, [last]);
  // Um lugar meio escondido na ponta da fila vem para a vista ao ser escolhido.
  const choose = (e: MouseEvent<HTMLElement>, i: number) => {
    e.currentTarget.scrollIntoView?.({ inline: "center", block: "nearest", behavior: wantsStill() ? "auto" : "smooth" });
    onChoose(i);
  };
  return (
    <ol ref={row} aria-label="Lugares da vila" className="flex gap-3 overflow-x-auto p-4">
      {Array.from({ length: last + 1 }, (_, i) => {
        const place = placeNumber(i);
        const end = Math.min(stage, lastStage(place));
        return (
          <li key={i} className="w-28 shrink-0">
            <button type="button" onClick={(e) => choose(e, i)} aria-current={i === chosen || undefined} className="block w-full rounded-md text-left text-xs">
              <Thumb stage={end} chosen={i === chosen} />
              <span className={`mt-1.5 block truncate ${i === chosen ? "font-semibold" : "font-medium"}`}>{place.name}</span>
              <span className="block tabular-nums text-muted-foreground">
                {end - place.first} de {place.steps.length}
              </span>
            </button>
          </li>
        );
      })}
      <li className="w-28 shrink-0 text-xs text-muted-foreground">
        <span className="flex aspect-[3/2] items-center justify-center rounded-md border border-dashed border-border">
          <Lock className="h-4 w-4" role="img" aria-label="Ainda não abriu" />
        </span>
        <span className="mt-1.5 block truncate font-medium">{next.name}</span>
        <span className="block tabular-nums">{next.steps[0].at.toLocaleString("pt-BR")} atividades</span>
      </li>
    </ol>
  );
}
