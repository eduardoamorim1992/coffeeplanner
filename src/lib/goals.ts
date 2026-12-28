/**
 * Metas (tabela okrs): regras e operações usadas pela agenda, pelo Início e pela
 * Equipe. As permissões valem no banco (migração 20261228120000_metas).
 */
import { fetchAllPages } from "../../api/_lib/tasks";
import { supabase } from "@/lib/supabase";
import { emitTasksChanged } from "@/lib/taskEvents";

export type GoalUnit = "numero" | "reais" | "porcento";

export type Goal = {
  id: string;
  userId: string;
  title: string;
  /** Passos ou detalhes; nos objetivos antigos, os resultados-chave. */
  steps: string[];
  start: number;
  current: number;
  /** null: meta sem número, só com "concluir". */
  target: number | null;
  unit: GoalUnit;
  completed: boolean;
  /** YYYY-MM-DD */
  deadline: string | null;
  createdBy: string | null;
};

export type GoalInput = Pick<Goal, "title" | "steps" | "start" | "current" | "target" | "unit" | "deadline">;

export const UNIT_LABEL: Record<GoalUnit, string> = { numero: "Número", reais: "R$", porcento: "%" };

/** "50.000,50", "R$ 50.000", "12%" ou "3.5" → número; null se não der para entender. */
export function parseAmount(text: string): number | null {
  let s = text.replace(/R\$|%|\s/gi, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100) / 100;
  return Math.abs(n) < 1e12 ? n : null;
}

/** Número como a pessoa digitaria: 1234.5 → "1.234,5". */
export function amountText(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

export function formatAmount(n: number, unit: GoalUnit): string {
  if (unit === "reais") {
    return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: Number.isInteger(n) ? 0 : 2 });
  }
  return unit === "porcento" ? `${amountText(n)}%` : amountText(n);
}

type Measure = Pick<Goal, "start" | "current" | "target">;

/** Meta de baixar um número (ex.: retrabalho de 10% para 5%). */
export const isDecrease = (g: Pick<Goal, "start" | "target">) => g.target !== null && g.target < g.start;

/** "R$ 32.000 de R$ 50.000" ou "8%, baixar para 5%". */
export function goalAmounts(g: Measure & Pick<Goal, "unit">): string {
  if (g.target === null) return "Sem número";
  const now = formatAmount(g.current, g.unit);
  const target = formatAmount(g.target, g.unit);
  return isDecrease(g) ? `${now}, baixar para ${target}` : `${now} de ${target}`;
}

export function reached(g: Measure): boolean {
  if (g.target === null) return false;
  return isDecrease(g) ? g.current <= g.target : g.current >= g.target;
}

/** De 0 a 100. Só chega a 100 quando o alvo foi mesmo atingido. */
export function goalProgress(g: Measure): number {
  if (g.target === null || g.target === g.start) return 0;
  if (reached(g)) return 100;
  const pct = ((g.current - g.start) / (g.target - g.start)) * 100;
  return Math.max(0, Math.min(99, Math.floor(pct)));
}

export const isGoalLate = (g: Pick<Goal, "deadline" | "completed">, today: string) =>
  !g.completed && g.deadline !== null && g.deadline < today;

/** Abertas primeiro, pelo prazo mais próximo; sem prazo no fim; concluídas por último. */
export function compareGoals(a: Goal, b: Goal): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  if (a.deadline !== b.deadline) return (a.deadline ?? "9999") < (b.deadline ?? "9999") ? -1 : 1;
  return a.title.localeCompare(b.title, "pt-BR");
}

/** Pode mudar o combinado ou excluir (o banco aplica a mesma regra). */
export function canManageGoal(g: Pick<Goal, "userId" | "createdBy">, meId: string | undefined, creatorExists: boolean): boolean {
  return g.userId !== meId || !g.createdBy || g.createdBy === meId || !creatorExists;
}

type Row = {
  id: string;
  user_id: string;
  objective: string | null;
  key_results: unknown;
  start_value: number | string | null;
  current_value: number | string | null;
  target_value: number | string | null;
  unit: string | null;
  completed: boolean | null;
  target_date: string | null;
  created_by: string | null;
};

