import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({
  supabase: { auth: { onAuthStateChange: vi.fn() } },
}));

import {
  addDaysIso,
  buildRecurringDates,
  cleanTitle,
  compareByDateTime,
  endOfMonthIso,
  fetchAllPages,
  filterTasks,
  formatDateBR,
  isOverdue,
  normalizePriority,
  normalizeTime,
  fixDate,
  periodRange,
  relativeDayLabel,
  startOfWeekIso,
  summarizeTasks,
  taskStatus,
  toCsv,
  weekDayBars,
  matchTasks,
} from "./tasks";

const TODAY = "2026-12-19"; // sábado

describe("datas", () => {
  it("soma dias atravessando mês e ano", () => {
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("começa a semana na segunda-feira", () => {
    expect(startOfWeekIso(TODAY)).toBe("2026-12-14");
    expect(startOfWeekIso("2026-12-14")).toBe("2026-12-14");
    expect(startOfWeekIso("2026-12-20")).toBe("2026-12-14"); // domingo
  });

  it("acha o último dia do mês", () => {
    expect(endOfMonthIso("2028-02-10")).toBe("2028-02-29");
    expect(endOfMonthIso("2026-04-01")).toBe("2026-04-30");
  });

  it("formata no padrão brasileiro", () => {
    expect(formatDateBR("2026-12-19")).toBe("19/12/2026");
  });

  it("usa Hoje, Amanhã e Ontem", () => {
    expect(relativeDayLabel(TODAY, TODAY)).toBe("Hoje");
    expect(relativeDayLabel("2026-12-20", TODAY)).toBe("Amanhã");
    expect(relativeDayLabel("2026-12-18", TODAY)).toBe("Ontem");
    expect(relativeDayLabel("2026-12-25", TODAY)).not.toMatch(/Hoje|Amanhã|Ontem/);
  });
});

describe("repetição", () => {
  it("diária gera 14 dias seguidos", () => {
    const d = buildRecurringDates("2026-12-30", "daily");
    expect(d).toHaveLength(14);
    expect(d[0]).toBe("2026-12-30");
    expect(d[2]).toBe("2027-01-01");
  });

  it("semanal gera 8 semanas", () => {
    const d = buildRecurringDates(TODAY, "weekly");
    expect(d).toHaveLength(8);
    expect(d[1]).toBe("2026-12-26");
  });

  it("mensal no dia 31 cai no último dia dos meses curtos", () => {
    expect(buildRecurringDates("2027-01-31", "monthly")).toEqual([
      "2027-01-31",
      "2027-02-28",
      "2027-03-31",
      "2027-04-30",
      "2027-05-31",
      "2027-06-30",
    ]);
  });

  it("sem repetição devolve só a data", () => {
    expect(buildRecurringDates(TODAY, "none")).toEqual([TODAY]);
  });

  it("dias úteis: 4 semanas sem fim de semana nem feriado nacional", () => {
    const d = buildRecurringDates("2026-12-23", "weekdays");
    expect(d).toHaveLength(18);
    expect(d.slice(0, 4)).toEqual(["2026-12-23", "2026-12-24", "2026-12-28", "2026-12-29"]);
    // Começando num sábado, a primeira é a segunda-feira.
    expect(buildRecurringDates("2026-12-26", "weekdays")[0]).toBe("2026-12-28");
  });
});

describe("regras", () => {
  it("normaliza prioridade e horário", () => {
    expect(normalizePriority("Alta")).toBe("alta");
    expect(normalizePriority(null)).toBe("media");
    expect(normalizeTime("08:30:00")).toBe("08:30");
    expect(normalizeTime("8:05")).toBe("08:05");
    expect(normalizeTime("25:00")).toBeNull();
    expect(normalizeTime("")).toBeNull();
  });

  it("marca atrasada só o que está pendente antes de hoje", () => {
    expect(isOverdue({ data: "2026-12-18", completed: false }, TODAY)).toBe(true);
    expect(isOverdue({ data: "2026-12-18", completed: true }, TODAY)).toBe(false);
    expect(isOverdue({ data: TODAY, completed: false }, TODAY)).toBe(false);
    expect(taskStatus({ data: "2026-12-01", completed: false }, TODAY)).toBe("atrasada");
    expect(taskStatus({ data: TODAY, completed: true }, TODAY)).toBe("concluida");
  });

  it("resume total, concluídas, atrasadas e taxa", () => {
    const s = summarizeTasks(
      [
        { data: "2026-12-10", completed: true },
        { data: "2026-12-11", completed: false },
        { data: TODAY, completed: false },
        { data: "2026-12-22", completed: true },
      ],
      TODAY
    );
    expect(s).toEqual({ total: 4, completed: 2, pending: 2, overdue: 1, rate: 50 });
    expect(summarizeTasks([], TODAY).rate).toBe(0);
  });

  it("ordena por data e hora, sem hora no fim do dia", () => {
    const rows = [
      { id: "c", data: TODAY, hora: null },
      { id: "b", data: TODAY, hora: "14:00:00" },
      { id: "a", data: TODAY, hora: "08:00" },
      { id: "z", data: "2026-12-18", hora: "23:00" },
    ];
    expect([...rows].sort(compareByDateTime).map((r) => r.id)).toEqual(["z", "a", "b", "c"]);
  });

  it("filtra por situação, prioridade e busca sem acento", () => {
    const rows = [
      { data: "2026-12-18", completed: false, titulo: "Reunião de orçamento", prioridade: "alta" },
      { data: TODAY, completed: true, titulo: "Relatório", prioridade: "media" },
      { data: "2026-12-21", completed: false, titulo: "Visita técnica", prioridade: "baixa" },
    ];
    const all = { status: "todas", prioridade: "todas", q: "" } as const;
    expect(filterTasks(rows, { ...all, status: "atrasadas" }, TODAY)).toHaveLength(1);
    expect(filterTasks(rows, { ...all, status: "concluidas" }, TODAY)[0].titulo).toBe("Relatório");
    expect(filterTasks(rows, { ...all, prioridade: "baixa" }, TODAY)[0].titulo).toBe("Visita técnica");
    expect(filterTasks(rows, { ...all, q: "reuniao ORCAMENTO" }, TODAY)).toHaveLength(1);
  });

  it("tira o prefixo de importação do título", () => {
    expect(cleanTitle("[Outlook] Reunião")).toBe("Reunião");
    expect(cleanTitle(null)).toBe("");
  });
});

describe("períodos", () => {
  it("semana vai de segunda a domingo", () => {
    expect(periodRange("semana", TODAY)).toEqual({ from: "2026-12-14", to: "2026-12-20", onlyPending: false });
  });

  it("atrasadas termina ontem e só traz pendentes", () => {
    const r = periodRange("atrasadas", TODAY);
    expect(r.from).toBe("2026-09-20");
    expect(r.to).toBe("2026-12-18");
    expect(r.onlyPending).toBe(true);
  });

  it("ano com dois dígitos vira 20xx; ano impossível não vale", () => {
    expect(fixDate("0027-01-05")).toBe("2027-01-05");
    expect(fixDate("2026-12-19")).toBe("2026-12-19");
    expect(fixDate("0202-01-05")).toBeNull();
    expect(fixDate("")).toBeNull();
  });

  it("personalizado corrige fim antes do início", () => {
    expect(periodRange("personalizado", TODAY, { from: "2026-12-10", to: "2026-12-01" })).toEqual({
      from: "2026-12-10",
      to: "2026-12-10",
      onlyPending: false,
    });
  });
});

describe("CSV", () => {
  it("usa ponto e vírgula e escapa aspas, quebras e separador", () => {
    const csv = toCsv(["Atividade", "Obs"], [["Reunião; diretoria", 'Disse "ok"'], ["Linha\nnova", null]]);
    expect(csv).toBe('Atividade;Obs\r\n"Reunião; diretoria";"Disse ""ok"""\r\n"Linha\nnova";');
  });
});

describe("fetchAllPages", () => {
  const linhas = (n: number) => Array.from({ length: n }, (_, i) => i);

  it("continua buscando enquanto a página vem cheia (o banco para em 1000)", async () => {
    const todas = linhas(2345);
    const pedidos: [number, number][] = [];
    const out = await fetchAllPages<number>(async (from, to) => {
      pedidos.push([from, to]);
      return { data: todas.slice(from, to + 1), error: null };
    });
    expect(out).toHaveLength(2345);
    expect(out[2344]).toBe(2344);
    expect(pedidos).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("com exatamente 1000 linhas confere a página seguinte, que vem vazia", async () => {
    const todas = linhas(1000);
    let chamadas = 0;
    const out = await fetchAllPages<number>(async (from, to) => {
      chamadas++;
      return { data: todas.slice(from, to + 1), error: null };
    });
    expect(out).toHaveLength(1000);
    expect(chamadas).toBe(2);
  });

  it("repassa o erro do banco", async () => {
    const erro = { message: "falhou" };
    await expect(fetchAllPages<number>(async () => ({ data: null, error: erro }))).rejects.toBe(erro);
  });
});

describe("weekDayBars", () => {
  const t = (data: string, completed: boolean) => ({ data, completed });

  it("dia com tudo concluído fica cheio, mesmo com menos tarefas que outro dia", () => {
    const rows = [
      ...Array.from({ length: 8 }, () => t("2026-12-21", true)),
      t("2026-12-22", true),
      t("2026-12-22", true),
      t("2026-12-22", true),
    ];
    const bars = weekDayBars(rows, "2026-12-21");
    expect(bars).toHaveLength(7);
    expect(bars[0]).toEqual({ iso: "2026-12-21", total: 8, done: 8, pct: 100 });
    expect(bars[1]).toEqual({ iso: "2026-12-22", total: 3, done: 3, pct: 100 });
  });

  it("mostra a parte concluída de cada dia; dia sem tarefa fica vazio", () => {
    const rows = [t("2026-12-23", true), t("2026-12-23", false), t("2026-12-23", false), t("2026-12-30", true)];
    const bars = weekDayBars(rows, "2026-12-21");
    expect(bars[2]).toEqual({ iso: "2026-12-23", total: 3, done: 1, pct: 33 });
    expect(bars[6]).toEqual({ iso: "2026-12-27", total: 0, done: 0, pct: 0 });
    expect(bars.some((b) => b.iso === "2026-12-30")).toBe(false);
  });
});

describe("matchTasks (busca do Ctrl+K)", () => {
  const row = (id: string, titulo: string, data: string) =>
    ({ id, user_id: "u1", titulo, data, hora: null, prioridade: "media", completed: false }) as never;
  const rows = [
    row("a", "Fechar o caixa", "2026-12-01"),
    row("b", "Fechar o caixa", "2026-12-24"),
    row("c", "[Outlook] Fechar o caixa", "2026-12-20"),
    row("d", "Reunião de fechamento", "2027-01-10"),
    row("e", "Comprar café", "2026-12-23"),
  ];

  it("mostra uma vez cada atividade repetida, na data mais perto de hoje", () => {
    expect(matchTasks(rows, "fecha", "2026-12-23").map((r) => r.id)).toEqual(["b", "d"]);
  });

  it("ignora acentos e espera duas letras", () => {
    expect(matchTasks(rows, "cafe", "2026-12-23").map((r) => r.id)).toEqual(["e"]);
    expect(matchTasks(rows, "c", "2026-12-23")).toEqual([]);
  });
});
