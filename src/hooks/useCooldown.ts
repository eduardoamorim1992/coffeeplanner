import { useCallback, useEffect, useState } from "react";

/** Contagem regressiva em segundos, para espaçar os envios de e-mail. */
export function useCooldown(seconds: number, startNow = false): [number, () => void] {
  const [left, setLeft] = useState(startNow ? seconds : 0);
  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);
  const start = useCallback(() => setLeft(seconds), [seconds]);
  return [left, start];
}
