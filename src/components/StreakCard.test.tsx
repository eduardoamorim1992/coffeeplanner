import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";

/** Banco falso: entende só o que o StreakCard usa (contagem e páginas por data). */
const db = vi.hoisted(() => {
  type Consulta = { head: boolean; range: [number, number] | null; ate: string | null };
  const state = {
    count: 0,
    /** Uma entrada por tarefa concluída: a data, da mais recente para a mais antiga. */
    rows: [] as string[],
    consultas: [] as Consulta[],
  };
  function from() {
    const q: Consulta = { head: false, range: null, ate: null };
    const b = {
      select(_cols: string, opts?: { head?: boolean }) {
        q.head = Boolean(opts?.head);
        return b;
      },
      eq() {
        return b;
      },
      order() {
        return b;
      },
      lte(_col: string, valor: string) {
        q.ate = valor;
        return b;
      },
      range(de: number, ate: number) {
        q.range = [de, ate];
        return b;
      },
      then(resolve: (r: unknown) => void) {
        state.consultas.push({ ...q });
        if (q.head) return resolve({ count: state.count, error: null });
        const limite = q.ate;
        const visiveis = limite ? state.rows.filter((d) => d <= limite) : state.rows;
        const [de, ate] = q.range ?? [0, 999];
        return resolve({ data: visiveis.slice(de, ate + 1).map((d) => ({ data: d })), error: null });
      },
    };
    return b;
  }
  return { state, from };
});

vi.mock("@/lib/supabase", () => ({
  supabase: { from: db.from, auth: { onAuthStateChange: vi.fn() } },
}));

import { StreakCard } from "./StreakCard";
import { loadStreak, streakRun } from "@/lib/streak";
import { emitTasksChanged } from "@/lib/taskEvents";

const HOJE = new Date(2026, 11, 22, 21, 0, 0);
const repetir = (dia: string, n: number) => Array.from({ length: n }, () => dia);
const paginasLidas = () => db.state.consultas.filter((c) => !c.head).length;

beforeEach(() => {
  db.state.count = 0;
  db.state.rows = [];
  db.state.consultas = [];
});

// 22/12/2026 é terça-feira; 19 e 20 são sábado e domingo.
describe("streakRun", () => {
  it("conta a sequência que termina hoje", () => {
    const dias = new Set(["2026-12-22", "2026-12-21", "2026-12-20", "2026-12-17"]);
    expect(streakRun(dias, HOJE)).toEqual({ length: 3, brokenAt: "2026-12-18" });
  });

  it("se hoje ainda não tem tarefa concluída, conta a partir de ontem", () => {
    expect(streakRun(new Set(["2026-12-21"]), HOJE)).toEqual({ length: 1, brokenAt: "2026-12-18" });
  });

  it("fim de semana sem tarefa não quebra nem conta", () => {
    const dias = new Set(["2026-12-22", "2026-12-21", "2026-12-18", "2026-12-17"]);
    expect(streakRun(dias, HOJE)).toEqual({ length: 4, brokenAt: "2026-12-16" });
  });

  it("feriado sem tarefa também não quebra", () => {
    // 25/12/2026 (Natal) é sexta-feira.
    const dias = new Set(["2026-12-28", "2026-12-24", "2026-12-23"]);
    expect(streakRun(dias, new Date(2026, 11, 28, 9)).length).toBe(3);
  });

  it("dia útil sem tarefa quebra", () => {
    expect(streakRun(new Set(["2026-12-18"]), HOJE)).toEqual({ length: 0, brokenAt: "2026-12-21" });
  });
});

describe("loadStreak", () => {
  it("para na primeira página quando a sequência quebra dentro dela", async () => {
    db.state.rows = [...repetir("2026-12-22", 500), ...repetir("2026-12-21", 400), ...repetir("2026-12-17", 500)];
    expect(await loadStreak("u1", HOJE)).toBe(2);
    expect(paginasLidas()).toBe(1);
  });

  it("busca a página seguinte quando a sequência chega ao fim da primeira", async () => {
    db.state.rows = [
      ...repetir("2026-12-22", 700),
      ...repetir("2026-12-21", 700),
      ...repetir("2026-12-18", 10),
      ...repetir("2026-12-16", 5),
    ];
    expect(await loadStreak("u1", HOJE)).toBe(3);
    expect(paginasLidas()).toBe(2);
  });

  it("ignora tarefas de dias futuros já concluídas", async () => {
    db.state.rows = [...repetir("2026-12-25", 2000), "2026-12-22", "2026-12-21"];
    expect(await loadStreak("u1", HOJE)).toBe(2);
    expect(db.state.consultas.find((c) => !c.head)?.ate).toBe("2026-12-22");
  });
});

describe("StreakCard", () => {
  it("mostra o total contado no banco, mesmo acima de 1000", async () => {
    db.state.count = 1234;
    render(<StreakCard userId="u1" compact />);
    expect(await screen.findByText("1.234")).toBeInTheDocument();
    expect(db.state.consultas.some((c) => c.head)).toBe(true);
  });

  it("atualiza quando uma tarefa muda em outra tela", async () => {
    db.state.count = 1000;
    render(<StreakCard userId="u1" compact />);
    expect(await screen.findByText("1.000")).toBeInTheDocument();
    db.state.count = 1001;
    act(() => emitTasksChanged());
    expect(await screen.findByText("1.001", {}, { timeout: 2000 })).toBeInTheDocument();
  });
});
