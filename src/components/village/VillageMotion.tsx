import { Pause, Play } from "lucide-react";
import { moveVillage, useVillageMoving, wantsStill } from "@/lib/village/store";

/** Botão no canto do desenho, onde só há céu. */
export const cornerBtn =
  "inline-flex h-11 w-11 items-center justify-center rounded-md border border-border bg-card text-foreground lg:h-8 lg:w-8";

/** Para e liga o movimento da vila. Para quem pediu menos movimento no aparelho, ela já fica parada. */
export function VillageMotion() {
  const moving = useVillageMoving();
  if (wantsStill()) return null;
  const Icon = moving ? Pause : Play;
  const label = moving ? "Parar o movimento" : "Ligar o movimento";
  return (
    <button type="button" onClick={() => moveVillage(!moving)} aria-label={label} title={label} className={cornerBtn}>
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}
