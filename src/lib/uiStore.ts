import { useSyncExternalStore } from "react";
import type { AtividadeRow, TaskOrigin } from "@/types/db";

/**
 * Estado global das janelas do sistema (nova/editar atividade, confirmação,
 * atalhos). Qualquer tela abre uma janela chamando as funções abaixo; a janela
 * em si fica montada uma vez só, na barra do topo.
 */

/** Alguém da equipe, para quem a atividade vai. */
export type TaskPerson = { id: string; nome: string };

type EditableTask = Pick<AtividadeRow, "id" | "titulo" | "data" | "hora" | "prioridade" | "completed"> & TaskOrigin;

export type TaskDialogState =
  | { open: false }
  | { open: true; mode: "create"; date?: string; person?: TaskPerson }
  | { open: true; mode: "edit"; task: EditableTask };

export type ConfirmRequest = {
  title: string;
  description?: string;
  confirmLabel?: string;
  tone?: "danger" | "default";
};

type ConfirmState = (ConfirmRequest & { open: true; resolve: (ok: boolean) => void }) | { open: false };

type UiState = {
  task: TaskDialogState;
  confirm: ConfirmState;
  shortcuts: boolean;
  help: boolean;
};

let state: UiState = {
  task: { open: false },
  confirm: { open: false },
  shortcuts: false,
  help: false,
};

const listeners = new Set<() => void>();

function set(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function useUiState(): UiState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state
  );
}

/** `person`: já abre com a atividade indo para ela. */
export function openNewTask(date?: string, person?: TaskPerson): void {
  set({ task: { open: true, mode: "create", date, person } });
}

export function openEditTask(task: EditableTask): void {
  set({ task: { open: true, mode: "edit", task } });
}

export function closeTaskDialog(): void {
  set({ task: { open: false } });
}

/** Pede confirmação ao usuário. Resolve true se ele confirmar. */
export function confirmAction(req: ConfirmRequest): Promise<boolean> {
  return new Promise((resolve) => {
    if (state.confirm.open) state.confirm.resolve(false);
    set({ confirm: { ...req, open: true, resolve } });
  });
}

/** Antes de fechar uma janela com algo digitado. */
export function confirmDiscard(): Promise<boolean> {
  return confirmAction({
    title: "Descartar o que você escreveu?",
    description: "Nada foi salvo ainda.",
    confirmLabel: "Descartar",
    tone: "danger",
  });
}

export function settleConfirm(ok: boolean): void {
  if (state.confirm.open) {
    const { resolve } = state.confirm;
    set({ confirm: { open: false } });
    resolve(ok);
  }
}

export function setShortcutsOpen(open: boolean): void {
  set({ shortcuts: open });
}

export function setHelpOpen(open: boolean): void {
  set({ help: open });
}

/** Abre a captura de anotação rápida (o componente escuta este evento). */
export function openQuickInsight(): void {
  window.dispatchEvent(new Event("quick-insight:open"));
}

/** Verdadeiro quando o foco está num campo de texto (atalhos de uma tecla não disparam). */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/** Abre o painel do sino (ele fica montado na barra do topo). */
export function openNotifications(): void {
  window.dispatchEvent(new Event("notifications:open"));
}

export function onOpenNotifications(cb: () => void): () => void {
  window.addEventListener("notifications:open", cb);
  return () => window.removeEventListener("notifications:open", cb);
}
