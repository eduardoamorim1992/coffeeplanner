/**
 * Regras das notificações. As que o servidor também usa estão em
 * api/_lib/notificationRules.ts; aqui ficam as que só servem às telas.
 */
import { isDue, minutesOfDay, reminderKey, type TaskLite } from "../../api/_lib/notificationRules";
import { daysBetween, toIso } from "../../api/_lib/tasks";
import type { AppNotification } from "@/lib/notificationCenter";

export * from "../../api/_lib/notificationRules";

/**
 * Lembretes que não fazem sentido: a pessoa acabou de criar (ou de mudar o
 * horário de) uma atividade que já está em cima da hora. Reuniões importadas
 * do calendário ficam de fora, porque ninguém acabou de digitá-las.
 */
export function justTypedKeys(before: TaskLite[], after: TaskLite[], now: Date, leadMin: number): string[] {
  const known = new Set(before.map(reminderKey));
  const min = minutesOfDay(now);
  return after
    .filter((t) => isDue(t, min, leadMin) && !known.has(reminderKey(t)))
    .filter((t) => !/^\[(Outlook|ICS)\]/.test(t.titulo || ""))
    .map(reminderKey);
}

/** Amanhã às 06:00: até quando vale o "silenciar até amanhã". */
export function tomorrowMorning(now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 6, 0, 0, 0).getTime();
}

/* ------------------------------------------------------------------ */
/* Lista do sino                                                        */
/* ------------------------------------------------------------------ */

export type DayGroup = { label: string; items: AppNotification[] };

/** Separa o histórico em "Hoje", "Ontem", "Últimos 7 dias" e "Antes". */
export function groupByDay(items: AppNotification[], now: Date = new Date()): DayGroup[] {
  const today = toIso(now);
  const labels = ["Hoje", "Ontem", "Últimos 7 dias", "Antes"];
  const groups: AppNotification[][] = [[], [], [], []];
  for (const n of items) {
    const d = daysBetween(toIso(new Date(n.createdAt)), today);
    groups[d <= 0 ? 0 : d === 1 ? 1 : d <= 7 ? 2 : 3].push(n);
  }
  return groups.map((list, i) => ({ label: labels[i], items: list })).filter((g) => g.items.length > 0);
}

/** "agora", "há 5 min", "há 2 h", "16:20" (ontem), "12/12". */
export function relativeTime(ts: number, now: Date = new Date()): string {
  const d = new Date(ts);
  const days = daysBetween(toIso(d), toIso(now));
  if (days === 1) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (days > 1) return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const min = Math.floor((now.getTime() - ts) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)} h`;
}
