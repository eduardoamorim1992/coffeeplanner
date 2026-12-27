import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { systemNotificationsSupported } from "@/lib/notificationCenter";
import { enablePush, getPushState, isBrave, isPhone, usePush } from "@/lib/notificationPush";

export type NotificationAccess = NotificationPermission | "unsupported";

function read(): NotificationAccess {
  return systemNotificationsSupported() ? Notification.permission : "unsupported";
}

/** O que esperar de um aparelho ativado. O Brave só guarda a permissão de quem escolhe “para sempre”. */
export function closedText(): string {
  const choice = isBrave() ? ", se você escolheu “para sempre” na pergunta do Brave" : "";
  return `Os avisos chegam aqui mesmo com o Coffe Planner fechado${choice}.${isPhone() ? "" : " Só o navegador precisa estar aberto."}`;
}

/** A pergunta do navegador. A do Brave vem marcada para esquecer a resposta quando a página fecha. */
async function ask(): Promise<NotificationPermission> {
  if (!isBrave() || Notification.permission !== "default") return Notification.requestPermission();
  const tip = toast("Antes de permitir, escolha “para sempre”", {
    duration: Infinity,
    description: "O Brave vem marcado “até eu fechar este site”. Assim, os avisos param quando você fecha o Coffe Planner.",
  });
  try {
    return await Notification.requestPermission();
  } finally {
    toast.dismiss(tip);
  }
}

/** Ativação dos avisos neste aparelho: a permissão do navegador e a inscrição no servidor. */
export function useNotificationPermission() {
  const [access, setAccess] = useState<NotificationAccess>(read);
  const [busy, setBusy] = useState(false);
  const { here } = usePush();
  const navigate = useNavigate();

  useEffect(() => {
    // Mudou em outra parte da tela ou nas configurações do navegador.
    let status: PermissionStatus | undefined;
    let gone = false;
    navigator.permissions
      ?.query({ name: "notifications" })
      .then((s) => {
        if (gone) return;
        status = s;
        s.onchange = () => setAccess(read());
      })
      .catch(() => {});
    return () => {
      gone = true;
      if (status) status.onchange = null;
    };
  }, []);

  const request = useCallback(async () => {
    if (!systemNotificationsSupported()) return;
    setBusy(true);
    try {
      const result = await ask();
      setAccess(result);
      if (result === "denied") {
        toast.error("O navegador bloqueou as notificações", {
          description: "Para liberar, clique no ícone ao lado do endereço do site.",
        });
      }
      if (result !== "granted") return;
      if (!(await enablePush())) {
        const canFix = getPushState().here === "failed";
        toast("Por enquanto, os avisos só chegam com o sistema aberto", {
          description: canFix ? "Falta um ajuste neste navegador." : "Este navegador não recebe avisos com o Coffe Planner fechado.",
          ...(canFix
            ? { duration: 12_000, action: { label: "Ver como", onClick: () => navigate("/configuracoes?aba=notificacoes") } }
            : {}),
        });
        return;
      }
      toast.success("Notificações ativadas", { description: closedText() });
    } catch {
      toast.error("Não foi possível ativar as notificações", {
        description: "Confira a internet e toque em Ativar de novo.",
      });
    } finally {
      setBusy(false);
    }
  }, [navigate]);

  return {
    access,
    request,
    busy,
    /** Convidar a ativar: ainda não decidiu neste aparelho. */
    invite: access !== "denied" && (here === "invite" || (access === "default" && here !== "off")),
    /** Ativando, os avisos chegam também com o sistema fechado. */
    reachesClosed: here === "invite" || here === "off",
  };
}
