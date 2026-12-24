import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { NotificationPanel } from "@/components/notifications/NotificationPanel";
import { useNotificationCenter } from "@/lib/notificationCenter";
import { isQuiet } from "@/lib/notificationRules";
import { onOpenNotifications } from "@/lib/uiStore";
import { useNow } from "@/hooks/useNow";

/** Sino da barra do topo. O número é o que chegou desde a última vez que foi aberto. */
export function NotificationBell() {
  const { prefs, unseen } = useNotificationCenter();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const silent = isQuiet(prefs, useNow(60_000));

  useEffect(() => onOpenNotifications(() => setOpen(true)), []);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  const label = [
    "Notificações",
    unseen > 0 ? `${unseen} ${unseen === 1 ? "nova" : "novas"}` : "",
    silent ? "silenciadas" : "",
  ]
    .filter(Boolean)
    .join(", ");
  const Icon = silent ? BellOff : Bell;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={silent ? "Notificações silenciadas" : "Notificações"}
        className={`touch-target relative rounded-md p-1.5 transition-colors hover:bg-muted hover:text-foreground ${
          open ? "bg-muted text-foreground" : "text-muted-foreground"
        }`}
      >
        <Icon className="h-[18px] w-[18px]" aria-hidden />
        {unseen > 0 ? (
          <span
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground ring-2 ring-background"
            aria-hidden
          >
            {unseen > 9 ? "9+" : unseen}
          </span>
        ) : null}
      </button>
      {open ? <NotificationPanel anchor={buttonRef} onClose={close} /> : null}
    </>
  );
}
