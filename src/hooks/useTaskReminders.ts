import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { useDesktopNotify } from "@/contexts/DesktopNotifyContext";
import { playNotificationChime } from "@/lib/playNotificationChime";
import { touchPresence } from "@/lib/presence";
import {
  addNotification,
  getPrefs,
  showSystemNotification,
  type NotificationKind,
} from "@/lib/notificationCenter";

/** De quanto em quanto tempo verificar (ms). */
const CHECK_MS = 45_000;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function nowMinutes(): number {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
}

function parseHora(h: string | null): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(h || "");
  if (!m) return null;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function remindedKey(iso: string): string {
  return `reminded:${iso}`;
}

function getReminded(iso: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(remindedKey(iso)) || "[]"));
  } catch {
    return new Set();
  }
}

function saveReminded(iso: string, set: Set<string>) {
  localStorage.setItem(remindedKey(iso), JSON.stringify([...set]));
  // Limpa marcações de dias anteriores.
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i);
    if (k && k.startsWith("reminded:") && k !== remindedKey(iso)) {
      localStorage.removeItem(k);
    }
  }
}

const SEEN_SHARES_KEY = "notif:seen-shares:v1";

function cleanTitle(t: string | null | undefined): string {
  return (t || "Compromisso").replace(/^\[(Outlook|ICS)\]\s*/, "");
}

function getSeenShares(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_SHARES_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

/**
 * Motor de notificações do app (roda enquanto o app está aberto):
 * - briefing do dia no primeiro acesso;
 * - lembrete X min antes de cada compromisso de hoje (X nas preferências);
 * - aviso de novos pedidos de compartilhamento recebidos.
 * Cada aviso vai para: histórico (sininho) + aviso na tela + notificação do
 * sistema (se permitida) + som (se ligado). Nada é avisado duas vezes.
 */
export function useTaskReminders() {
  const { notify } = useDesktopNotify();
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function resolveUserId(): Promise<string | null> {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      if (!user) return null;

      let row = (
        await supabase.from("users").select("id").eq("id", user.id).maybeSingle()
      ).data as { id: string } | null;
      if (!row && user.email) {
        row = (
          await supabase
            .from("users")
            .select("id")
            .eq("email", user.email.toLowerCase())
            .maybeSingle()
        ).data as { id: string } | null;
      }
      return row?.id ?? null;
    }

    /** Dispara um aviso em todos os canais. */
    function deliver(opts: {
      kind: NotificationKind;
      title: string;
      body?: string;
      href?: string;
      tag?: string;
    }) {
      addNotification({ kind: opts.kind, title: opts.title, body: opts.body, href: opts.href });
      void showSystemNotification(opts.title, { body: opts.body, tag: opts.tag, href: opts.href });
      notify({
        title: opts.title,
        description: opts.body,
        variant: "info",
        playSound: false,
        durationMs: 8000,
      });
      if (getPrefs().sound) playNotificationChime();
    }

    async function checkShareRequests(userId: string) {
      if (!getPrefs().shareRequests) return;
      const { data, error } = await supabase
        .from("activity_share_requests")
        .select("id, requester_id")
        .eq("target_id", userId)
        .eq("status", "pending");
      if (error || !data || cancelled) return;

      const seen = getSeenShares();
      const novos = (data as { id: string; requester_id: string }[]).filter(
        (r) => !seen.has(r.id)
      );
      if (novos.length === 0) return;

      const { data: people } = await supabase
        .from("users")
        .select("id, nome")
        .in(
          "id",
          novos.map((r) => r.requester_id)
        );
      const nomes = new Map(
        ((people || []) as { id: string; nome: string | null }[]).map((p) => [p.id, p.nome])
      );

      for (const r of novos) {
        const quem = nomes.get(r.requester_id) || "Um colega";
        deliver({
          kind: "share",
          title: "Novo pedido de compartilhamento",
          body: `${quem} pediu para ver suas atividades.`,
          href: "/compartilhamentos",
          tag: `share-${r.id}`,
        });
        seen.add(r.id);
      }
      // Guarda só os ids ainda pendentes + os recém-vistos (lista não cresce sem fim).
      const pendentes = new Set((data as { id: string }[]).map((r) => r.id));
      localStorage.setItem(
        SEEN_SHARES_KEY,
        JSON.stringify([...seen].filter((id) => pendentes.has(id)))
      );
    }

    async function check() {
      const userId = userIdRef.current;
      if (!userId || cancelled) return;

      // "Último uso" para o admin (limitado a 1x a cada 15 min).
      if (document.visibilityState === "visible") void touchPresence();

      const calendarHref = `/user/${userId}`;
      const iso = todayIso();
      const { data: tasks, error } = await supabase
        .from("atividades")
        .select("titulo, hora, completed")
        .eq("user_id", userId)
        .eq("data", iso)
        .eq("completed", false);

      if (!error && tasks && !cancelled) {
        const pend = tasks as { titulo: string; hora: string | null }[];

        // Briefing do dia — 1x por dia, no primeiro acesso.
        const briefKey = `briefing:${iso}`;
        if (!localStorage.getItem(briefKey)) {
          localStorage.setItem(briefKey, "1");
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith("briefing:") && k !== briefKey) {
              localStorage.removeItem(k);
            }
          }
          if (pend.length > 0) {
            const prox = pend
              .filter((t) => parseHora(t.hora) != null)
              .sort((a, b) => (parseHora(a.hora) as number) - (parseHora(b.hora) as number))
              .find((t) => (parseHora(t.hora) as number) >= nowMinutes());
            deliver({
              kind: "briefing",
              title: `Você tem ${pend.length} compromisso${pend.length > 1 ? "s" : ""} hoje`,
              body: prox
                ? `Próximo: ${prox.hora?.slice(0, 5)} — ${cleanTitle(prox.titulo)}`
                : "Tenha um ótimo dia!",
              href: calendarHref,
              tag: `briefing-${iso}`,
            });
          }
        }

        // Lembretes antes de cada compromisso.
        const lead = getPrefs().leadMin;
        const reminded = getReminded(iso);
        const now = nowMinutes();
        let changed = false;

        for (const t of pend) {
          const tm = parseHora(t.hora);
          if (tm == null) continue;
          const key = `${t.hora}|${(t.titulo || "").trim().toLowerCase()}`;
          if (reminded.has(key)) continue;
          if (now >= tm - lead && now <= tm) {
            const hora = (t.hora as string).slice(0, 5);
            const mins = tm - now;
            deliver({
              kind: "reminder",
              title: cleanTitle(t.titulo),
              body: mins <= 0 ? `Agora — ${hora}` : `Em ${mins} min — às ${hora}`,
              href: calendarHref,
              tag: `${iso}-${key}`,
            });
            reminded.add(key);
            changed = true;
          }
        }

        if (changed) saveReminded(iso, reminded);
      }

      await checkShareRequests(userId);
    }

    resolveUserId().then((id) => {
      if (cancelled) return;
      userIdRef.current = id;
      check();
      timer = setInterval(check, CHECK_MS);
    });

    // Ao voltar para a aba, verifica na hora (o navegador atrasa timers em segundo plano).
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        userIdRef.current = null;
        return;
      }
      resolveUserId().then((id) => {
        if (!cancelled) userIdRef.current = id;
      });
    });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      sub.subscription.unsubscribe();
    };
  }, [notify]);
}
