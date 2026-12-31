import type { ReactNode } from "react";

/** Linha das telas de configuração: nome e explicação à esquerda, controle à direita. */
export function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
      </div>
      <div className="min-w-0 sm:shrink-0">{children}</div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors before:absolute before:-inset-2.5 ${checked ? "bg-primary" : "bg-muted-foreground/40"}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full shadow transition-transform ${checked ? "translate-x-[18px] bg-primary-foreground" : "translate-x-0.5 bg-white"}`} />
    </button>
  );
}

export const selectClass =
  "h-8 rounded-md border border-input bg-background px-2 text-[13px] outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 disabled:opacity-50 [color-scheme:light] dark:[color-scheme:dark]";
