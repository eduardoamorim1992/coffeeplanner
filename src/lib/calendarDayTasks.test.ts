import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({ supabase: { from: mocks.from } }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

import { describeDay, groupByDay, sortDayTasks, summarizeDay, toggleCalendarDayTask, type CalendarTask } from "./calendarDayTasks";

const t = (id: string, time: string | null): CalendarTask => ({
  id,
  title: id,
  time,
  completed: false,
  priority: "media",
});

describe("sortDayTasks", () => {
  it("ordena por horário e deixa atividades sem horário no fim", () => {
    const sorted = sortDayTasks([t("c", null), t("b", "14:00"), t("a", "08:30")]);
    expect(sorted.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("as concluídas vão para o fim, também por horário", () => {
    const done = (id: string, time: string | null) => ({ ...t(id, time), completed: true });
    const sorted = sortDayTasks([done("d", "09:00"), t("b", "14:00"), done("c", "08:00"), done("e", null), t("a", null)]);
    expect(sorted.map((x) => x.id)).toEqual(["b", "a", "c", "d", "e"]);
  });

  it("não altera o array original", () => {
    const input = [t("b", "10:00"), t("a", "09:00")];
    sortDayTasks(input);
    expect(input.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("resumo do dia no calendário", () => {
  const today = "2026-12-23";
  const task = (completed: boolean, priority: CalendarTask["priority"] = "media"): CalendarTask => ({
    ...t(String(Math.random()), null),
    completed,
    priority,
  });

  it("só conta como atrasada a pendente de um dia que já passou", () => {
    const list = [task(true), task(false, "alta"), task(false)];
    expect(summarizeDay("2026-12-22", list, today)).toEqual({
      total: 3,
      done: 1,
      pending: { alta: 1, media: 1, baixa: 0 },
      late: 2,
    });
    expect(summarizeDay(today, list, today).late).toBe(0);
    expect(summarizeDay("2026-12-28", list, today).late).toBe(0);
  });

  it("descreve o dia por extenso", () => {
    expect(describeDay("2026-12-22", [task(true), task(false, "alta")], today)).toBe(
      "terça-feira, 22 de dezembro, 1 de 2 concluídas, 1 atrasada, 1 pendente de prioridade alta"
    );
    expect(describeDay(today, [], today)).toBe("Hoje, quarta-feira, 23 de dezembro, nenhuma atividade");
    expect(describeDay("2026-12-25", [], today)).toBe("sexta-feira, 25 de dezembro, feriado, Natal, nenhuma atividade");
  });

  it("agrupa por data e marca o que é só para ver", () => {
    const row = { id: "1", user_id: "u1", data: today, hora: "08:30:00", titulo: "Abrir", completed: false, prioridade: "alta" as const };
    expect(groupByDay([row])).toEqual({
      [today]: [{ id: "1", title: "Abrir", time: "08:30", completed: false, priority: "alta" }],
    });
    expect(groupByDay([row], true)[today][0].readOnly).toBe(true);
  });

  it("guarda quem criou só quando foi outra pessoa", () => {
    const row = { id: "1", user_id: "u1", data: today, hora: null, titulo: "Abrir", completed: false };
    expect(groupByDay([{ ...row, criado_por: "gestor" }])[today][0]).toMatchObject({ user_id: "u1", criado_por: "gestor" });
    expect(groupByDay([{ ...row, criado_por: "u1" }])[today][0]).not.toHaveProperty("criado_por");
  });
});

describe("toggleCalendarDayTask", () => {
  /** Guarda o estado e aplica cada mudança, como o React faria. */
  function store(initial: Record<string, CalendarTask[]>) {
    const s = { data: initial, seen: [] as boolean[] };
    const set = (next: Parameters<Parameters<typeof toggleCalendarDayTask>[3]>[0]) => {
      s.data = typeof next === "function" ? next(s.data) : next;
      s.seen.push(s.data[day][0].completed);
    };
    return { s, set };
  }

  const day = "2026-12-21";

  beforeEach(() => {
    mocks.from.mockReset();
    mocks.select.mockReset();
    mocks.toastError.mockReset();
    mocks.from.mockReturnValue({ update: () => ({ eq: () => ({ select: mocks.select }) }) });
  });

  it("não tenta alterar tarefa que é só para ver", async () => {
    const setData = vi.fn();
    await toggleCalendarDayTask(day, "a", { [day]: [{ ...t("a", null), readOnly: true }] }, setData);
    expect(mocks.from).not.toHaveBeenCalled();
    expect(setData).not.toHaveBeenCalled();
  });

  it("marca na hora e volta atrás, com aviso, quando o banco não altera nada", async () => {
    mocks.select.mockResolvedValue({ data: [], error: null });
    const { s, set } = store({ [day]: [t("a", null)] });
    await toggleCalendarDayTask(day, "a", s.data, set);
    expect(s.seen).toEqual([true, false]);
    expect(mocks.toastError).toHaveBeenCalledWith("Não foi possível atualizar a atividade.");
  });

  it("marca como concluída e fica assim quando o banco confirma", async () => {
    mocks.select.mockResolvedValue({ data: [{ id: "a" }], error: null });
    const { s, set } = store({ [day]: [t("a", null)] });
    await toggleCalendarDayTask(day, "a", s.data, set);
    expect(s.seen).toEqual([true]);
    expect(mocks.toastError).not.toHaveBeenCalled();
  });

  it("um segundo clique antes da resposta não manda outra mudança", async () => {
    let answer: (v: unknown) => void = () => {};
    mocks.select.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { s, set } = store({ [day]: [t("a", null)] });
    const first = toggleCalendarDayTask(day, "a", s.data, set);
    await toggleCalendarDayTask(day, "a", s.data, set);
    expect(mocks.from).toHaveBeenCalledTimes(1);
    answer({ data: [{ id: "a" }], error: null });
    await first;
    expect(s.data[day][0].completed).toBe(true);
  });
});
