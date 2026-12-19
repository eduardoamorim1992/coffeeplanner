import { useSyncExternalStore } from "react";

/** Pessoas que o usuário logado pode ver (carregadas pelo menu lateral). Usado pela busca. */
export type DirectoryPerson = { id: string; nome: string; role: string };
export type DirectoryState = {
  me: DirectoryPerson | null;
  people: DirectoryPerson[];
  isAdmin: boolean;
  isManager: boolean;
};

let state: DirectoryState = { me: null, people: [], isAdmin: false, isManager: false };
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
