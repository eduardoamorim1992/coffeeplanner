/** Tela de carregamento padrão (troca de página, sessão etc.). */
export function PageLoader({ label = "Carregando…" }: { label?: string }) {
  return (
    <div
      className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-background px-4 text-foreground"
      role="status"
      aria-live="polite"
    >
      <span
        className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary"
        aria-hidden
      />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
