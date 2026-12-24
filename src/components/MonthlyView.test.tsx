import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));

import { MonthlyView } from "./MonthlyView";
import type { CalendarTask } from "@/lib/calendarDayTasks";

const task = (id: string, completed: boolean, priority: CalendarTask["priority"] = "media"): CalendarTask => ({
  id,
  title: `Atividade ${id}`,
  time: null,
  completed,
  priority,
});

const data = {
  "2026-12-21": [task("1", false, "alta"), task("2", true)],
  "2026-12-22": [task("3", true)],
};

function open(onSelectDate = vi.fn(), onMonthChange = vi.fn()) {
  render(
    <MonthlyView
      calendarData={data}
      currentMonth={11}
      currentYear={2026}
      today="2026-12-23"
      selectedDate="2026-12-22"
      onMonthChange={onMonthChange}
      onSelectDate={onSelectDate}
    />
  );
  return { onSelectDate, onMonthChange };
}

describe("calendário do mês", () => {
  it("cada dia diz a data e o que tem nele", () => {
    open();
    expect(screen.getAllByRole("button", { pressed: false }).length + 1).toBe(31);
    expect(screen.getByRole("button", { name: /21 de dezembro/ })).toHaveAccessibleName(/1 atrasada/);
    expect(screen.getByRole("button", { name: /25 de dezembro/ })).toHaveAccessibleName(/Natal/);
  });

  it("marca o dia de hoje e o escolhido", () => {
    open();
    expect(screen.getByRole("button", { current: "date" })).toHaveAccessibleName(/23 de dezembro/);
    expect(screen.getByRole("button", { pressed: true })).toHaveAccessibleName(/22 de dezembro/);
  });

  it("escolhe o dia e muda de mês", () => {
    const { onSelectDate, onMonthChange } = open();
    fireEvent.click(screen.getByRole("button", { name: /24 de dezembro/ }));
    expect(onSelectDate).toHaveBeenCalledWith("2026-12-24");
    fireEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(onMonthChange).toHaveBeenCalledWith(1);
  });
});
