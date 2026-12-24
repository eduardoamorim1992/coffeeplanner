import { Link, useLocation } from "react-router-dom";
import { MailCheck, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import { AuthLayout, type AuthFeature } from "@/components/auth/AuthLayout";
import { ResendConfirmation } from "@/components/auth/ResendConfirmation";
import { usePageTitle } from "@/hooks/usePageTitle";

const FEATURES: readonly AuthFeature[] = [
  { icon: MailCheck, title: "1. Confirme o e-mail", text: "Abra o link que enviamos para ativar a conta." },
  { icon: Sparkles, title: "2. Entre no sistema", text: "O link já abre o sistema. Nas próximas vezes, use seu e-mail e senha." },
  { icon: UsersRound, title: "3. Chame a equipe", text: "Em Configurações → Empresa, gere o link de convite." },
];

export default function CadastroObrigado() {
  usePageTitle("Confirme seu e-mail");
  const location = useLocation();
  const email = (location.state as { email?: string } | null)?.email;

  return (
    <AuthLayout
      eyebrow="Quase lá"
      headline="Falta só confirmar o seu e-mail."
      lead="É rápido: abra o link que enviamos e você já entra no sistema."
      features={FEATURES}
    >
      <div className="text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400">
          <MailCheck className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">Confirme seu e-mail</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Enviamos um link de confirmação para{" "}
          {email ? <strong className="font-medium text-zinc-200">{email}</strong> : "o seu e-mail"}. Ao abrir o
          link, você já entra no sistema.
        </p>
        <p className="mt-3 text-xs text-zinc-400">Não chegou em alguns minutos? Confira o spam e a aba Promoções.</p>
        {email ? (
          <div className="mt-5">
            <ResendConfirmation email={email} justSent />
            <p className="mt-3 text-xs text-zinc-400">
              E-mail errado?{" "}
              <Link to="/cadastro" className="font-medium text-white hover:text-primary">
                Fazer o cadastro de novo
              </Link>
            </p>
          </div>
        ) : null}

        <Link
          to="/login"
          className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110"
        >
          Ir para o login
        </Link>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-zinc-400">
          <ShieldCheck size={13} aria-hidden /> Seus dados ficam separados dos de outras empresas.
        </p>
      </div>
    </AuthLayout>
  );
}
