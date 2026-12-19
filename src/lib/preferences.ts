import { useSyncExternalStore } from "react";

/** Preferências do usuário neste dispositivo (localStorage). */
export type Preferences = {
  /** Tela que abre depois do login. */
  home: "inicio" | "agenda" | "tarefas" | "dashboard";
  /** Visualização padrão do calendário. */
  calendarView: "month" | "week";
  /** Pedir confirmação antes de excluir atividades. */
  confirmDelete: boolean;
};

const KEY = "prefs:v1";
const DEFAULTS: Preferences = { home: "inicio", calendarView: "month", confirmDelete: true };
const listeners = new Set<() => void>();

function read(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}") as Partial<Preferences>;
    return {
      home: (["inicio", "agenda", "tarefas", "dashboard"] as const).includes(raw.home as Preferences["home"])
        ? (raw.home as Preferences["home"])
        : DEFAULTS.home,
      calendarView: raw.calendarView === "week" ? "week" : "month",
      confirmDelete: raw.confirmDelete !== false,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let current: Preferences = read();

export function getPreferences(): Preferences {
  return current;
}

export function setPreferences(patch: Partial<Preferences>): void {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    /* sem storage */
  }
  listeners.forEach((l) => l());
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => current
  );
}
