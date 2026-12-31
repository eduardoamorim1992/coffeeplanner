import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ inserted: [] as Record<string, unknown>[][], deleted: [] as string[], failAt: 0 }));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    auth: {
      onAuthStateChange: vi.fn(),
      getUser: async () => ({ data: { user: { id: "auth", email: "ana@exemplo.com" } } }),
    },
    from: () => {
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { id: "eu", nome: "Ana" }, error: null }),
        insert: (rows: Record<string, unknown>[]) => {
          db.inserted.push(rows);
          const fail = db.failAt === db.inserted.length;
          return {
            select: async () =>
              fail
                ? { data: null, error: { message: "x" } }
                : { data: rows.map((r, i) => ({ ...r, id: `${db.inserted.length}-${i}` })), error: null },
          };
        },
        delete: () => ({
          in: (_c: string, ids: string[]) => ({
            select: async () => {
              db.deleted.push(...ids);
              return { data: ids.map((id) => ({ id })), error: null };
            },
          }),
        }),
      };
      return q;
    },
  },
}));

import { ROUTINE_TEMPLATES, createRoutine, insertRows, parseRoutine, planMonthCopy, repeatDates, repeatWindow } from "./routine";

// 23/12/2026 é quarta-feira; 25/12 e 01/01 são feriados numa sexta.
const TODAY = "2026-12-23";
const row = (data: string, titulo: string, hora: string | null = null) => ({ data, titulo, hora, prioridade: "media" as const });

beforeEach(() => {
  db.inserted = [];
  db.deleted = [];
  db.failAt = 0;
});

describe("escrever a rotina", () => {
  it("entende o horário no começo da linha, do jeito que as pessoas escrevem", () => {
    expect(parseRoutine("08:00 Abrir o caixa\n9h Reunião\n14h30 - Ligar para clientes\nConferir pedidos")).toEqual([
      { title: "Abrir o caixa", time: "08:00" },
      { title: "Reunião", time: "09:00" },
      { title: "Ligar para clientes", time: "14:30" },
      { title: "Conferir pedidos", time: null },
    ]);
  });

  it("ignora linha vazia, marcador e repetida; número que não é hora fica no nome", () => {
    expect(parseRoutine("\n- Limpar balcão\n• Limpar balcão\n5 ligações\n25:00 Teste\n10 h")).toEqual([
      { title: "Limpar balcão", time: null },
      { title: "5 ligações", time: null },
      { title: "25:00 Teste", time: null },
      { title: "10 h", time: null },
    ]);
  });

  it("cria nos dias úteis das próximas 4 semanas, sem feriado", async () => {
    const created = await createRoutine([{ title: "Abrir", time: "08:00" }], true, TODAY);
    // 20 dias úteis menos o Natal e o Ano Novo.
    expect(created).toHaveLength(18);
    const days = created.map((r) => r.data);
    expect(days[0]).toBe(TODAY);
    expect(days).not.toContain("2026-12-25");
    expect(days).not.toContain("2026-12-26");
    expect(db.inserted[0][0]).toMatchObject({ user_id: "eu", hora: "08:00", titulo: "Abrir", completed: false });
  });

  it("se uma parte falha, desfaz o que já tinha criado", async () => {
    db.failAt = 2;
    const rows = Array.from({ length: 700 }, (_, i) => ({ ...row(TODAY, `t${i}`), completed: false }));
    await expect(insertRows(rows)).rejects.toThrow("Não foi possível criar");
    expect(db.deleted).toHaveLength(500);
  });
});

