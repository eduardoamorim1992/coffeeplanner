/**
 * A ordem das listas de atividades é uma só, em todas as telas: um dia de cada
 * vez e, em cada dia, as pendentes em cima e as concluídas no fim. Em cada
 * grupo vale o horário; as sem horário ficam por último, na ordem em que vieram.
 */
import { normalizeTime } from "../../api/_lib/tasks";

type Placed = { data?: string; hora?: string | null };
type Listed = Placed & { completed: boolean };

function compareDay(a: Placed, b: Placed): number {
  const x = a.data ?? "";
  const y = b.data ?? "";
  return x === y ? 0 : x < y ? -1 : 1;
}

function compareTime(a: Placed, b: Placed): number {
  const x = normalizeTime(a.hora);
  const y = normalizeTime(b.hora);
  if (x === y) return 0;
  if (!x) return 1;
  if (!y) return -1;
  return x < y ? -1 : 1;
}

/** Só por data e hora: para listas em que todas estão pendentes. */
export function compareByDateTime(a: Placed, b: Placed): number {
  return compareDay(a, b) || compareTime(a, b);
}

/** A regra acima. Com `dir` -1, dias e horários vêm ao contrário, mas as pendentes continuam em cima em cada dia. */
export function compareTasks(a: Listed, b: Listed, dir: 1 | -1 = 1): number {
  return compareDay(a, b) * dir || Number(a.completed) - Number(b.completed) || compareTime(a, b) * dir;
}
