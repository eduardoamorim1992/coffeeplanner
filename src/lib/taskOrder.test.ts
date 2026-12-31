import { describe, expect, it } from "vitest";
import { compareTasks } from "./taskOrder";

const HOJE = "2026-12-23";
const AMANHA = "2026-12-24";
const row = (id: string, data: string, hora: string | null, completed = false) => ({ id, data, hora, completed });
const order = (rows: ReturnType<typeof row>[], dir?: 1 | -1) => [...rows].sort((a, b) => compareTasks(a, b, dir)).map((r) => r.id);

describe("ordem das atividades", () => {
  const manha = row("manhã", HOJE, "08:00:00");
  const tarde = row("tarde", HOJE, "14:00:00");
  const semHora = row("sem hora", HOJE, null);

  it("pendentes em cima e concluídas no fim, cada grupo por horário", () => {
    const feita = row("feita cedo", HOJE, "07:00", true);
    const feitaDepois = row("feita depois", HOJE, "18:00", true);
    expect(order([feitaDepois, semHora, feita, tarde, manha])).toEqual(["manhã", "tarde", "sem hora", "feita cedo", "feita depois"]);
  });

  it("ao concluir, desce; ao reabrir, volta para o lugar dela", () => {
    const list = [manha, tarde, semHora];
    expect(order(list)).toEqual(["manhã", "tarde", "sem hora"]);
    const done = list.map((r) => (r.id === "manhã" ? { ...r, completed: true } : r));
    expect(order(done)).toEqual(["tarde", "sem hora", "manhã"]);
    expect(order(done.map((r) => ({ ...r, completed: false })))).toEqual(["manhã", "tarde", "sem hora"]);
  });

  it("com vários dias, a concluída desce só até o fim do dia dela", () => {
    const rows = [row("amanhã", AMANHA, "08:00"), row("hoje feita", HOJE, "08:00", true), row("hoje", HOJE, "20:00")];
    expect(order(rows)).toEqual(["hoje", "hoje feita", "amanhã"]);
  });

  it("do dia mais novo para o mais antigo, as pendentes continuam em cima em cada dia", () => {
    const rows = [
      row("hoje cedo", HOJE, "08:00"),
      row("hoje tarde", HOJE, "20:00"),
      row("hoje feita", HOJE, "12:00", true),
      row("amanhã feita", AMANHA, "08:00", true),
      row("amanhã", AMANHA, "09:00"),
    ];
    expect(order(rows, -1)).toEqual(["amanhã", "amanhã feita", "hoje tarde", "hoje cedo", "hoje feita"]);
  });

  it("mesmo horário escrito de outro jeito não muda a ordem em que vieram", () => {
    expect(order([row("b", HOJE, "8:00"), row("a", HOJE, "08:00:00")])).toEqual(["b", "a"]);
  });
});