describe("copiar o mês", () => {
  const JAN = { year: 2027, month: 0 };
  // Dezembro de 2026: segundas 7, 14, 21 e 28; janeiro de 2027: 4, 11, 18 e 25.
  const mondays = ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"];
  const weekly = mondays.map((d) => row(d, "Fechar caixa", "18:00"));

  it("o que é de toda semana vai para todas as semanas", () => {
    expect(planMonthCopy(weekly, [], JAN, TODAY).map((r) => r.data)).toEqual([
      "2027-01-04",
      "2027-01-11",
      "2027-01-18",
      "2027-01-25",
    ]);
  });

  it("o que aconteceu uma vez vai só para a mesma semana do mês", () => {
    const out = planMonthCopy([...weekly, row("2026-12-14", "Visita do contador")], [], JAN, TODAY);
    expect(out.filter((r) => r.titulo === "Visita do contador").map((r) => r.data)).toEqual(["2027-01-11"]);
  });

  it("não copia o que vem do Outlook", () => {
    expect(planMonthCopy([row("2026-12-14", "[Outlook] Reunião")], [], JAN, TODAY)).toEqual([]);
  });

  it("quem preencheu só uma semana leva a semana para o mês inteiro", () => {
    expect(planMonthCopy([row("2026-12-14", "Fechar caixa")], [], JAN, TODAY)).toHaveLength(4);
  });

  it("5ª semana que não existe no outro mês vai para a última", () => {
    // Quintas de dezembro de 2026: 3, 10, 17, 24 e 31; janeiro de 2027 tem 4 (7, 14, 21 e 28).
    const thursdays = ["2026-12-03", "2026-12-10", "2026-12-17"].map((d) => row(d, "Rotina"));
    const out = planMonthCopy([...thursdays, row("2026-12-31", "Fechamento do mês")], [], JAN, TODAY);
    expect(out.filter((r) => r.titulo === "Fechamento do mês").map((r) => r.data)).toEqual(["2027-01-28"]);
  });

  it("pula feriado, dia que já passou e o que já existe", () => {
    const fridays = ["2026-12-04", "2026-12-11", "2026-12-18"].map((d) => row(d, "Relatório", "17:00:00"));
    const existing = [{ data: "2027-01-08", hora: "17:00:00", titulo: "Relatório" }];
    expect(planMonthCopy(fridays, existing, JAN, "2027-01-16").map((r) => r.data)).toEqual(["2027-01-22", "2027-01-29"]);
    // 1º de janeiro (sexta) é feriado.
    expect(planMonthCopy(fridays, [], JAN, TODAY).map((r) => r.data)).not.toContain("2027-01-01");
  });
});

describe("repetir uma atividade em dias da semana", () => {
  it("vai até o fim do mês ou por 4 semanas, o que for maior", () => {
    expect(repeatWindow("2027-01-01", "2026-12-20")).toEqual({ from: "2027-01-01", to: "2027-01-31" });
    expect(repeatWindow("2026-12-21", TODAY)).toEqual({ from: TODAY, to: "2027-01-19" });
  });

  it("não cria no passado, em feriado nem no dia de origem", () => {
    const out = repeatDates("2026-12-28", new Set([1, 5]), TODAY);
    expect(out).toEqual(["2027-01-04", "2027-01-08", "2027-01-11", "2027-01-15", "2027-01-18", "2027-01-22"]);
    expect(repeatDates("2026-12-21", new Set([1]), TODAY)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18"]);
  });
});

describe("parseRoutine com duração", () => {
  it("não confunde duração com horário", () => {
    expect(parseRoutine("2h de estudo\n1hora de leitura\n9h Reunião\n8h30 Abrir o caixa")).toEqual([
      { title: "2h de estudo", time: null },
      { title: "1hora de leitura", time: null },
      { title: "Reunião", time: "09:00" },
      { title: "Abrir o caixa", time: "08:30" },
    ]);
  });
});

it("os modelos de rotina são lidos inteiros, com horário em todas as linhas", () => {
  for (const t of ROUTINE_TEMPLATES) {
    const items = parseRoutine(t.text);
    expect(items).toHaveLength(t.text.split("\n").length);
    expect(items.every((i) => i.time)).toBe(true);
  }
});
