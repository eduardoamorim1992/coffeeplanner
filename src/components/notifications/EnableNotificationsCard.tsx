import { useState } from "react";
import { BellRing, X } from "lucide-react";
import { ActionButton } from "@/components/ui/ActionButton";
import { useNotificationPermission } from "@/hooks/useNotificationPermission";
import { markDelivered, useNotificationCenter, wasDelivered } from "@/lib/notificationCenter";

/** "Agora não" vale até o registro vencer (cerca de dois meses). */
const DISMISSED = "ask-permission";

/** Convite para ativar as notificações neste aparelho, enquanto a pessoa não decidiu. */
export function EnableNotificationsCard() {
  const { invite, reachesClosed, request, busy } = useNotificationPermission();
  // Reage à troca de conta: a escolha de um não vale para o outro.
  useNotificationCenter();
  const [hidden, setHidden] = useState(false);

  if (!invite || hidden || wasDelivered(DISMISSED)) return null;

  const dismiss = () => {
    markDelivered(DISMISSED);
    setHidden(true);
  };

  return (
    <section
      aria-label="Ativar notificações"
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center"
    >
      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:flex">
        <BellRing className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold">Seja lembrado na hora certa</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Com as notificações ativadas, os lembretes chegam mesmo{" "}
          {reachesClosed ? "com o Coffe Planner fechado." : "quando você está em outra janela."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ActionButton variant="primary" disabled={busy} onClick={() => void request()}>
          {busy ? "Ativando…" : "Ativar notificações"}
        </ActionButton>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Agora não"
          title="Agora não"
          className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:h-8 sm:w-8"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}
