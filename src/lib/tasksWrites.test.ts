import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));

import { createTasks, deleteTasks, fetchTasks, moveTasks, setTasksCompleted, updateTask } from "@/lib/tasks";
import { repeatTask } from "@/lib/routine";

beforeEach(() => {
  db.reset();
  db.session = { access_token: "t", user: { id: "auth", email: "carla@exemplo.com" } };
  db.tables.users = [{ id: "carla", nome: "Carla", email: "carla@exemplo.com", role: "gerente" }];
});

describe("gravar atividades", () => {
  it("avisa quando nada mudou no banco (excluída em outro aparelho ou sem acesso)", async () => {
    db.tables.atividades = [];
    await expect(setTasksCompleted(["x"], true)).rejects.toThrow("Nada mudou");
    await expect(updateTask("x", { titulo: "Novo" })).rejects.toThrow("Nada mudou");
    await expect(deleteTasks(["x"])).rejects.toThrow("Nada foi excluído");
  });

  it("diz quantas saíram: a que o banco não deixa excluir fica sem dar erro", async () => {
    db.tables.atividades = [{ id: "a" }, { id: "b" }];
    expect(await deleteTasks(["a", "b", "a-que-o-gestor-criou"])).toBe(2);
  });

  it("se a mudança de dia falha no meio, as que já mudaram voltam para a data delas", async () => {
    db.tables.atividades = Array.from({ length: 150 }, (_, i) => ({ id: `t${i}`, data: i % 2 ? "2026-12-01" : "2026-12-02" }));
    const antes = db.tables.atividades.map((r) => ({ id: String(r.id), data: String(r.data) }));
    // Cai a conexão só no segundo lote.
    const from = db.from;
    let n = 0;
    db.from = (t: string) => {
      db.offline = ++n === 2;
      return from(t);
    };
    // O banco de mentira lê "offline" ao executar: cada lote espera o anterior.
    await expect(moveTasks(antes, "2026-12-27")).rejects.toThrow("reagendar");
    db.from = from;
    expect(db.tables.atividades.map((r) => ({ id: r.id, data: r.data }))).toEqual(antes);
  });
});

describe("criar para a equipe", () => {
  const input = { title: " Contar o estoque ", date: "2026-12-28", time: "9:00", priority: "alta" as const, repeat: "weekly" as const };
  const owners = () => [...new Set(db.tables.atividades.map((r) => r.user_id))];

  it("sem escolher ninguém, vai só para a minha agenda", async () => {
    await createTasks({ ...input, repeat: "none" });
    expect(db.tables.atividades).toMatchObject([{ user_id: "carla", titulo: "Contar o estoque", data: "2026-12-28", hora: "09:00", completed: false }]);
  });

  it("cada pessoa escolhida recebe a sua, em todas as datas, numa gravação só", async () => {
    const rows = await createTasks({ ...input, who: { self: false, ids: ["ana", "beto"] } });
    expect(owners()).toEqual(["ana", "beto"]);
    expect(db.inserts).toHaveLength(1);
    const datesOf = (id: string) => rows.filter((r) => r.user_id === id).map((r) => r.data);
    expect(datesOf("ana")).toEqual(datesOf("beto"));
    expect(datesOf("ana").length).toBeGreaterThan(1);
    // Quem criou é o banco que registra: a tela não diz.
    expect(Object.keys(db.inserts[0][0])).not.toContain("criado_por");
  });

  it("com \"Eu\" marcado também, entra na minha", async () => {
    await createTasks({ ...input, repeat: "none", who: { self: true, ids: ["ana", "ana"] } });
    expect(db.tables.atividades.map((r) => r.user_id)).toEqual(["carla", "ana"]);
  });

  it("com muita gente, as de cada pessoa ficam na mesma gravação: um aviso só para ela", async () => {
    const ids = Array.from({ length: 60 }, (_, i) => `p${i}`);
    await createTasks({ ...input, repeat: "weekdays", who: { self: false, ids } });
    expect(db.inserts.length).toBeGreaterThan(1);
    for (const part of db.inserts) expect(part.length).toBeLessThanOrEqual(500);
    for (const id of ids) expect(db.inserts.filter((part) => part.some((r) => r.user_id === id))).toHaveLength(1);
  });

  it("se o banco recusa alguém no meio, ninguém fica com a atividade", async () => {
    const ids = Array.from({ length: 60 }, (_, i) => `p${i}`);
    db.refuses = (_t, r) => r.user_id === "p59";
    await expect(createTasks({ ...input, repeat: "weekdays", who: { self: false, ids } })).rejects.toThrow("Só o gestor cria");
    expect(db.tables.atividades).toEqual([]);
  });

  it("repetir na agenda da pessoa olha o que ELA já tem e grava na dela", async () => {
    db.tables.atividades = [
      { id: "1", user_id: "ana", data: "2026-12-29", hora: "09:00", titulo: "Contar o estoque" },
      { id: "2", user_id: "carla", data: "2026-12-30", hora: "09:00", titulo: "Contar o estoque" },
    ];
    const rows = await repeatTask({ title: "Contar o estoque", time: "09:00", priority: "media" }, ["2026-12-29", "2026-12-30"], "ana");
    expect(rows).toMatchObject([{ user_id: "ana", data: "2026-12-30" }]);
  });

  it("quando o banco recusa, diz o motivo certo", async () => {
    db.refuses = () => true;
    const forAna = { ...input, who: { self: false, ids: ["ana"] } };
    await expect(createTasks(input)).rejects.toThrow("Não foi possível salvar a atividade.");
    await expect(createTasks(forAna)).rejects.toThrow("Só o gestor cria na agenda da pessoa.");
    db.missing.add("atividades.criado_por");
    await expect(createTasks(forAna)).rejects.toThrow("falta atualizar o banco de dados");
  });

  // Fica por último: depois da primeira recusa, a tela não pede mais essa coluna.
  it("sem a coluna de quem criou, as atividades continuam aparecendo", async () => {
    db.missing.add("atividades.criado_por");
    db.tables.atividades = [{ id: "1", user_id: "ana", data: "2026-12-28", titulo: "Contar o estoque" }];
    expect(await fetchTasks({ userIds: ["ana"] })).toHaveLength(1);
    db.calls = [];
    expect(await fetchTasks({ userIds: ["ana"] })).toHaveLength(1);
    expect(db.calls).toEqual(["select atividades"]);
  });
});
