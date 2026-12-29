import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/lib/supabase", () => ({ supabase: { auth: { onAuthStateChange: vi.fn() } } }));

import { WeekCard } from "./WeekCard";
import { MiniDayTaskList } from "./MiniDayTaskList";
import type { CalendarTask } from "@/lib/calendarDayTasks";
import { setDirectory } from "@/lib/teamDirectory";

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

describe("o que dá para fazer na agenda", () => {
  const card = (canAdd: boolean, onAddTask = async () => true, task = tasks[0]) => (
    <WeekCard
      day={{ date: DAY, displayDate: "21/12/2026", dayName: "segunda-feira", tasks: [task] }}
      isToday={false}
      canAdd={canAdd}
      onToggleTask={noop}
      onDeleteTask={noop}
      onAddTask={onAddTask}
      onReplicateTask={noop}
      onEditTask={noop}
    />
  );

  it("quem edita mas não cria (o admin) não vê \"Adicionar\" nem \"Repetir\"", () => {
    render(card(false));
    expect(screen.queryByPlaceholderText("Adicionar")).toBeNull();
    expect(screen.queryByTitle("Repetir em outros dias")).toBeNull();
    expect(screen.getByTitle("Editar atividade")).toBeInTheDocument();
  });

  it("a que o gestor criou diz quem foi, e quem recebeu conclui e edita, mas não exclui", () => {
    const given: CalendarTask = { ...tasks[0], user_id: "ana", criado_por: "carla" };
    const people = [{ id: "carla", nome: "Carla", role: "gerente", pending: false }];
    const ana = { id: "ana", nome: "Ana", role: "analista" };
    setDirectory({ me: ana, people, isAdmin: false, isManager: false, monitoredIds: [], lockedIds: ["ana"] });
    const { unmount } = render(card(true, undefined, given));
    expect(screen.getByRole("button", { name: /Minha tarefa.*Criada por Carla/ })).toBeInTheDocument();
    expect(screen.getByTitle("Editar atividade")).toBeInTheDocument();
    expect(screen.queryByTitle("Excluir atividade")).toBeNull();
    unmount();

    setDirectory({ me: people[0], people, isAdmin: false, isManager: true, monitoredIds: ["ana"], lockedIds: [] });
    render(card(true, undefined, given));
    expect(screen.getByText("Criada por você")).toBeInTheDocument();
    expect(screen.getByTitle("Excluir atividade")).toBeInTheDocument();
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
