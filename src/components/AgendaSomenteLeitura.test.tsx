import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));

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
        onToggleTask={noop}
        onDeleteTask={noop}
        onAddTask={async () => true}
        onReplicateTask={noop}
        onEditTask={noop}
      />,
    );
    expect(screen.getByText("Tarefa compartilhada").closest("button")).toBeNull();
    expect(screen.getByText("Minha tarefa").closest("button")).not.toBeNull();
    expect(screen.getAllByTitle("Editar atividade")).toHaveLength(1);
    expect(screen.getAllByTitle("Repetir em outros dias")).toHaveLength(1);
    expect(screen.getAllByTitle("Excluir atividade")).toHaveLength(1);
  });

  it("dia: a tarefa compartilhada aparece, mas não dá para marcar", () => {
    render(<MiniDayTaskList isoDate={DAY} today={DAY} calendarData={{ [DAY]: tasks }} setCalendarData={noop} onOpenWeek={noop} />);
    expect(screen.getByText("Tarefa compartilhada").closest("button")).toBeNull();
    expect(screen.getByText("Minha tarefa").closest("button")).not.toBeNull();
    expect(screen.getAllByTitle("Editar atividade")).toHaveLength(1);
  });
});

describe("agenda de um colaborador, vista pelo gestor", () => {
  const card = (canAdd: boolean, onAddTask = async () => true) => (
    <WeekCard
      day={{ date: DAY, displayDate: "21/12/2026", dayName: "segunda-feira", tasks: [tasks[0]] }}
      isToday={false}
      canAdd={canAdd}
      onToggleTask={noop}
      onDeleteTask={noop}
      onAddTask={onAddTask}
      onReplicateTask={noop}
      onEditTask={noop}
    />
  );

  it("não oferece criar nem repetir: iria parar na agenda do gestor", () => {
    render(card(false));
    expect(screen.queryByPlaceholderText("Adicionar")).toBeNull();
    expect(screen.queryByTitle("Repetir em outros dias")).toBeNull();
    expect(screen.getByTitle("Editar atividade")).toBeInTheDocument();
  });

  it("na própria agenda, o texto só some do campo quando salvou", async () => {
    const add = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(card(true, add));
    const field = screen.getByPlaceholderText("Adicionar");
    fireEvent.change(field, { target: { value: "Ligar para o banco" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar atividade" }));
    await waitFor(() => expect(add).toHaveBeenCalledWith("Ligar para o banco"));
    expect(field).toHaveValue("Ligar para o banco");
    fireEvent.click(screen.getByRole("button", { name: "Salvar atividade" }));
    await waitFor(() => expect(field).toHaveValue(""));
  });
});
