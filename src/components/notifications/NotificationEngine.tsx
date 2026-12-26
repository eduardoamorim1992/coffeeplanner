import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { KIND_STYLE, SUMMARY_NOTICE } from "@/components/notifications/kinds";
import { completeTask, followAnswer, snoozeTask } from "@/lib/notificationActions";
import {
  SYSTEM_CLICK_EVENT,
  markRead,
  useNotificationCenter,
  type AppNotification,
  type SystemClick,
} from "@/lib/notificationCenter";
import { startNotificationEngine, type Engine } from "@/lib/notificationEngine";
import { openNotifications } from "@/lib/uiStore";

/** Telas de fora do sistema: aqui não se avisa nada. */
const OUTSIDE =
  /^\/(?:$|login|cadastro|aguardando-aprovacao|definir-senha|contato|termos|privacidade)/;

type BadgeNavigator = Navigator & {
  setAppBadge?: (n: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

function showOnScreen(n: AppNotification, go: (to: string) => void) {
  const { icon: Icon } = KIND_STYLE[n.kind] ?? KIND_STYLE.system;
  const task = n.action?.type === "task" ? n.action : null;
  const href = n.href;
  toast(n.title, {
    id: n.id,
    className: task ? "notice notice-task" : "notice",
    description: n.body,
    icon: <Icon className="h-4 w-4 text-primary" aria-hidden />,
    duration: task ? 20_000 : 10_000,
    action: task
      ? { label: "Concluir", onClick: () => void completeTask(task) }
      : href
        ? {
            label: "Ver",
            onClick: () => {
              markRead(n.id);
              go(href);
            },
          }
        : undefined,
    cancel: task ? { label: "Lembrar em 10 min", onClick: () => snoozeTask(task) } : undefined,
  });
}

/** Componente invisível: roda as notificações no sistema inteiro. */
export function NotificationEngine() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { unseen } = useNotificationCenter();
  const ref = useRef({ navigate, pathname });
  ref.current = { navigate, pathname };
  const engine = useRef<Engine | null>(null);

  useEffect(() => {
    const go = (to: string) => ref.current.navigate(to);
    engine.current = startNotificationEngine({
      active: () => !OUTSIDE.test(ref.current.pathname),
      show: (n) => showOnScreen(n, go),
      summary: (text) =>
        toast(text, {
          id: SUMMARY_NOTICE,
          className: "notice",
          duration: 12_000,
          action: { label: "Ver", onClick: openNotifications },
        }),
    });
    return engine.current;
  }, []);

  // Acabou de entrar no sistema: confere já.
  const inside = !OUTSIDE.test(pathname);
  useEffect(() => {
    if (inside) engine.current?.wake();
  }, [inside]);

  // Clique (ou botão) numa notificação do sistema operacional.
  useEffect(() => {
    const handle = (c: SystemClick) => {
      if (c.task && c.action === "complete") void completeTask(c.task);
      else if (c.task && c.action === "snooze") snoozeTask(c.task);
      else if (c.href?.startsWith("/")) ref.current.navigate(c.href);
    };
    const onWorker = (e: MessageEvent) => {
      if (e.data?.type === "notification-click") handle(e.data as SystemClick);
      // O service worker já concluiu ou adiou no servidor.
      else if (e.data?.type === "notice-answered" && e.data.task) {
        followAnswer(e.data.task, e.data.action === "snooze" ? new Date(e.data.at).getTime() : undefined);
      }
    };
    const onPage = (e: Event) => handle((e as CustomEvent<SystemClick>).detail);
    const worker = "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
    worker?.addEventListener("message", onWorker);
    window.addEventListener(SYSTEM_CLICK_EVENT, onPage);
    return () => {
      worker?.removeEventListener("message", onWorker);
      window.removeEventListener(SYSTEM_CLICK_EVENT, onPage);
    };
  }, []);

  // Número no ícone do sistema instalado como aplicativo.
  useEffect(() => {
    const nav = navigator as BadgeNavigator;
    const done = unseen > 0 ? nav.setAppBadge?.(unseen) : nav.clearAppBadge?.();
    done?.catch(() => {});
  }, [unseen]);

  return null;
}
