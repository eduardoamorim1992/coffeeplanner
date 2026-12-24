/**
 * Dias seguidos e total de tarefas concluídas (Início e páginas de divisão).
 * O banco devolve no máximo 1000 linhas por consulta: o total é contado lá,
 * e a sequência lê só as páginas que precisa.
 */
import { supabase } from "@/lib/supabase";
import { PAGE_SIZE, isWorkday } from "@/lib/tasks";

/** "AAAA-MM-DD" no fuso do aparelho. */
function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Dias seguidos com tarefa concluída, terminando hoje (ou ontem, se hoje ainda
 * não tem nenhuma). Fim de semana e feriado sem tarefa não contam nem quebram a
 * sequência. `brokenAt` é o dia útil sem tarefa em que ela parou.
 */
export function streakRun(days: Set<string>, now: Date = new Date()): { length: number; brokenAt: string } {
  const cur = new Date(now);
  cur.setHours(12, 0, 0, 0);
  if (!days.has(iso(cur))) cur.setDate(cur.getDate() - 1);
  let length = 0;
  for (;;) {
    const day = iso(cur);
    if (days.has(day)) length++;
    else if (isWorkday(day)) return { length, brokenAt: day };
    cur.setDate(cur.getDate() - 1);
  }
}

/** Total de concluídas, contado no banco: buscando as linhas, ele para em 1000. */
export async function countCompleted(userId: string): Promise<number> {
  const { count, error } = await supabase
    .from("atividades")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("completed", true);
  if (error) throw error;
  return count ?? 0;
}

const MAX_STREAK_PAGES = 20;

/**
 * Dias seguidos: lê os dias com tarefa concluída do mais recente para trás,
 * página por página, só até achar o dia em que a sequência quebrou.
 */
export async function loadStreak(userId: string, now: Date = new Date()): Promise<number> {
  const days = new Set<string>();
  for (let page = 0; page < MAX_STREAK_PAGES; page++) {
    const start = page * PAGE_SIZE;
    const { data, error } = await supabase
      .from("atividades")
      .select("data")
      .eq("user_id", userId)
      .eq("completed", true)
      .lte("data", iso(now))
      .order("data", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data as { data: string }[] | null) ?? [];
    for (const r of rows) days.add(r.data);
    const run = streakRun(days, now);
    if (rows.length < PAGE_SIZE) return run.length;
    // O dia em que a sequência parou já foi lido (é mais novo que o mais antigo
    // desta página) e não tem tarefa: não precisa de mais páginas.
    if (run.brokenAt > rows[rows.length - 1].data) return run.length;
  }
  return streakRun(days, now).length;
}
