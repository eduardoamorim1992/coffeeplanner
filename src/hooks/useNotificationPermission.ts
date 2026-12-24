import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { systemNotificationsSupported } from "@/lib/notificationCenter";

export type NotificationAccess = NotificationPermission | "unsupported";

function read(): NotificationAccess {
  return systemNotificationsSupported() ? Notification.permission : "unsupported";
}

/** Permissão do navegador para notificar, sempre em dia com o que ele diz. */
export function useNotificationPermission() {
  const [access, setAccess] = useState<NotificationAccess>(read);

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
    try {
      const result = await Notification.requestPermission();
      setAccess(result);
      if (result === "granted") {
        toast.success("Notificações ativadas", {
          description: "Você será avisado mesmo com o sistema em segundo plano.",
        });
      } else if (result === "denied") {
        toast.error("O navegador bloqueou as notificações", {
          description: "Para liberar, clique no ícone ao lado do endereço do site.",
        });
      }
    } catch {
      toast.error("Não foi possível ativar as notificações.");
    }
  }, []);

  return { access, request };
}
