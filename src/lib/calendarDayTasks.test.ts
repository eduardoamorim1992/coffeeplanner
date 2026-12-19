import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { sortDayTasks, type CalendarTask } from "./calendarDayTasks";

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
