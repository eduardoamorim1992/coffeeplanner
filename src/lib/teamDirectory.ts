import { useSyncExternalStore } from "react";

/** Pessoas que o usuário logado pode ver (carregadas pelo menu lateral). Usado pela busca. */
export type DirectoryPerson = { id: string; nome: string; role: string };
export type DirectoryState = {
  me: DirectoryPerson | null;
  people: DirectoryPerson[];
  isAdmin: boolean;
  isManager: boolean;
  /** Pessoas que o usuário acompanha (user_managers com ele como gestor). */
  monitoredIds: string[];
};

let state: DirectoryState = { me: null, people: [], isAdmin: false, isManager: false, monitoredIds: [] };
const listeners = new Set<() => void>();

export function setDirectory(next: DirectoryState): void {
  state = next;
  listeners.forEach((l) => l());
}

export function useDirectory(): DirectoryState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

const refreshListeners = new Set<() => void>();

/** Pede ao menu lateral para recarregar as pessoas (ex.: depois de cadastrar alguém). */
export function requestDirectoryRefresh(): void {
  refreshListeners.forEach((l) => l());
}

export function onDirectoryRefresh(cb: () => void): () => void {
  refreshListeners.add(cb);
  return () => {
    refreshListeners.delete(cb);
  };
}

export const MANAGER_ROLES = ["diretor", "gerente", "supervisor", "coordenador"];

export function initials(nome: string): string {
  const parts = nome.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + last).toUpperCase();
}

export function roleLabel(role: string | null | undefined): string {
  const r = String(role || "").toLowerCase().trim();
  return r ? r.charAt(0).toUpperCase() + r.slice(1) : "";
}
