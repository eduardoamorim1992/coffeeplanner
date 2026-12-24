import { useState } from "react";
import { AuthMessage } from "@/components/auth/AuthLayout";
import { useCooldown } from "@/hooks/useCooldown";
import { resendErrorMessage } from "@/lib/authErrors";
import { supabase } from "@/lib/supabase";

/** Manda de novo o e-mail que confirma o cadastro, no máximo uma vez por minuto. */
export function ResendConfirmation({
  email,
  justSent = false,
}: {
  email: string;
  /** O primeiro e-mail acabou de sair: começa já na espera. */
  justSent?: boolean;
}) {
  const [left, startWait] = useCooldown(60, justSent);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function resend() {
    setBusy(true);
    setResult(null);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/app` },
    });
    setBusy(false);
    if (error) {
      setResult({ kind: "error", text: resendErrorMessage(error) });
      return;
    }
    setResult({ kind: "success", text: "E-mail enviado de novo. Confira também o spam." });
    startWait();
  }

  return (
    <div className="space-y-3 text-left">
      {result ? <AuthMessage kind={result.kind}>{result.text}</AuthMessage> : null}
      <button
        type="button"
        onClick={() => void resend()}
        disabled={busy || left > 0}
        className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-white/10 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:text-zinc-400"
      >
        {busy ? "Enviando…" : left > 0 ? `Reenviar e-mail em ${left} s` : "Reenviar e-mail de confirmação"}
      </button>
    </div>
  );
}
