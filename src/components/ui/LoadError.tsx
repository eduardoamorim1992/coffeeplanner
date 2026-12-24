import { useState } from "react";

/** Faixa de falha ao carregar. Enquanto não há dados, ela aparece no lugar deles: zero não é "não sei". */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => unknown }) {
  const [trying, setTrying] = useState(false);

  async function retry() {
    setTrying(true);
    try {
      await onRetry();
    } finally {
      setTrying(false);
    }
  }

  return (
    <div
      role="alert"
      className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
    >
      {message}{" "}
      <button
        type="button"
        onClick={() => void retry()}
        disabled={trying}
        className="font-medium underline underline-offset-2 disabled:no-underline disabled:opacity-70"
      >
        {trying ? "Tentando…" : "Tentar de novo"}
      </button>
    </div>
  );
}
