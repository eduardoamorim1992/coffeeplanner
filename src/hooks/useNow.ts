import { useEffect, useState } from "react";

/** Hora atual, atualizada de tempos em tempos (para "há 5 min" e afins). */
export function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), everyMs);
    return () => window.clearInterval(t);
  }, [everyMs]);
  return now;
}
