import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ArrowRight, Loader2, MailCheck, ShieldCheck, type LucideIcon } from "lucide-react";
import { LoginMouseBackground } from "@/components/LoginMouseBackground";

export type AuthFeature = { icon: LucideIcon; title: string; text: string };

/** Moldura das telas de entrada (cadastro, confirmação): painel da marca + cartão. */
export function AuthLayout({
  eyebrow,
  headline,
  lead,
  features,
  children,
  below,
}: {
  eyebrow: string;
  headline: string;
  lead: string;
  features: readonly AuthFeature[];
  children: ReactNode;
  /** Conteúdo abaixo do cartão. */
  below?: ReactNode;
}) {
  return (
    <div className="dark relative flex min-h-[100dvh] w-full overflow-x-hidden bg-background text-foreground">
      <LoginMouseBackground />

      <aside className="relative z-10 hidden w-[52%] shrink-0 flex-col justify-between gap-10 border-r border-white/[0.06] bg-gradient-to-br from-black/40 via-black/20 to-transparent px-12 py-10 lg:flex xl:px-16 [@media(min-height:860px)]:py-14">
        <BrandLockup />

        <div className="max-w-lg">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
          <h2 className="text-[2.15rem] font-semibold leading-[1.15] tracking-tight text-white xl:text-[2.5rem]">
            {headline}
          </h2>
          <p className="mt-5 text-base leading-relaxed text-zinc-400">{lead}</p>

          <ul className="mt-8 space-y-4 [@media(min-height:860px)]:mt-10 [@media(min-height:860px)]:space-y-5">
            {features.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-primary">
                  <Icon size={18} strokeWidth={1.9} />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-zinc-400">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-zinc-500">
          © {new Date().getFullYear()} Coffe Planner. Todos os direitos reservados.
        </p>
      </aside>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="mb-10 lg:hidden">
          <BrandLockup />
        </div>

        <div className="login-card-enter w-full max-w-[420px] rounded-2xl border border-white/[0.08] bg-zinc-950/70 p-7 shadow-2xl shadow-black/60 backdrop-blur-xl sm:p-9">
          {children}
        </div>

        {below}
        <p className="mt-4 flex items-center gap-1.5 text-[11px] text-zinc-400">
          <ShieldCheck size={13} aria-hidden /> Conexão segura e criptografada
        </p>
        <p className="mt-2 flex gap-4 text-[11px] text-zinc-400">
          <Link to="/termos" className="hover:text-zinc-200">
            Termos de uso
          </Link>
          <Link to="/privacidade" className="hover:text-zinc-200">
            Privacidade
          </Link>
        </p>
      </main>
    </div>
  );
}

export function BrandLockup() {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="Coffe Planner — voltar ao site">
      <img
        src="/coffee.svg"
        alt=""
        width={40}
        height={40}
        decoding="async"
        className="h-10 w-10 rounded-xl object-contain shadow-lg shadow-black/50 ring-1 ring-white/10"
      />
      <span className="text-lg font-semibold tracking-tight text-white">Coffe Planner</span>
    </Link>
  );
}

export const authFieldClass =
  "h-11 w-full rounded-lg border border-white/10 bg-white/[0.04] pl-10 pr-3 text-sm text-foreground placeholder:text-zinc-500 transition-colors focus:border-primary/70 focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-primary/25";

/** Rótulo + ícone à esquerda; o campo vem em `children`. */
export function AuthField({
  id,
  label,
  icon: Icon,
  hint,
  children,
}: {
  id: string;
  label: string;
  icon: LucideIcon;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-zinc-200">
          {label}
        </label>
        {hint ? <span className="text-[11px] text-zinc-500">{hint}</span> : null}
      </div>
      <div className="relative">
        <Icon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
        {children}
      </div>
    </div>
  );
}

export function AuthMessage({ kind, children }: { kind: "error" | "success" | "info"; children: ReactNode }) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`flex gap-2 rounded-lg px-3 py-2.5 text-xs leading-relaxed ${
        kind === "success"
          ? "border border-emerald-800/60 bg-emerald-950/50 text-emerald-200"
          : kind === "error"
            ? "border border-red-900/60 bg-red-950/40 text-red-200"
            : "border border-white/10 bg-white/[0.04] text-zinc-300"
      }`}
    >
      {kind === "success" ? (
        <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
      ) : kind === "error" ? (
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      ) : null}
      <span>{children}</span>
    </div>
  );
}

export function AuthSubmit({
  loading,
  loadingLabel,
  children,
}: {
  loading: boolean;
  loadingLabel: string;
  children: ReactNode;
}) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="group flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-wait disabled:opacity-70"
    >
      {loading ? (
        <>
          <Loader2 size={17} className="animate-spin" />
          {loadingLabel}
        </>
      ) : (
        <>
          {children}
          <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
        </>
      )}
    </button>
  );
}
