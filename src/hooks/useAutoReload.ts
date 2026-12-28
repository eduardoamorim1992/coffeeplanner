import { useEffect } from "react";
import { onTasksChanged } from "@/lib/taskEvents";

/** Voltar para a aba depois desse tempo busca os dados de novo. */
const STALE_MS = 60_000;

/** Recarrega a tela quando uma atividade muda em outro lugar ao voltar para a aba e quando a internet volta. */
export function useAutoReload(load: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    let timer: number | undefined;
    let last = Date.now();
    const run = () => {
      last = Date.now();
      load();
    };
    const off = onTasksChanged(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(run, 200);
    });
    const onVisible = () => {
      if (!document.hidden && Date.now() - last > STALE_MS) run();
    };
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      off();
      window.clearTimeout(timer);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load, enabled]);
}
