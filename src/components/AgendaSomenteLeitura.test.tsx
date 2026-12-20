import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { WeekCard } from "./WeekCard";
import { MiniDayTaskList } from "./MiniDayTaskList";
import type { CalendarTask } from "@/lib/calendarDayTasks";

const DAY = "2026-12-21";
const tasks: CalendarTask[] = [
  { id: "1", title: "Minha tarefa", time: "09:00", completed: false, priority: "media" },
  { id: "2", title: "Tarefa compartilhada", time: "10:00", completed: false, priority: "alta", readOnly: true },
];

const noop = () => {};

describe("agenda com tarefas que são só para ver", () => {
  it("semana: a tarefa compartilhada não tem concluir, editar, replicar nem excluir", () => {
    render(
      <WeekCard
        day={{ date: DAY, displayDate: "21/12", dayName: "Segunda", tasks }}
        isToday={false}
        index={0}
        onToggleTask={noop}
        onDeleteTask={noop}
        onAddTask={noop}
        onReplicateTask={noop}
        onEditTask={noop}
      />,
    );
    expect(screen.getByText("Tarefa compartilhada").closest("button")).toBeNull();
    expect(screen.getByText("Minha tarefa").closest("button")).not.toBeNull();
    expect(screen.getAllByTitle("Editar atividade")).toHaveLength(1);
    expect(screen.getAllByTitle("Replicar nos dias da semana escolhidos")).toHaveLength(1);
    expect(screen.getAllByTitle("Excluir atividade")).toHaveLength(1);
  });

  it("dia: a tarefa compartilhada aparece, mas não dá para marcar", () => {
    render(<MiniDayTaskList isoDate={DAY} calendarData={{ [DAY]: tasks }} setCalendarData={noop} onOpenWeek={noop} />);
    expect(screen.getByText("Tarefa compartilhada").closest("button")).toBeNull();
    expect(screen.getByText("Minha tarefa").closest("button")).not.toBeNull();
  });
});
