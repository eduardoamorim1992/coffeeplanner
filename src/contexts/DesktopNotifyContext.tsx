import { createContext, useCallback, useContext, useMemo } from "react";
import { toast } from "sonner";
import { playNotificationChime } from "@/lib/playNotificationChime";
import { getPrefs } from "@/lib/notificationCenter";

export type DesktopNotifyVariant = "success" | "info" | "default";

export type DesktopNotifyPayload = {
  title: string;
  description?: string;
  /** Padrão ~5,2s */
  durationMs?: number;
  /** Padrão true (e só se o usuário não desligou o som nas preferências) */
  playSound?: boolean;
  variant?: DesktopNotifyVariant;
  /** Botão opcional no aviso (ex.: "Ver"). */
  action?: { label: string; onClick: () => void };
};

type DesktopNotifyContextValue = {
  /**
   * Mostra um aviso não bloqueante (canto da tela), em qualquer tamanho de tela.
   * Antes era um modal que travava a tela no desktop.
   */
  notify: (payload: DesktopNotifyPayload) => void;
};

const DesktopNotifyContext = createContext<DesktopNotifyContextValue | null>(null);

export function DesktopNotifyProvider({ children }: { children: React.ReactNode }) {
  const notify = useCallback((p: DesktopNotifyPayload) => {
    const opts = {
      description: p.description,
      duration: p.durationMs ?? 5200,
      action: p.action,
    };
    if (p.variant === "success") toast.success(p.title, opts);
    else if (p.variant === "info") toast.info(p.title, opts);
    else toast(p.title, opts);

    if (p.playSound !== false && getPrefs().sound) {
      queueMicrotask(() => playNotificationChime());
    }
  }, []);

  const value = useMemo(() => ({ notify }), [notify]);

  return <DesktopNotifyContext.Provider value={value}>{children}</DesktopNotifyContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useDesktopNotify(): DesktopNotifyContextValue {
  const ctx = useContext(DesktopNotifyContext);
  if (!ctx) {
    throw new Error("useDesktopNotify deve ser usado dentro de DesktopNotifyProvider");
  }
  return ctx;
}
