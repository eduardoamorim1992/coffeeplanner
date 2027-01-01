import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Moon, Pause, Play, RotateCcw, Sun } from "lucide-react";
import { VillageScene, type VillageMemory } from "@/components/village/VillageScene";
import { useInView } from "@/hooks/useInView";
import { villageImage } from "@/lib/village/images";
import { DAILY_LIMIT, placeNumber, STAGE, stageAt, VILLAGE_STEPS, type StepId } from "@/lib/village/steps";
import { wantsStill } from "@/lib/village/store";

const at = (id: StepId) => VILLAGE_STEPS[STAGE[id] - 1].at;
/** Com quantas atividades um bairro fica completo. */
const complete = (index: number) => placeNumber(index).steps.slice(-1)[0].at;

/** As paradas do passeio: as atividades concluídas até ali e o que chegou desde a parada anterior. */
const STOPS = [
  { points: 0, text: "Tudo começa com uma cafeteria." },
  { points: at("mesas"), text: "Chegam as árvores, o jardim e as mesas." },
  { points: at("livraria"), text: "Abrem a padaria e a livraria." },
  { points: at("ruas"), text: "As ruas ficam prontas, e a ilha cresce." },
  { points: at("fusca"), text: "Casas, cafezal, praça do ipê e um Fusca azul." },
  { points: at("vizinhos"), text: "Abre o mercado, e a rua ganha mais casas." },
  { points: at("sobrado"), text: "Torre do relógio, coreto, lago e um prédio." },
  { points: at("kombi"), text: "Virou cidade, com Kombi, balão e escritórios." },
  { points: complete(1), text: "Uma ponte leva à praia, com píer, hotel e farol." },
  { points: complete(2), text: "Depois vêm parque, serra, avenida… sem fim." },
];
const LAST = STOPS.length - 1;
/** O tempo em cada parada: o que chegou cresce e dá para ler o texto. */
const STOP_MS = 2800;

const POINTS = [
  "Cresce com o que a pessoa já conclui, sem nada a mais para preencher.",
  "Não tem fim: quando um lugar fica completo, uma ponte leva ao próximo.",
  `Contam até ${DAILY_LIMIT} atividades por dia, para ninguém encher a agenda só por causa da vila.`,
  "Cada pessoa vê só a própria vila e pode escondê-la quando quiser.",
];

/** Esta vila é de demonstração: não mexe no que a pessoa já viu na conta dela. */
function ownMemory(): VillageMemory {
  let seen: number | null = null;
  return { seen: () => seen, mark: (stage) => void (seen = stage) };
}

const roundBtn =
  "absolute bottom-3 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[hsl(var(--ink)/0.25)] transition-colors hover:bg-[hsl(var(--ink)/0.1)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ink))]";

const count = (points: number) => `${points.toLocaleString("pt-BR")} atividades concluídas`;

