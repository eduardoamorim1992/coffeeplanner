import { useSyncExternalStore } from "react";
import type { TaskOrigin } from "@/types/db";

/** Pessoas que o usuário logado pode ver (carregadas pelo menu lateral). Usado pela busca. */
export type DirectoryPerson = {
  id: string;
  nome: string;
  role: string;
  /** Aguarda aprovação: ainda não consegue entrar e não conta na mensalidade. */
  pending?: boolean;
};
export type DirectoryState = {
  me: DirectoryPerson | null;
  people: DirectoryPerson[];
  isAdmin: boolean;
  isManager: boolean;
  /** Pessoas que o usuário acompanha (user_managers com ele como gestor). */
  monitoredIds: string[];
  /**
   * Pessoas (eu inclusive) de quem eu não excluo o que o gestor criou. Vem do banco: locked_user_ids.
   * Nulo: o banco ainda não foi atualizado, e criar para a equipe nem aparece na tela.
   */
  lockedIds?: string[] | null;
  /** A última busca falhou: a lista pode estar vazia ou desatualizada. */
  failed?: boolean;
};

/**
 * De quem são os números da equipe: o admin vê a empresa; o gestor, ele e quem
 * responde a ele. Quem só compartilhou a agenda não é da equipe.
 */
export function teamOf({ me, people, isAdmin, isManager, monitoredIds }: DirectoryState): DirectoryPerson[] {
  return people.filter(
    (p) => !p.pending && (isAdmin || !isManager || p.id === me?.id || monitoredIds.includes(p.id))
  );
}

/**
 * Para quem dá para criar atividades: a equipe do gestor. O admin não cria para
 * os outros, nem para quem ele acompanha (o banco aplica a mesma regra: team_user_ids).
 */
export function assignableTeam({ me, people, isManager, monitoredIds, lockedIds }: DirectoryState): DirectoryPerson[] {
  if (!isManager || lockedIds === null) return [];
  return people
    .filter((p) => !p.pending && p.id !== me?.id && monitoredIds.includes(p.id))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** "na sua agenda", "na agenda de Ana" ou "na sua agenda e na de 3 pessoas". */
export function describeAssignees(self: boolean, people: Pick<DirectoryPerson, "nome">[]): string {
  if (people.length === 0) return "na sua agenda";
  const others = people.length > 2 ? `${people.length} pessoas` : people.map((p) => p.nome).join(" e ");
  return self ? `na sua agenda e na de ${others}` : `na agenda de ${others}`;
}

/** A resposta de locked_user_ids; PGRST202 é o banco dizendo que ainda não tem essa função. */
export function lockedFrom({ data, error }: { data: unknown; error: { code?: string } | null }): string[] | null {
  if (error?.code === "PGRST202") return null;
  // Falhou por outro motivo: o botão de excluir aparece, mas o banco recusa do mesmo jeito.
  return (data as string[] | null) ?? [];
}

/** Atividade criada pelo gestor: só ele exclui (a mesma conta está na regra do banco). */
export function canDeleteTask({ user_id: owner, criado_por: creator }: TaskOrigin, { me, lockedIds }: DirectoryState): boolean {
  return !creator || creator === owner || creator === me?.id || !lockedIds?.includes(owner ?? "");
}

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
