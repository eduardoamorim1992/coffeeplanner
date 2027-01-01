import { useLayoutEffect, useRef, useState } from "react";
import { Check, Flag, Lock, ZoomIn, ZoomOut } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { VillageProgress, VillageStatus } from "@/components/village/VillageCard";
import { cornerBtn, VillageMotion } from "@/components/village/VillageMotion";
import { VillagePlaces } from "@/components/village/VillagePlaces";
import { VillageScene } from "@/components/village/VillageScene";
import { VillageSwitch } from "@/components/village/VillageSwitch";
import { Card } from "@/components/ui/Card";
import { LoadError } from "@/components/ui/LoadError";
import { DAILY_LIMIT, lastStage, openedText, placeAt, placeNumber, stageAt, type Place } from "@/lib/village/steps";
import { loadVillage, useVillage, useVillageMoving, type Village } from "@/lib/village/store";

const RULES = [
  "Cada atividade concluída conta uma vez.",
  "A vila não tem fim: quando um lugar fica completo, uma ponte leva ao próximo.",
  `Contam até ${DAILY_LIMIT} por dia.`,
  "O que já abriu fica: reabrir ou excluir uma atividade não tira nada da vila.",
  "Todo mundo começa do zero. O que foi concluído antes de a vila existir não entra na conta.",
  "Só você vê a sua vila.",
];

export default function Vila() {
  const village = useVillage();
  // O lugar que a pessoa foi visitar; sem isso, aquele que está crescendo.
  const [visited, setVisited] = useState<number | null>(null);
  const current = placeAt(stageAt(village?.points ?? 0));
  const place = visited === null ? current : placeNumber(visited);
  return (
    <AppShell crumbs={[{ label: "Principal", to: "/inicio" }, "Sua vila"]}>
      <PageHeader title="Sua vila" description="Ela cresce com o que você conclui, e não tem fim." />
      {village === null ? (
        <LoadError message="Não foi possível carregar a sua vila." onRetry={loadVillage} />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3 lg:grid-rows-[auto_1fr]">
          {village ? (
            <Panorama village={village} place={place} onChoose={(index) => setVisited(index === current.index ? null : index)} />
          ) : (
            <div className="panel village-scene lg:col-span-2" />
          )}
          {village ? <Steps points={village.points} place={place} /> : null}
          <div className="space-y-4 lg:col-span-2">
            <Card title="Como funciona">
              <ul className="list-disc space-y-1.5 pl-4 text-sm marker:text-muted-foreground">
                {RULES.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </Card>
            {village ? (
              <Card>
                <VillageSwitch />
              </Card>
            ) : null}
          </div>
        </div>
      )}
    </AppShell>
  );
}

/** A vila em tamanho grande e os lugares dela. No celular, dá para chegar mais perto e andar para os lados. */
function Panorama({ village, place, onChoose }: { village: Village; place: Place; onChoose: (index: number) => void }) {
  const stage = stageAt(village.points);
  const moving = useVillageMoving();
  const [opened, setOpened] = useState("");
  const [near, setNear] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
  }, [near]);

  return (
    <Card bodyClassName="p-0" className="overflow-hidden lg:col-span-2">
      <div className="relative">
        <div ref={scroller} className="overflow-x-auto">
          <VillageScene
            points={village.points}
            visit={place === placeAt(stage) ? undefined : lastStage(place)}
            moving={moving}
            onGrow={(from) => setOpened(openedText(from, stage))}
            className={near ? "w-[800px] lg:w-auto" : ""}
          />
        </div>
        <div className="absolute bottom-2 right-2 flex gap-2">
          <VillageMotion />
          <button
            type="button"
            onClick={() => setNear((v) => !v)}
            aria-label={near ? "Ver a vila inteira" : "Ver a vila de perto"}
            className={`${cornerBtn} lg:hidden`}
          >
            {near ? <ZoomOut className="h-5 w-5" aria-hidden /> : <ZoomIn className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>
      <div className="space-y-2 border-t border-border p-4">
        <p className="text-sm">
          <VillageStatus village={village} opened={opened} />
        </p>
        <VillageProgress village={village} />
      </div>
      <div className="border-t border-border">
        <VillagePlaces stage={stage} chosen={place.index} onChoose={onChoose} />
      </div>
    </Card>
  );
}

const activities = (n: number) => `${n.toLocaleString("pt-BR")} atividade${n === 1 ? "" : "s"}`;

/** Tudo o que um lugar da vila ganha, na ordem em que abre. */
function Steps({ points, place }: { points: number; place: Place }) {
  const { steps, where } = place;
  const open = Math.min(stageAt(points) - place.first, steps.length);
  return (
    <Card
      title={`O que abre ${where}`}
      description={`${open} de ${steps.length} novidades · ${activities(points)} na conta`}
      className="lg:row-span-2"
      bodyClassName="p-0"
    >
      <ol className="divide-y divide-border">
        {steps.map((s, i) => {
          const [Icon, color, state] =
            i < open
              ? ([Check, "text-success-ink", "Já abriu"] as const)
              : i === open
                ? ([Flag, "text-primary", "A próxima"] as const)
                : ([Lock, "text-muted-foreground", "Ainda não abriu"] as const);
          return (
            <li key={s.id} className="flex items-center gap-3 px-4 py-2 text-[13px]">
              <Icon className={`h-4 w-4 shrink-0 ${color}`} role="img" aria-label={state} />
              <span className={`min-w-0 flex-1 ${i === open ? "font-medium" : i > open ? "text-muted-foreground" : ""}`}>{s.name}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{activities(s.at)}</span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
