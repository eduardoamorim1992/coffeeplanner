import {
  AlarmClock,
  CalendarPlus,
  CreditCard,
  Handshake,
  Info,
  ListChecks,
  Sunrise,
  Target,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NotificationKind } from "@/lib/notificationCenter";

const NEUTRAL = "bg-muted text-muted-foreground";

/** Aviso na tela que resume os que não couberam ("Mais 3 avisos no sino"). */
export const SUMMARY_NOTICE = "notif-summary";

/** Ícone e cor de cada tipo de aviso (a cor só destaca o que pede atenção). */
export const KIND_STYLE: Record<NotificationKind, { icon: LucideIcon; tile: string }> = {
  reminder: { icon: AlarmClock, tile: "bg-primary/10 text-primary" },
  briefing: { icon: Sunrise, tile: NEUTRAL },
  wrapup: { icon: ListChecks, tile: NEUTRAL },
  task: { icon: CalendarPlus, tile: "bg-primary/10 text-primary" },
  goal: { icon: Target, tile: "bg-warning/10 text-warning-ink" },
  share: { icon: Users, tile: NEUTRAL },
  team: { icon: UserPlus, tile: NEUTRAL },
  billing: { icon: CreditCard, tile: "bg-warning/10 text-warning-ink" },
  sales: { icon: Handshake, tile: "bg-success/10 text-success-ink" },
  system: { icon: Info, tile: NEUTRAL },
};
