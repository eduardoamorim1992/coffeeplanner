import { useState } from "react";
import { Link } from "react-router-dom";
import { VillageScene } from "@/components/village/VillageScene";
import { Card } from "@/components/ui/Card";
import { DAILY_LIMIT, missingText, nextStep, openedText, stageAt } from "@/lib/village/steps";
import { countedToday, hasVillage, useVillage, type Village } from "@/lib/village/store";

/** O que acabou de abrir e o que falta para a próxima novidade. */
export function VillageStatus({ village, opened }: { village: Village; opened: string }) {
  const full = countedToday(village) >= DAILY_LIMIT && nextStep(village.points);
  return (
    <span role="status">
      {opened ? <span className="font-medium text-success-ink">{opened} </span> : null}
      {full ? `As ${DAILY_LIMIT} atividades de hoje já contaram. Amanhã a vila volta a crescer.` : missingText(village.points)}
    </span>
  );
}

/** Barra até a próxima novidade; com a vila completa, só o total. */
export function VillageProgress({ village }: { village: Village }) {
  const next = nextStep(village.points);
  if (!next) {
    return <p className="text-xs text-muted-foreground">{village.points.toLocaleString("pt-BR")} atividades ergueram esta vila.</p>;
  }
  return (
    <div className="flex items-center gap-3 text-xs font-medium tabular-nums">
      <div
        role="progressbar"
        aria-label="Atividades até a próxima novidade"
        aria-valuemin={0}
        aria-valuemax={next.total}
        aria-valuenow={next.done}
        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(next.done / next.total) * 100}%` }} />
      </div>
      <span>
        {next.done} de {next.total}
      </span>
    </div>
  );
}

/** No Início: a vila da pessoa e o que falta para ela crescer. */
export function VillageCard({ className = "" }: { className?: string }) {
  const village = useVillage();
  const [opened, setOpened] = useState("");
  if (!hasVillage(village)) return null;
  return (
    <Card
      className={className}
      title="Sua vila"
      // Espaço para duas linhas: quando algo abre, a lista do dia não pula debaixo do dedo.
      description={
        <span className="block min-h-8">
          {village ? <VillageStatus village={village} opened={opened} /> : "Carregando…"}
        </span>
      }
      actions={
        <Link to="/vila" aria-label="Abrir a vila" className="text-[13px] font-medium text-primary hover:underline">
          Abrir
        </Link>
      }
      bodyClassName="p-0"
    >
      {village ? (
        <Link to="/vila" className="block">
          <VillageScene points={village.points} onGrow={(from) => setOpened(openedText(from, stageAt(village.points)))} />
        </Link>
      ) : (
        <div className="village-scene" />
      )}
      <div className="min-h-10 px-4 py-3">{village ? <VillageProgress village={village} /> : null}</div>
    </Card>
  );
}
