import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));

import { goalDrafts } from "../../api/_lib/notificationData";
import { canManageGoal, compareGoals, fetchGoals, formatAmount, goalProgress, isGoalLate, parseAmount, updateGoal, updateProgress, type Goal } from "./goals";

const goal = (g: Partial<Goal> = {}): Goal => ({
  id: "m", userId: "ana", title: "Vendas", steps: [], start: 0, current: 32000, target: 50000, unit: "reais",
  completed: false, deadline: null, createdBy: "ana", ...g,
});
const row = (r: Record<string, unknown>) => ({ id: "m", user_id: "ana", objective: "Vendas", key_results: [], completed: false, ...r });

beforeEach(() => db.reset());

describe("números das metas", () => {
  it("entende como as pessoas digitam", () => {
    expect(["50.000", "R$ 50.000,50", "12%", "3.5", "1.234.567", "0", "-2,5"].map(parseAmount)).toEqual([50000, 50000.5, 12, 3.5, 1234567, 0, -2.5]);
    expect(["", "abc", "10 mil", "1,2,3", "1e5", "9999999999999"].map(parseAmount)).toEqual([null, null, null, null, null, null]);
  });
  it("mostra em reais, porcentagem ou número", () => {
    expect(formatAmount(50000, "reais").replace(/\s/g, " ")).toBe("R$ 50.000");
    expect(formatAmount(12.5, "porcento")).toBe("12,5%");
    expect(formatAmount(1234, "numero")).toBe("1.234");
  });
  it("mede o andamento subindo e baixando", () => {
    expect(goalProgress(goal())).toBe(64);
    expect(goalProgress(goal({ current: 49999 }))).toBe(99);
    expect(goalProgress(goal({ current: 70000 }))).toBe(100);
    expect(goalProgress(goal({ current: -5 }))).toBe(0);
    const down = goal({ start: 10, target: 5, unit: "porcento" });
    expect([10, 7.5, 5, 4, 12].map((current) => goalProgress({ ...down, current }))).toEqual([0, 50, 100, 100, 0]);
    expect(goalProgress(goal({ target: null }))).toBe(0);
  });
});

describe("regras das metas", () => {
  it("prazo de hoje ainda não venceu; concluída nunca está vencida", () => {
    expect(isGoalLate(goal({ deadline: "2026-12-27" }), "2026-12-27")).toBe(false);
    expect(isGoalLate(goal({ deadline: "2026-12-26" }), "2026-12-27")).toBe(true);
    expect(isGoalLate(goal({ deadline: "2026-12-26", completed: true }), "2026-12-27")).toBe(false);
  });
  it("ordena pelo prazo, sem prazo depois e concluídas no fim", () => {
    const list = [goal({ id: "c", completed: true, deadline: "2026-01-01" }), goal({ id: "s" }), goal({ id: "p", deadline: "2027-01-01" })];
    expect(list.sort(compareGoals).map((g) => g.id)).toEqual(["p", "s", "c"]);
  });
  it("a meta que o gestor definiu não é alterada por quem recebeu", () => {
    expect(canManageGoal(goal({ createdBy: "rafa" }), "ana", true)).toBe(false);
    expect(canManageGoal(goal({ createdBy: "rafa" }), "ana", false)).toBe(true);
    expect(canManageGoal(goal({ createdBy: "rafa" }), "rafa", true)).toBe(true);
    expect(canManageGoal(goal({ createdBy: null }), "ana", false)).toBe(true);
  });
});

describe("gravar metas", () => {
  it("objetivo antigo vira meta sem número", async () => {
    db.tables.okrs = [row({ key_results: ["a", ""] })];
    expect((await fetchGoals({ userId: "ana" }))[0]).toMatchObject({ target: null, steps: ["a"], unit: "numero", start: 0 });
  });
  it("chegar ao alvo conclui; corrigir para baixo reabre", async () => {
    db.tables.okrs = [row({})];
    await updateProgress(goal(), 50000);
    expect(db.tables.okrs[0]).toMatchObject({ current_value: 50000, completed: true });
    await updateProgress(goal({ completed: true }), 40000);
    expect(db.tables.okrs[0]).toMatchObject({ current_value: 40000, completed: false });
  });
  it("editar o nome não desfaz o andamento que a pessoa anotou enquanto isso", async () => {
    db.tables.okrs = [row({ current_value: 45000, target_value: 50000 })];
    await updateGoal(goal(), { ...goal(), title: "Vendas do mês" });
    expect(db.tables.okrs[0]).toMatchObject({ objective: "Vendas do mês", current_value: 45000 });
  });
  it("avisa quando a meta não existe mais", async () => {
    db.tables.okrs = [];
    await expect(updateProgress(goal(), 1)).rejects.toThrow("Nada mudou");
  });
});

it("avisa da meta que outra pessoa definiu, e só dela", async () => {
  const at = "2026-12-27T12:00:00Z";
  db.tables.users = [{ id: "rafa", nome: "Rafael" }];
  db.tables.okrs = [
    row({ id: "nova", created_by: "rafa", created_at: at }),
    row({ id: "minha", created_by: "ana", created_at: at }),
    row({ id: "antiga", created_by: null, created_at: at }),
    row({ id: "velha", created_by: "rafa", created_at: "2026-12-01T12:00:00Z" }),
  ];
  const drafts = await goalDrafts(db as never, { meId: "ana", today: "2026-12-27", since: Date.parse("2026-12-20") });
  expect(drafts.map((d) => [d.keys[0], d.title, d.href])).toEqual([["goal:nova:nova", "Rafael definiu uma meta para você", "/user/ana?ver=metas"]]);
});