/** Na página de vendas: a vila cresce sozinha enquanto está à vista, e quem visita pode parar, avançar e voltar. */
export function VillageDemo({ cta }: { cta: ReactNode }) {
  // Quem pede menos movimento no aparelho já vê o fim do passeio, parado.
  const [still] = useState(wantsStill);
  const [stop, setStop] = useState(still ? LAST : 0);
  // Ao recomeçar, a câmera volta do último lugar até a cafeteria, e a primeira parada espera por ela.
  const [again, setAgain] = useState(false);
  const [playing, setPlaying] = useState(!still);
  const [moving, setMoving] = useState(!still);
  const [night, setNight] = useState(false);
  const [ready, setReady] = useState(false);
  const [memory] = useState(ownMemory);
  const box = useRef<HTMLDivElement>(null);
  const near = useInView(box, { rootMargin: "600px" });
  const watched = useInView(box, { threshold: 0.4 });
  const { points, text } = STOPS[stop];

  // O desenho é baixado quando a página chega perto dele, e o passeio espera por ele.
  useEffect(() => {
    if (near) villageImage(0, false).then(() => setReady(true), () => {});
  }, [near]);

  useEffect(() => {
    if (!playing || !ready || !watched) return;
    const next = setTimeout(() => {
      setStop(stop + 1);
      if (stop + 1 === LAST) setPlaying(false);
    }, stop === 0 && !again ? STOP_MS / 2 : STOP_MS);
    return () => clearTimeout(next);
  }, [playing, ready, watched, stop, again]);

  const goTo = (i: number) => {
    setPlaying(false);
    setStop(i);
  };
  // No fim do passeio, carros e gente continuam andando: o botão para tudo.
  const active = playing || (moving && !still);
  const [PlayIcon, playLabel] = active ? ([Pause, "Pausar"] as const) : stop === LAST ? ([RotateCcw, "Ver do começo"] as const) : ([Play, "Continuar"] as const);
  const play = () => {
    if (!active && stop === LAST) {
      setStop(0);
      setAgain(true);
    }
    setPlaying(!active);
    setMoving(!active);
  };
  // O céu da seção e o do desenho mudam juntos.
  const flip = () => void villageImage(stageAt(points), !night).then(() => setNight(!night), () => {});

  return (
    <section
      aria-labelledby="vila-titulo"
      className={`overflow-hidden py-16 text-[hsl(var(--ink))] sm:py-20 ${night ? "bg-[#121a2c] [--ink:0_0%_100%]" : "bg-[#d7e9f2] [--ink:222_47%_16%]"}`}
    >
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-6 px-5 sm:px-8 lg:grid-cols-[5fr_7fr]">
        <div className="max-w-xl lg:self-end">
          <h2 id="vila-titulo" className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Cada atividade concluída faz uma vila crescer
          </h2>
          <p className="mt-4 text-pretty text-base leading-relaxed opacity-80">
            Os indicadores só mostram a realidade quando todo mundo marca o que concluiu. A vila do café dá um motivo
            para marcar: cada pessoa começa com uma cafeteria e vê uma cidade crescer em volta dela, com gente e carros
            andando pelas ruas.
          </p>
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div ref={box} className="relative -mx-5 sm:mx-0">
            {near ? (
              <VillageScene
                points={points}
                night={night}
                memory={memory}
                moving={moving}
                // Fora do celular, as pontes somem aos poucos no céu em vez de acabar cortadas.
                className="!bg-transparent sm:[mask-image:linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]"
              />
            ) : (
              <div className="village-scene !bg-transparent" />
            )}
            <button type="button" onClick={play} aria-label={playLabel} title={playLabel} className={`${roundBtn} left-5 sm:left-0`}>
              <PlayIcon size={18} aria-hidden />
            </button>
            <button
              type="button"
              onClick={flip}
              aria-label={night ? "Ver de dia" : "Ver de noite"}
              title={night ? "Ver de dia" : "Ver de noite"}
              className={`${roundBtn} right-5 sm:right-0`}
            >
              {night ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}
            </button>
          </div>
          <p aria-live={playing ? "off" : "polite"} className="mt-4 min-h-[4.25rem] text-center min-[360px]:min-h-[3rem]">
            <span className="block text-lg font-semibold tabular-nums">{count(points)}</span>
            <span className="block text-balance text-sm opacity-80">{text}</span>
          </p>
          <ol className="mt-3 flex" aria-label="Atividades concluídas">
            {STOPS.map((s, i) => (
              <li key={s.points} className="flex-1">
                <button
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={count(s.points)}
                  aria-current={i === stop ? "step" : undefined}
                  className={`relative flex min-h-11 w-full flex-col items-center gap-2 rounded-md pt-1.5 text-xs tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--ink))] ${i === stop ? "font-semibold" : ""}`}
                >
                  {i > 0 ? (
                    <span aria-hidden className="absolute right-1/2 top-[11px] h-0.5 w-full bg-[hsl(var(--ink)/0.2)]">
                      <span className={`block h-full origin-left bg-primary transition-transform duration-700 ${i <= stop ? "" : "scale-x-0"}`} />
                    </span>
                  ) : null}
                  <span
                    aria-hidden
                    className={`relative h-3 w-3 rounded-full transition-colors duration-700 ${i <= stop ? "bg-primary" : "bg-[hsl(var(--ink)/0.35)]"} ${i === stop ? "ring-4 ring-primary/25" : ""}`}
                  />
                  {/* Em celular estreito, só cabe metade dos números. */}
                  <span className={`${i === stop ? "" : "opacity-80"} ${(LAST - i) % 2 ? "max-[379px]:invisible" : ""}`}>
                    {s.points.toLocaleString("pt-BR")}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="lg:self-start">
          <ul className="space-y-3 text-pretty text-sm">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-2.5">
                <Check size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden />
                {p}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex">{cta}</div>
        </div>
      </div>
    </section>
  );
}
