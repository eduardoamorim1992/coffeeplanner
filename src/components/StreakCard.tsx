import { useEffect, useState } from "react";
import { countCompleted, loadStreak } from "@/lib/streak";
import { onTasksChanged } from "@/lib/taskEvents";
import {
  Flame,
  Trophy,
  Medal,
  Star,
  Award,
  Crown,
  Zap,
} from "lucide-react";

interface Props {
  userId: string;
}

export function StreakCard({ userId, compact = false }: Props & { compact?: boolean }) {
  const [streak, setStreak] = useState(0);
  const [total, setTotal] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [version, setVersion] = useState(0);

  // Concluir, criar ou excluir tarefa em qualquer tela atualiza os números.
  useEffect(() => {
    let t: number | undefined;
    const off = onTasksChanged(() => {
      window.clearTimeout(t);
      t = window.setTimeout(() => setVersion((v) => v + 1), 400);
    });
    return () => {
      off();
      window.clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([countCompleted(userId), loadStreak(userId)])
      .then(([count, days]) => {
        if (!active) return;
        setTotal(count);
        setStreak(days);
        setLoaded(true);
      })
      .catch((e: unknown) => console.error("StreakCard:", e));
    return () => {
      active = false;
    };
  }, [userId, version]);

  const achievements = [
    { id: "first", label: "Primeira atividade concluída", icon: Star, ok: total >= 1 },
    { id: "ten", label: "10 atividades concluídas", icon: Medal, ok: total >= 10 },
    { id: "fifty", label: "50 atividades concluídas", icon: Award, ok: total >= 50 },
    { id: "hundred", label: "100 atividades concluídas", icon: Trophy, ok: total >= 100 },
    { id: "s3", label: "3 dias seguidos", icon: Flame, ok: streak >= 3 },
    { id: "s7", label: "7 dias seguidos", icon: Zap, ok: streak >= 7 },
    { id: "s30", label: "30 dias seguidos", icon: Crown, ok: streak >= 30 },
  ];

  if (!loaded) return null;

  if (compact) {
    const unlocked = achievements.filter((a) => a.ok).length;
    return (
      <span
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
        title={`${unlocked} de ${achievements.length} conquistas. Fim de semana e feriado não quebram a sequência.`}
      >
        <Flame className={`h-3.5 w-3.5 ${streak > 0 ? "text-warning-ink" : ""}`} aria-hidden />
        <span>
          <span className="font-medium tabular-nums text-foreground">{streak}</span> dia{streak === 1 ? "" : "s"} seguido{streak === 1 ? "" : "s"}
        </span>
        <span aria-hidden>·</span>
        <span>
          <span className="font-medium tabular-nums text-foreground">{total.toLocaleString("pt-BR")}</span> concluída{total === 1 ? "" : "s"}
        </span>
      </span>
    );
  }

  return (
    <div className="glass-card flex flex-wrap items-center gap-x-4 gap-y-2 p-3">
      <div className="flex items-center gap-2">
        <div
          className={`flex h-9 w-9 items-center justify-center rounded-full ${
            streak > 0
              ? "bg-warning/15 text-warning-ink"
              : "bg-muted text-muted-foreground"
          }`}
        >
          <Flame className="h-5 w-5" aria-hidden />
        </div>
        <div className="leading-tight">
          <p className="text-lg font-bold tabular-nums">{streak}</p>
          <p className="text-[11px] text-muted-foreground">
            dia{streak === 1 ? "" : "s"} seguido{streak === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <div className="hidden h-8 w-px bg-border sm:block" />

      <div className="leading-tight">
        <p className="text-lg font-bold tabular-nums">{total.toLocaleString("pt-BR")}</p>
        <p className="text-[11px] text-muted-foreground">atividades concluídas</p>
      </div>

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] text-muted-foreground tabular-nums">
          Conquistas {achievements.filter((a) => a.ok).length}/{achievements.length}
        </span>
        {achievements.map((a) => {
          const Icon = a.icon;
          const label = a.ok ? `Conquistado: ${a.label}` : `A conquistar: ${a.label}`;
          return (
            <div
              key={a.id}
              title={label}
              aria-label={label}
              role="img"
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                a.ok
                  ? "bg-primary/15 text-primary"
                  : "bg-muted/60 text-muted-foreground/40"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </div>
          );
        })}
      </div>
    </div>
  );
}
