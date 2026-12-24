import { useEffect, useState } from "react";
import { todayIso } from "@/lib/tasks";

/** Data de hoje (AAAA-MM-DD) que vira sozinha à meia-noite ou ao voltar para a aba. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayIso());
  useEffect(() => {
    const check = () => setToday(todayIso());
    const t = window.setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  return today;
}