function toGoal(r: Row): Goal {
  return {
    id: r.id,
    userId: r.user_id,
    title: r.objective || "",
    steps: Array.isArray(r.key_results) ? r.key_results.map(String).filter(Boolean) : [],
    start: Number(r.start_value ?? 0),
    current: Number(r.current_value ?? 0),
    target: r.target_value == null ? null : Number(r.target_value),
    unit: r.unit === "reais" || r.unit === "porcento" ? r.unit : "numero",
    completed: Boolean(r.completed),
    deadline: r.target_date ? String(r.target_date).slice(0, 10) : null,
    createdBy: r.created_by ?? null,
  };
}

/** Metas de uma pessoa ou, sem `userId`, todas as que a pessoa logada pode ver. */
export async function fetchGoals(opts: { userId?: string; onlyOpen?: boolean } = {}): Promise<Goal[]> {
  const rows = await fetchAllPages<Row>((from, to) => {
    let q = supabase
      .from("okrs")
      .select("id, user_id, objective, key_results, start_value, current_value, target_value, unit, completed, target_date, created_by");
    if (opts.userId) q = q.eq("user_id", opts.userId);
    if (opts.onlyOpen) q = q.eq("completed", false);
    return q.order("created_at", { ascending: false }).order("id", { ascending: true }).range(from, to);
  });
  return rows.map(toGoal).sort(compareGoals);
}

/** Nome de quem criou metas para outra pessoa. Quem já saiu do sistema não aparece. */
export async function fetchCreators(goals: Goal[]): Promise<Map<string, string>> {
  const ids = [...new Set(goals.flatMap((g) => (g.createdBy && g.createdBy !== g.userId ? [g.createdBy] : [])))];
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from("users").select("id, nome").in("id", ids);
  if (error) throw new Error("Não foi possível carregar as metas.");
  return new Map(((data as { id: string; nome: string | null }[] | null) ?? []).map((u) => [u.id, u.nome || "Gestor"]));
}

const toRow = (g: GoalInput) => ({
  objective: g.title.trim(),
  key_results: g.steps.map((s) => s.trim()).filter(Boolean),
  start_value: g.start,
  current_value: g.current,
  target_value: g.target,
  unit: g.unit,
  target_date: g.deadline,
});

export async function createGoal(userId: string, g: GoalInput): Promise<void> {
  const { data, error } = await supabase
    .from("okrs")
    .insert({ ...toRow(g), user_id: userId, completed: reached(g) })
    .select("id");
  if (error || !data?.length) throw new Error("Não foi possível criar a meta. Tente de novo.");
  emitTasksChanged();
}

async function change(id: string, patch: Record<string, unknown>): Promise<void> {
  const { data, error } = await supabase.from("okrs").update(patch).eq("id", id).select("id");
  if (error) throw new Error("Não foi possível salvar a meta. Tente de novo.");
  emitTasksChanged();
  if (!data?.length) throw new Error("Nada mudou: a meta foi excluída ou você não tem mais acesso a ela.");
}

/** O andamento só vai junto se mudou aqui: a pessoa pode ter atualizado enquanto o gestor editava. */
export function updateGoal(before: Goal, g: GoalInput): Promise<void> {
  const { current_value, ...rest } = toRow(g);
  const sameCurrent = g.current === before.current;
  return change(before.id, {
    ...rest,
    ...(sameCurrent ? {} : { current_value }),
    ...(g.target === null || (sameCurrent && g.target === before.target) ? {} : { completed: reached(g) }),
  });
}

/** Anota o valor de agora. Chegou ao alvo, conclui; voltou para trás, reabre. */
export const updateProgress = (g: Goal, current: number) =>
  change(g.id, { current_value: current, completed: reached({ ...g, current }) });

export const setGoalCompleted = (id: string, completed: boolean) => change(id, { completed });

export async function deleteGoal(id: string): Promise<void> {
  const { data, error } = await supabase.from("okrs").delete().eq("id", id).select("id");
  if (error || !data?.length) throw new Error("Não foi possível excluir a meta. Tente de novo.");
  emitTasksChanged();
}
