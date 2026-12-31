import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));

import { AgendaList } from "./AgendaList";
import { SETTLE_MS } from "@/hooks/useSettle";
import type { CalendarTask } from "@/lib/calendarDayTasks";

const task = (id: string, time: string | null, completed = false): CalendarTask => ({ id, title: id, time, completed, priority: "media" });

function Day({ initial }: { initial: CalendarTask[] }) {
  const [tasks, setTasks] = useState(initial);
  return (
    <AgendaList
      tasks={tasks}
      onToggle={(id) => setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)))}
      actions={() => null}
    />
  );
}

const shown = () => screen.getAllByRole("listitem").map((e) => e.textContent);
const tap = (name: string) => fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("atividades de um dia", () => {
  it("as concluídas ficam no fim, cada grupo por horário", () => {
    render(<Day initial={[task("feita", "07:00", true), task("tarde", "15:00"), task("sem hora", null), task("manhã", "09:00")]} />);
    expect(shown()).toEqual(["09:00 manhã", "15:00 tarde", "sem hora", "07:00 feita"]);
  });

  it("marca na hora, mas só desce quando a pessoa para de tocar", () => {
    render(<Day initial={[task("a", "08:00"), task("b", "09:00"), task("c", "10:00")]} />);
    tap("a");
    expect(screen.getByRole("button", { name: /a$/, pressed: true })).toBeInTheDocument();
    expect(shown()).toEqual(["08:00 a", "09:00 b", "10:00 c"]);

    // Concluindo várias em seguida, nenhuma sai de debaixo do dedo.
    wait(SETTLE_MS - 1);
    tap("b");
    wait(SETTLE_MS - 1);
    fireEvent.pointerDown(screen.getByRole("list"));
    wait(SETTLE_MS - 1);
    expect(shown()).toEqual(["08:00 a", "09:00 b", "10:00 c"]);
    wait(1);
    expect(shown()).toEqual(["10:00 c", "08:00 a", "09:00 b"]);
  });

  it("reaberta, volta para o lugar dela", () => {
    render(<Day initial={[task("a", "08:00", true), task("b", "09:00")]} />);
    expect(shown()).toEqual(["09:00 b", "08:00 a"]);
    tap("a");
    wait(SETTLE_MS);
    expect(shown()).toEqual(["08:00 a", "09:00 b"]);
  });

  it("tocar por engano e desfazer logo não tira a atividade do lugar", () => {
    render(<Day initial={[task("a", "08:00"), task("b", "09:00")]} />);
    tap("a");
    tap("a");
    wait(SETTLE_MS);
    expect(shown()).toEqual(["08:00 a", "09:00 b"]);
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
  });
});
