/**
 * Dias seguidos e total de tarefas concluídas (Início e páginas de divisão).
 * O banco devolve no máximo 1000 linhas por consulta: o total é contado lá,
 * e a sequência lê só as páginas que precisa.
 */
import { supabase } from "@/lib/supabase";
import { PAGE_SIZE } from "@/lib/tasks";

/** "AAAA-MM-DD" no fuso do aparelho. */
function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

/**
 * Dias seguidos com tarefa concluída, terminando hoje (ou ontem, se hoje ainda
 * não tem nenhuma). `first` é o dia mais antigo da sequência.
 */
export function streakRun(days: Set<string>, now: Date = new Date()): { length: number; first: string | null } {
  const cur = new Date(now);
  cur.setHours(12, 0, 0, 0);
  if (!days.has(iso(cur))) cur.setDate(cur.getDate() - 1);
  let length = 0;
  let first: string | null = null;
  while (days.has(iso(cur))) {
    length++;
    first = iso(cur);
    cur.setDate(cur.getDate() - 1);
  }
  return { length, first };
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
    // Se a sequência começa depois do dia mais antigo desta página, o dia
    // anterior a ela já foi lido e não tem tarefa: não precisa de mais páginas.
    const oldest = rows[rows.length - 1].data;
    if (run.first === null || run.first > oldest) return run.length;
  }
  return streakRun(days, now).length;
}
