/**
 * O que abre na vila do café e quando. Quem conta as atividades é o banco
 * (migração 20261231200000_vila.sql): cada uma vale uma vez, e o total nunca
 * diminui. Para mudar o ritmo, basta mudar os números de `at`, sem mexer no
 * banco. O desenho de cada etapa está em art/scene.ts.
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
  id: StepId;
  /** Atividades concluídas até abrir. */
  at: number;
  name: string;
  /** Completa "Faltam 3 atividades para…" */
  goal: string;
  opened: string;
};

export const VILLAGE_STEPS: readonly VillageStep[] = STEPS;

/** A etapa em que cada novidade aparece. A etapa 0 é só a cafeteria. */
export const STAGE = Object.fromEntries(STEPS.map((s, i) => [s.id, i + 1])) as Record<StepId, number>;

/** Quantas novidades já abriram com esse total de atividades. */
export const stageAt = (points: number): number => STEPS.filter((s) => s.at <= points).length;

/** Do que abriu por último até a próxima novidade; null com a vila completa. */
export function nextStep(points: number): { step: VillageStep; done: number; total: number; missing: number } | null {
  const stage = stageAt(points);
  if (stage === STEPS.length) return null;
  const step = STEPS[stage];
  const from = stage === 0 ? 0 : STEPS[stage - 1].at;
  return { step, done: points - from, total: step.at - from, missing: step.at - points };
}

/** "Faltam 3 atividades para abrir a padaria." */
export function missingText(points: number): string {
  const next = nextStep(points);
  if (!next) return "Sua vila está completa.";
  const { missing, step } = next;
  return `${missing === 1 ? "Falta 1 atividade" : `Faltam ${missing} atividades`} para ${step.goal}.`;
}

/** O que abriu entre duas etapas: "A padaria abriu!" ou "3 novidades na sua vila!" */
export function openedText(from: number, to: number): string {
  return to - from > 1 ? `${to - from} novidades na sua vila!` : STEPS[to - 1].opened;
}
