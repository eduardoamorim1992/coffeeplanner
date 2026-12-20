import { WeekCard } from "./WeekCard";
import { getISOWeek } from "@/lib/dates";
import { ReplicateTaskDialog } from "./ReplicateTaskDialog";
import { ActionButton } from "@/components/ui/ActionButton";
import { supabase } from "@/lib/supabase";
import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  sortDayTasks,
  toggleCalendarDayTask,
  type CalendarTask,
} from "@/lib/calendarDayTasks";
import type { AtividadeRow } from "@/types/db";
import { toast } from "sonner";
import {
  createTasks,
  deleteTasks,
  emitTasksChanged,
  normalizePriority,
  todayIso,
  type TaskRepeat,
} from "@/lib/tasks";
import { confirmAction, openEditTask } from "@/lib/uiStore";
import { getPreferences } from "@/lib/preferences";

function parseLocalDate(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDateLocal(date: Date) {
  return `${date.getFullYear()}-${String(
    date.getMonth() + 1
  ).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDateBR(dateString: string) {
  const [year, month, day] = dateString.split("-");
  return `${day}/${month}/${year}`;
}


interface Props {
  calendarData: Record<string, CalendarTask[]>;
  setCalendarData: React.Dispatch<
    React.SetStateAction<Record<string, CalendarTask[]>>
  >;
  selectedDate: string;
  setSelectedDate: Dispatch<SetStateAction<string>>;
}

export function WeeklyView({
  calendarData,
  setCalendarData,
  selectedDate,
  setSelectedDate,
}: Props) {
  const [replicateTarget, setReplicateTarget] = useState<{
    task: CalendarTask;
    sourceDate: string;
  } | null>(null);

  const notifiedTasks = useRef<Set<string>>(new Set());

  async function getUserId() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const { data, error } = await supabase
      .from("users")
      .select("id")
      .eq("email", user.email)
      .single();

    if (error || !data) return null;

    return data.id;
  }

  const baseDate = parseLocalDate(selectedDate);

  const monday = new Date(baseDate);
  monday.setDate(
    baseDate.getDate() - ((baseDate.getDay() + 6) % 7)
  );

  const week: {
    date: string;
    displayDate: string;
    dayName: string;
    tasks: CalendarTask[];
  }[] = [];

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);

    const iso = formatDateLocal(d);

    week.push({
      date: iso,
      displayDate: formatDateBR(iso),
      dayName: d.toLocaleDateString("pt-BR", {
        weekday: "long",
      }),
      tasks: sortDayTasks(calendarData[iso] || []),
    });
  }

  function shiftWeek(dayDelta: number) {
    const d = parseLocalDate(selectedDate);
    d.setDate(d.getDate() + dayDelta);
    setSelectedDate(formatDateLocal(d));
  }

  async function addTask(
    dayDate: string,
    title: string,
    priority: CalendarTask["priority"],
    time: string,
    repeat: TaskRepeat = "none"
  ) {
    if (!title.trim()) return;
    try {
      const data = await createTasks({
        title,
        date: dayDate,
        time: time && time !== "--:--" ? time : null,
        priority: normalizePriority(priority),
        repeat,
      });
      setCalendarData((prev) => {
        const next = { ...prev };
        for (const r of data) {
          next[r.data] = sortDayTasks([
            ...(next[r.data] || []).filter((t) => t.id !== r.id),
            {
              id: r.id,
              title: r.titulo,
              time: r.hora ? r.hora.slice(0, 5) : null,
              completed: r.completed,
              priority: normalizePriority(r.prioridade),
            },
          ]);
        }
        return next;
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar atividade");
    }
  }

  function editTask(dayDate: string, task: CalendarTask) {
    if (task.readOnly) return;
    openEditTask({
      id: task.id,
      titulo: task.title,
      data: dayDate,
      hora: task.time ?? null,
      prioridade: task.priority,
      completed: task.completed,
    });
  }

  async function toggleTask(dayDate: string, taskId: string) {
    await toggleCalendarDayTask(
      dayDate,
      taskId,
      calendarData,
      setCalendarData
    );
  }

  async function deleteTask(dayDate: string, taskId: string) {
    const task = (calendarData[dayDate] || []).find((t) => t.id === taskId);
    if (task?.readOnly) return;
    // A confirmação pode ser desligada em Configurações → Preferências.
    if (getPreferences().confirmDelete) {
      const ok = await confirmAction({
        title: "Excluir atividade?",
        description: task ? `"${task.title}" será removida. Não dá para desfazer.` : "Não dá para desfazer.",
        confirmLabel: "Excluir",
        tone: "danger",
      });
      if (!ok) return;
    }

    try {
      await deleteTasks([taskId]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível excluir.");
      return;
    }
    toast.success("Atividade excluída");

    setCalendarData((prev) => ({
      ...prev,
      [dayDate]: (prev[dayDate] || []).filter(
        (t) => t.id !== taskId
      ),
    }));
  }

  async function replicateTask(
    task: CalendarTask,
    startDate: string,
    weekdays: Set<number>
  ) {
    const userId = await getUserId();
    if (!userId || weekdays.size === 0) return;

    const start = parseLocalDate(startDate);
    const month = start.getMonth();
    const year = start.getFullYear();

    const monthStart = formatDateLocal(new Date(year, month, 1));
    const monthEnd = formatDateLocal(new Date(year, month + 1, 0));

    const { data: existingRows } = await supabase
      .from("atividades")
      .select("data, hora, titulo, prioridade")
      .eq("user_id", userId)
      .gte("data", monthStart)
      .lte("data", monthEnd);

    const makeKey = (
      iso: string,
      hora: string | null,
      titulo: string,
      prioridade: string
    ) => `${iso}|${hora || ""}|${titulo}|${prioridade}`;

    const existingKeys = new Set(
      (existingRows || []).map((row: Pick<AtividadeRow, "data" | "hora" | "titulo" | "prioridade">) =>
        makeKey(row.data, row.hora, row.titulo, String(row.prioridade ?? ""))
      )
    );

    const inserts: Omit<AtividadeRow, "id">[] = [];
    const insertKeys = new Set<string>();

    for (let day = 1; day <= 31; day++) {
      const date = new Date(year, month, day);
      if (date.getMonth() !== month) break;
      if (!weekdays.has(date.getDay())) continue;

      const iso = formatDateLocal(date);
      const hora = task.time || null;
      const k = makeKey(iso, hora, task.title, task.priority);

      if (iso === startDate) continue;
      if (existingKeys.has(k) || insertKeys.has(k)) continue;

      inserts.push({
        user_id: userId,
        data: iso,
        hora,
        titulo: task.title,
        prioridade: task.priority,
        completed: false,
      });

      insertKeys.add(k);
    }

    if (inserts.length === 0) {
      alert(
        "Nenhuma data nova neste mês para os dias escolhidos (tudo já existe ou só há o dia de origem)."
      );
      return;
    }

    const { data, error: insertError } = await supabase
      .from("atividades")
      .insert(inserts)
      .select();

    if (insertError) {
      console.error(insertError);
      alert("Não foi possível replicar as atividades. Tente novamente.");
      return;
    }

    const updated = { ...calendarData };

    (data as AtividadeRow[] | null)?.forEach((t) => {
      if (!updated[t.data]) updated[t.data] = [];
      updated[t.data].push({
        id: t.id,
        title: t.titulo,
        time: t.hora ? t.hora.slice(0, 5) : null,
        completed: t.completed,
        priority: (t.prioridade || "media") as CalendarTask["priority"],
      });
      updated[t.data] = sortDayTasks(updated[t.data]);
    });

    setCalendarData(updated);
    emitTasksChanged();
    toast.success(`${inserts.length} atividade${inserts.length === 1 ? "" : "s"} replicada${inserts.length === 1 ? "" : "s"}`);
  }

  return (
    <div className="w-full min-w-0 pb-2 pb-safe md:pb-2">
      {replicateTarget ? (
        <ReplicateTaskDialog
          task={replicateTarget.task}
          sourceDate={replicateTarget.sourceDate}
          week={week}
          onClose={() => setReplicateTarget(null)}
          onConfirm={(weekdays) => {
            const payload = replicateTarget;
            setReplicateTarget(null);
            if (payload) void replicateTask(payload.task, payload.sourceDate, weekdays);
          }}
        />
      ) : null}

      <div className="mb-2 flex items-center justify-between gap-2 px-0.5 sm:mb-3">
        <ActionButton
          aria-label="Semana anterior"
          onClick={() => shiftWeek(-7)}
          variant="secondary"
          className="min-w-10 px-0 sm:min-w-[44px]"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </ActionButton>

        <p className="min-w-0 flex-1 px-1 text-center text-[11px] font-semibold leading-tight text-foreground sm:text-sm">
          <span className="text-muted-foreground">
            Semana {getISOWeek(parseLocalDate(week[0].date))}:{" "}
          </span>
          <span className="tabular-nums">
            {week[0].displayDate} – {week[6].displayDate}
          </span>
        </p>

        <ActionButton
          aria-label="Próxima semana"
          onClick={() => shiftWeek(7)}
          variant="secondary"
          className="min-w-10 px-0 sm:min-w-[44px]"
        >
          <ChevronRight className="h-5 w-5" aria-hidden />
        </ActionButton>
      </div>

      <div className="grid w-full min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2 lg:grid-cols-7 lg:gap-3 [&>*]:min-w-0">
        {week.map((day, i) => (
          <WeekCard
            key={day.date}
            day={day}
            isToday={day.date === todayIso()}
            index={i}
            onToggleTask={(id) => toggleTask(day.date, id)}
            onDeleteTask={(id) => deleteTask(day.date, id)}
            onAddTask={(t, p, time, repeat) =>
              addTask(day.date, t, p, time, repeat)
            }
            onReplicateTask={(task) =>
              setReplicateTarget({ task, sourceDate: day.date })
            }
            onEditTask={(task) => editTask(day.date, task)}
          />
        ))}
      </div>
    </div>
  );
}