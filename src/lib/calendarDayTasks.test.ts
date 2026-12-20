import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/lib/supabase", () => ({ supabase: { from: mocks.from } }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

import { sortDayTasks, toggleCalendarDayTask, type CalendarTask } from "./calendarDayTasks";

const t = (id: string, time: string | null): CalendarTask => ({
  id,
  title: id,
  time,
  completed: false,
  priority: "media",
});

describe("sortDayTasks", () => {
  it("ordena por horário e deixa tarefas sem horário no fim", () => {
    const sorted = sortDayTasks([t("c", null), t("b", "14:00"), t("a", "08:30")]);
    expect(sorted.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("não altera o array original", () => {
    const input = [t("b", "10:00"), t("a", "09:00")];
    sortDayTasks(input);
    expect(input.map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("toggleCalendarDayTask", () => {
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

  it("avisa e não muda a tela quando o banco não altera nada", async () => {
    mocks.select.mockResolvedValue({ data: [], error: null });
    const setData = vi.fn();
    await toggleCalendarDayTask(day, "a", { [day]: [t("a", null)] }, setData);
    expect(mocks.toastError).toHaveBeenCalledWith("Não foi possível atualizar a atividade.");
    expect(setData).not.toHaveBeenCalled();
  });

  it("marca como concluída quando o banco confirma", async () => {
    mocks.select.mockResolvedValue({ data: [{ id: "a" }], error: null });
    const setData = vi.fn();
    const data = { [day]: [t("a", null)] };
    await toggleCalendarDayTask(day, "a", data, setData);
    expect(setData).toHaveBeenCalledTimes(1);
    const updater = setData.mock.calls[0][0] as (prev: typeof data) => typeof data;
    expect(updater(data)[day][0].completed).toBe(true);
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});
