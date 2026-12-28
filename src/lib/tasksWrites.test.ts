import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("@/lib/supabase", async () => ({ supabase: (await import("@/test/fakeDb")).db }));

import { moveTasks, setTasksCompleted, updateTask } from "@/lib/tasks";

beforeEach(() => db.reset());

describe("gravar atividades", () => {
  it("avisa quando nada mudou no banco (excluída em outro aparelho ou sem acesso)", async () => {
    db.tables.atividades = [];
    await expect(setTasksCompleted(["x"], true)).rejects.toThrow("Nada mudou");
    await expect(updateTask("x", { titulo: "Novo" })).rejects.toThrow("Nada mudou");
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
