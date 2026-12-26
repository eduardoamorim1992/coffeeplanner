import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { systemNotificationsSupported } from "@/lib/notificationCenter";
import { enablePush, getPushState, isPhone, usePush } from "@/lib/notificationPush";

export type NotificationAccess = NotificationPermission | "unsupported";

function read(): NotificationAccess {
  return systemNotificationsSupported() ? Notification.permission : "unsupported";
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
      const result = await Notification.requestPermission();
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
      toast.success("Notificações ativadas", {
        description: isPhone()
          ? "Os avisos chegam neste aparelho mesmo com o Coffe Planner fechado."
          : "Os avisos chegam neste computador mesmo com o Coffe Planner fechado. Só o navegador precisa estar aberto.",
      });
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
