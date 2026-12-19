/**
 * Aviso de que alguma atividade mudou (criada, editada, concluída, excluída).
 * As telas abertas escutam e recarregam. Sem dependência do banco, para
 * poder ser usado em qualquer módulo.
 */
const CHANGED = "tasks:changed";

export function emitTasksChanged(): void {
  window.dispatchEvent(new Event(CHANGED));
}

export function onTasksChanged(cb: () => void): () => void {
  window.addEventListener(CHANGED, cb);
  return () => window.removeEventListener(CHANGED, cb);
}
