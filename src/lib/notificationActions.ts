/**
 * O que dá para resolver direto num aviso: concluir ou adiar o lembrete de uma
 * atividade e responder a um pedido de compartilhamento. Usado pelo sino, pelos
 * avisos na tela e pelos botões da notificação do sistema.
 */
import { toast } from "sonner";
import { SNOOZE_MIN } from "../../api/_lib/notificationRules";
import { supabase } from "@/lib/supabase";
import { emitTasksChanged } from "@/lib/taskEvents";
import { getMyProfile, setTasksCompleted } from "@/lib/tasks";
import {
  addSnooze,
  removeSnooze,
  resolveNotifications,
  type NotificationAction,
} from "@/lib/notificationCenter";
import { clearSnooze, saveSnooze } from "@/lib/notificationPush";

export type TaskAction = Extract<NotificationAction, { type: "task" }>;

function clock(ts: number): string {
  return new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** Marca a atividade como concluída, com a opção de desfazer. */
export async function completeTask(task: TaskAction): Promise<void> {
  const target = { type: "task" as const, id: task.id };
  resolveNotifications(target, "done");
  try {
    await setTasksCompleted([task.id], true);
    removeSnooze(task.id);
    clearSnooze(task.id);
    toast.success("Atividade concluída", {
      description: task.title,
      action: {
        label: "Desfazer",
        onClick: () => {
          resolveNotifications(target, undefined);
          setTasksCompleted([task.id], false).catch(() => toast.error("Não foi possível desfazer."));
        },
      },
    });
  } catch (err) {
    resolveNotifications(target, undefined);
    toast.error(err instanceof Error ? err.message : "Não foi possível concluir a atividade.");
  }
}

/** Avisa de novo daqui a 10 minutos. Não muda o horário da atividade. */
export function snoozeTask(task: TaskAction, now = Date.now()): void {
  const at = now + SNOOZE_MIN * 60_000;
  addSnooze({ taskId: task.id, date: task.date, time: task.time, title: task.title, at });
  saveSnooze({ taskId: task.id, at });
  resolveNotifications({ type: "task", id: task.id }, "snoozed", clock(at));
  toast(`Vou lembrar de novo às ${clock(at)}`, { description: task.title });
}

/** Já resolvida pelo botão do aviso, com o sistema em segundo plano: a tela só acompanha. `at`: adiada até. */
export function followAnswer(task: TaskAction, at?: number): void {
  const target = { type: "task" as const, id: task.id };
  if (at) {
    addSnooze({ taskId: task.id, date: task.date, time: task.time, title: task.title, at, saved: true });
    resolveNotifications(target, "snoozed", clock(at));
    return;
  }
  removeSnooze(task.id);
  resolveNotifications(target, "done");
  emitTasksChanged();
}

const SHARES_CHANGED = "shares:changed";

/** A tela de Compartilhamentos escuta para se atualizar. */
export function onSharesChanged(cb: () => void): () => void {
  window.addEventListener(SHARES_CHANGED, cb);
  return () => window.removeEventListener(SHARES_CHANGED, cb);
}

export function emitSharesChanged(): void {
  window.dispatchEvent(new Event(SHARES_CHANGED));
}

/** Grava a minha decisão sobre um pedido e diz se deu certo. */
async function decideShare(id: string, accept: boolean): Promise<boolean> {
  const me = await getMyProfile();
  if (!me) {
    toast.error("Não foi possível identificar sua conta. Entre novamente.");
    return false;
  }
  const { data, error } = await supabase
    .from("activity_share_requests")
    .update({ status: accept ? "approved" : "rejected", responded_at: new Date().toISOString() })
    .eq("id", id)
    .eq("target_id", me.id)
    .select("id");
  if (error || !data?.length) {
    // Sem linha alterada: quem pediu cancelou antes da resposta.
    toast.error(error ? "Não foi possível responder ao pedido." : "Esse pedido não existe mais.");
    if (!error) emitSharesChanged();
    return false;
  }
  resolveNotifications({ type: "share", id }, accept ? "accepted" : "declined");
  emitSharesChanged();
  return true;
}

/** Aceita ou recusa um pedido para ver a minha agenda. */
export async function respondShare(id: string, accept: boolean): Promise<void> {
  if (!(await decideShare(id, accept))) return;
  toast.success(accept ? "Pedido aceito" : "Pedido recusado", {
    description: accept ? "A pessoa já pode ver sua agenda." : undefined,
  });
}

/** Tira o acesso de quem já podia ver a minha agenda. */
export async function stopSharing(id: string): Promise<void> {
  if (await decideShare(id, false)) toast.success("Você parou de compartilhar sua agenda");
}
