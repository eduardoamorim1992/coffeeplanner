import { supabase } from "@/lib/supabase";

const KEY = "presence:last-touch";
const MIN_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Registra o "último uso" do sistema no servidor, no máximo a cada 15 min
 * por navegador. Falhas são ignoradas (não atrapalham o uso do app).
 */
export async function touchPresence(now = Date.now()): Promise<void> {
  try {
    const last = Number(localStorage.getItem(KEY) || 0);
    if (now - last < MIN_INTERVAL_MS) return;
    localStorage.setItem(KEY, String(now));

    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;

    await fetch("/api/touch", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      keepalive: true,
    });
  } catch {
    /* ignora: presença é só informativa */
  }
}
