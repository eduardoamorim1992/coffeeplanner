/**
 * O que abre na vila do café e quando. Quem conta as atividades é o banco
 * (migração 20261231200000_vila.sql): cada uma vale uma vez, e o total nunca
 * diminui. Para mudar o ritmo, basta mudar os números daqui, sem mexer no banco.
 *
 * Primeiro cresce a vila do café. Com ela completa, vem um bairro atrás do outro,
 * sem fim. Os desenhos estão em art/: a vila em scene.ts e cada bairro no seu arquivo.
 */

/** Atividades que contam por dia. O mesmo número está no banco: activities_village(). */
export const DAILY_LIMIT = 10;

const STEPS = [
  { id: "arvores", at: 1, name: "Primeiras árvores", goal: "plantar as primeiras árvores", opened: "As primeiras árvores chegaram!" },
  { id: "jardim", at: 5, name: "Jardim", goal: "florir o jardim", opened: "O jardim floriu!" },
  { id: "mesas", at: 10, name: "Mesas na calçada", goal: "pôr as mesas na calçada", opened: "As mesas já estão na calçada!" },
  { id: "padaria", at: 20, name: "Padaria", goal: "abrir a padaria", opened: "A padaria abriu!" },
  { id: "livraria", at: 35, name: "Livraria", goal: "abrir a livraria", opened: "A livraria abriu!" },
  { id: "ruas", at: 50, name: "Ruas e calçadas", goal: "asfaltar as ruas", opened: "As ruas ficaram prontas!" },
  { id: "casas", at: 70, name: "Primeiras casas", goal: "construir as primeiras casas", opened: "As primeiras casas ficaram prontas!" },
  { id: "cafezal", at: 90, name: "Cafezal", goal: "plantar o cafezal", opened: "O cafezal foi plantado!" },
  { id: "praca", at: 120, name: "Praça do ipê", goal: "abrir a praça do ipê", opened: "A praça do ipê abriu!" },
  { id: "fusca", at: 150, name: "Fusca azul", goal: "a chegada do Fusca azul", opened: "O Fusca azul chegou!" },
  { id: "mercado", at: 190, name: "Mercado", goal: "abrir o mercado", opened: "O mercado abriu!" },
  { id: "vizinhos", at: 230, name: "Rua das casas coloridas", goal: "completar a rua das casas", opened: "A rua das casas ficou completa!" },
  { id: "relogio", at: 270, name: "Torre do relógio", goal: "erguer a torre do relógio", opened: "A torre do relógio ficou pronta!" },
  { id: "coreto", at: 320, name: "Coreto e lago", goal: "abrir o coreto e o lago", opened: "A praça ganhou um coreto e um lago!" },
  { id: "predio", at: 370, name: "Primeiro prédio", goal: "erguer o primeiro prédio", opened: "O primeiro prédio ficou pronto!" },
  { id: "sobrado", at: 420, name: "Segundo andar da cafeteria", goal: "aumentar a cafeteria", opened: "A cafeteria ganhou o segundo andar!" },
  { id: "escritorios", at: 460, name: "Escritórios", goal: "abrir os escritórios", opened: "Os escritórios abriram!" },
  { id: "kombi", at: 500, name: "Kombi e balão", goal: "a chegada da Kombi e do balão", opened: "A Kombi e o balão chegaram!" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];
export type VillageStep = {
  id: string;
  /** Atividades concluídas até abrir. */
  at: number;
  name: string;
  /** Completa "Faltam 3 atividades para…" */
  goal: string;
  opened: string;
};

/** As novidades da vila do café, a primeira a crescer. */
export const VILLAGE_STEPS: readonly VillageStep[] = STEPS;
const CITY = STEPS.length;
const CITY_POINTS = STEPS[CITY - 1].at;

/** A etapa em que cada novidade da vila do café aparece. A etapa 0 é só a cafeteria. */
export const STAGE = Object.fromEntries(STEPS.map((s, i) => [s.id, i + 1])) as Record<StepId, number>;

/* ------------------------------------------------------------------ */
/* Os bairros                                                          */
/* ------------------------------------------------------------------ */

/** Nos bairros, abre uma novidade a cada tantas atividades. */
const EACH = 30;

/**
 * Os tipos de bairro, na ordem em que aparecem. Depois do último, voltam com outro
 * nome e outras cores. `steps`: [id, nome, "Faltam 3 atividades para…", o aviso ao abrir].
 * Quem já passou por um bairro continua com ele: só acrescente tipos no fim da lista
 * enquanto ninguém tiver chegado lá, e não mude a ordem nem a quantidade de novidades.
 */
const THEMES = [
  {
    id: "praia", a: "a", names: ["Praia do Sol", "Praia das Conchas", "Praia da Brisa", "Praia das Gaivotas", "Praia Dourada", "Praia do Luar"],
    steps: [
      ["coqueiros", "Coqueiros", "plantar os coqueiros", "Os coqueiros foram plantados!"],
      ["calcadao", "Calçadão", "fazer o calçadão", "O calçadão ficou pronto!"],
      ["quiosque", "Quiosque de coco", "abrir o quiosque de coco", "O quiosque de coco abriu!"],
      ["guardasois", "Guarda-sóis", "encher a areia de guarda-sóis", "A areia ficou cheia de guarda-sóis!"],
      ["casinhas", "Casas de praia", "construir as casas de praia", "As casas de praia ficaram prontas!"],
      ["pier", "Píer e jangadas", "construir o píer", "O píer ficou pronto, e as jangadas chegaram!"],
      ["sorveteria", "Sorveteria", "abrir a sorveteria", "A sorveteria abriu!"],
      ["hotel", "Hotel à beira-mar", "abrir o hotel à beira-mar", "O hotel à beira-mar abriu!"],
      ["farol", "Farol", "acender o farol", "O farol acendeu!"],
    ],
  },
  {
    id: "parque", a: "o", names: ["Parque das Luzes", "Parque da Alegria", "Parque dos Balões", "Parque Encantado", "Parque das Estrelas", "Parque do Riso"],
    steps: [
      ["bilheteria", "Portal e bilheteria", "abrir a bilheteria", "A bilheteria abriu!"],
      ["pipoca", "Pipoca e balões", "a chegada do pipoqueiro", "O pipoqueiro chegou!"],
      ["carrossel", "Carrossel", "ligar o carrossel", "O carrossel começou a girar!"],
      ["lago", "Lago dos pedalinhos", "abrir o lago dos pedalinhos", "Os pedalinhos já estão no lago!"],
      ["xicaras", "Xícaras giratórias", "ligar as xícaras giratórias", "As xícaras giratórias abriram!"],
      ["circo", "Circo", "a chegada do circo", "O circo chegou!"],
      ["trenzinho", "Trenzinho", "a partida do trenzinho", "O trenzinho partiu!"],
      ["roda", "Roda-gigante", "erguer a roda-gigante", "A roda-gigante começou a girar!"],
      ["montanha", "Montanha-russa", "inaugurar a montanha-russa", "A montanha-russa foi inaugurada!"],
    ],
  },
  {
    id: "serra", a: "a", names: ["Serra do Café", "Serra da Neblina", "Serra das Araras", "Serra dos Ipês", "Serra do Sino", "Serra do Luar"],
    steps: [
      ["pasto", "Vaquinhas no pasto", "soltar as vaquinhas no pasto", "As vaquinhas chegaram ao pasto!"],
      ["fazenda", "Casa da fazenda", "construir a casa da fazenda", "A casa da fazenda ficou pronta!"],
      ["lavoura", "Lavoura de café", "plantar a lavoura de café", "A lavoura de café foi plantada!"],
      ["terreiro", "Terreiro de café", "secar o café no terreiro", "O café já está secando no terreiro!"],
      ["cachoeira", "Cachoeira e roda-d'água", "fazer girar a roda-d'água", "A roda-d'água começou a girar!"],
      ["celeiro", "Celeiro", "construir o celeiro", "O celeiro ficou pronto!"],
      ["estacao", "Estação de trem", "abrir a estação de trem", "A estação de trem abriu!"],
      ["trem", "Maria-fumaça", "a chegada da maria-fumaça", "A maria-fumaça chegou!"],
      ["igrejinha", "Igrejinha no morro", "construir a igrejinha no morro", "A igrejinha no morro ficou pronta!"],
    ],
  },
  {
    id: "avenida", a: "a", names: ["Avenida Central", "Avenida dos Ipês", "Avenida das Artes", "Avenida do Comércio", "Avenida do Mirante", "Avenida das Palmeiras"],
    steps: [
      ["arborizar", "Palmeiras no canteiro", "arborizar a avenida", "A avenida ganhou palmeiras!"],
      ["moradia", "Prédios de moradia", "erguer os prédios de moradia", "Os prédios de moradia ficaram prontos!"],
      ["onibus", "Ônibus", "a chegada do ônibus", "O ônibus começou a circular!"],
      ["cinema", "Cinema", "abrir o cinema", "O cinema abriu!"],
      ["museu", "Museu", "abrir o museu", "O museu abriu!"],
      ["fonte", "Praça da fonte", "ligar a fonte da praça", "A fonte da praça começou a jorrar!"],
      ["arranhaceu", "Arranha-céu", "erguer o arranha-céu", "O arranha-céu ficou pronto!"],
      ["helicoptero", "Helicóptero", "a chegada do helicóptero", "O helicóptero chegou!"],
      ["estadio", "Estádio", "inaugurar o estádio", "O estádio foi inaugurado!"],
    ],
  },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];
/** As novidades de um tipo de bairro. Todo bairro começa pela ponte. */
export type ThemeStep<T extends ThemeId> = "ponte" | Extract<(typeof THEMES)[number], { id: T }>["steps"][number][0];
const PER_PLACE = THEMES[0].steps.length + 1;

/** Um lugar da vila: a vila do café ou um bairro. */
export type Place = {
  /** 0 é a vila do café. */
  index: number;
  name: string;
  /** Completa "O que abre…": na vila do café, no Parque das Luzes. */
  where: string;
  /** O tipo de bairro; null na vila do café. */
  theme: ThemeId | null;
  /** Quantos bairros desse tipo vieram antes. */
  round: number;
  /** Quantas novidades abriram antes da primeira daqui. */
  first: number;
  steps: readonly VillageStep[];
};

const places: Place[] = [{ index: 0, name: "Vila do café", where: "na vila do café", theme: null, round: 0, first: 0, steps: STEPS }];
/** O lugar de número `index`. Existe para qualquer número: os bairros não acabam. */
export function placeNumber(index: number): Place {
  if (places[index]) return places[index];
  const { id, a, names, steps } = THEMES[(index - 1) % THEMES.length];
  const round = Math.floor((index - 1) / THEMES.length);
  const again = Math.floor(round / names.length);
  const name = names[round % names.length] + (again ? ` ${again + 1}` : "");
  const first = CITY + (index - 1) * PER_PLACE;
  const to = `${a === "a" ? "à" : "ao"} ${name}`;
  const list = [["ponte", "Ponte", `chegar ${to}`, `A ponte chegou ${to}!`], ...steps];
  places[index] = {
    index, name, where: `n${a} ${name}`, theme: id, round, first,
    steps: list.map(([step, title, goal, opened], i) => ({ id: step, at: CITY_POINTS + (first - CITY + i + 1) * EACH, name: title, goal, opened })),
  };
  return places[index];
}

/** O lugar que está crescendo nessa etapa. */
export const placeAt = (stage: number): Place => placeNumber(stage <= CITY ? 0 : 1 + Math.floor((stage - CITY - 1) / PER_PLACE));
/** A etapa em que um lugar fica completo. */
export const lastStage = ({ first, steps }: Place): number => first + steps.length;

/** As paradas da câmera entre duas etapas: cada lugar completo no caminho e a chegada. De muito longe, só os últimos. */
export function stops(from: number, to: number): number[] {
  const list = [to];
  while (placeAt(list[0]).first > from && list.length < 3) list.unshift(placeAt(list[0]).first);
  return list;
}

/** A novidade que abriu nessa etapa, da 1 em diante. */
function stepAt(stage: number): VillageStep {
  const { first, steps } = placeAt(stage);
  return steps[stage - first - 1];
}

/** Quantas novidades já abriram com esse total de atividades. */
export const stageAt = (points: number): number =>
  points < CITY_POINTS ? STEPS.filter((s) => s.at <= points).length : CITY + Math.floor((points - CITY_POINTS) / EACH);

/** Do que abriu por último até a próxima novidade. Sempre há uma próxima. */
export function nextStep(points: number): { step: VillageStep; done: number; total: number; missing: number } {
  const stage = stageAt(points);
  const step = stepAt(stage + 1);
  const from = stage === 0 ? 0 : stepAt(stage).at;
  return { step, done: points - from, total: step.at - from, missing: step.at - points };
}

/** "Faltam 3 atividades para abrir a padaria." */
export function missingText(points: number): string {
  const { missing, step } = nextStep(points);
  return `${missing === 1 ? "Falta 1 atividade" : `Faltam ${missing} atividades`} para ${step.goal}.`;
}

/** O que abriu entre duas etapas: "A padaria abriu!" ou "3 novidades na sua vila!" */
export function openedText(from: number, to: number): string {
  return to - from > 1 ? `${to - from} novidades na sua vila!` : stepAt(to).opened;
}
