import { useEffect, useState } from "react";

const SIGNS = ["pointermove", "pointerdown", "keydown", "scroll"] as const;

/** Tem alguém usando a página? Vira não depois de `rest` milissegundos sem mouse, toque, teclado ou rolagem. */
export function useAwake(rest: number): boolean {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    let last = Date.now();
    const sign = () => {
      last = Date.now();
      setAwake(true);
    };
    const check = setInterval(() => setAwake(Date.now() - last < rest), 5000);
    SIGNS.forEach((s) => window.addEventListener(s, sign, { passive: true, capture: true }));
    return () => {
      clearInterval(check);
      SIGNS.forEach((s) => window.removeEventListener(s, sign, { capture: true }));
    };
  }, [rest]);
  return awake;
}
