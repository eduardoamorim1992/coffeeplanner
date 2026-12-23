import { useState, useEffect, useRef } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { refreshOrgContext } from "@/lib/organization";
import { loginErrorMessage, resetErrorMessage } from "@/lib/authErrors";
import { LoginMouseBackground } from "@/components/LoginMouseBackground";
import { LoginTutorialLink } from "@/components/TutorialHelp";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  ShieldCheck,
  Target,
} from "lucide-react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_SEC = 60;

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"info" | "success" | "error">(
    "info"
  );
  const [cooldown, setCooldown] = useState(0);
  const cooldownTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const state = location.state as { message?: string } | null;
    if (state?.message) {
      setMessage(state.message);
      setMessageKind("success");
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate]);

  useEffect(() => {
    return () => {
      if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    };
  }, []);

  function startCooldown() {
    setCooldown(RESEND_COOLDOWN_SEC);
    if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    cooldownTimer.current = setInterval(() => {
      setCooldown((s) => {
        if (s <= 1) {
          if (cooldownTimer.current) clearInterval(cooldownTimer.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  const handleLogin = async () => {
    setMessage("");
    setMessageKind("info");

    if (!email.trim() || !password) {
      setMessageKind("error");
      setMessage("Informe e-mail e senha.");
      return;
    }

    setLoading(true);

    const cleanEmail = email.trim().toLowerCase();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });

    if (error) {
      setMessageKind("error");
      setMessage(loginErrorMessage(error));
      setLoading(false);
      return;
    }

    if (!data?.user) {
      setMessageKind("error");
      setMessage("Não foi possível entrar. Tente novamente.");
      setLoading(false);
      return;
    }

    let userData: {
      id: string;
      aprovado?: boolean | null;
      role?: string | null;
    } | null = null;

    const byId = await supabase
      .from("users")
      .select("id, aprovado, role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (byId.data) {
      userData = byId.data;
    } else {
      const byEmail = await supabase
        .from("users")
        .select("id, aprovado, role")
        .eq("email", cleanEmail)
        .maybeSingle();
      userData = byEmail.data;
    }

    if (!userData) {
      setMessageKind("error");
      setMessage("Conta não encontrada. Entre em contato com o administrador.");
      setLoading(false);
      return;
    }

    const pendente =
      userData.aprovado === false && userData.role !== "admin";

    if (pendente) {
      // Multiempresa: conta ainda sem empresa não espera aprovação; na próxima
      // tela ela cria a empresa ou usa um convite.
      const org = await refreshOrgContext();
      if (org.status === "ready" && org.context && !org.context.organization) {
        setLoading(false);
        navigate("/app");
        return;
      }
      await supabase.auth.signOut();
      setMessageKind("error");
      setMessage(
        "Sua conta ainda aguarda aprovação do administrador. Você receberá acesso quando for liberada."
      );
      setLoading(false);
      return;
    }

    setLoading(false);
    navigate("/app");
  };

  const handleForgotPassword = async () => {
    setMessage("");
    const clean = email.trim().toLowerCase();

    if (!clean) {
      setMessageKind("error");
      setMessage("Digite seu email acima e clique novamente em Esqueci minha senha.");
      return;
    }

    if (!EMAIL_RE.test(clean)) {
      setMessageKind("error");
      setMessage("Digite um email válido.");
      return;
    }

    if (cooldown > 0) {
      return;
    }

    setResetLoading(true);
    setMessageKind("info");

    const { error } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: `${window.location.origin}/definir-senha`,
    });

    setResetLoading(false);

    if (error) {
      setMessageKind("error");
      setMessage(resetErrorMessage(error));
      return;
    }

    setMessageKind("success");
    setMessage(
      "Se existir uma conta com esse email, enviamos um link para redefinir a senha. Confira a caixa de entrada e o spam. O link expira em poucas horas."
    );
    startCooldown();
  };

  const fieldClass =
    "h-11 w-full rounded-lg border border-white/10 bg-white/[0.04] pl-10 pr-3 text-sm text-foreground placeholder:text-zinc-500 transition-colors focus:border-primary/70 focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-primary/25";

  return (
    <div className="dark relative flex min-h-[100dvh] w-full overflow-x-hidden bg-background text-foreground">
      <LoginMouseBackground />

      {/* Painel da marca (telas largas) */}
      <aside className="relative z-10 hidden w-[52%] shrink-0 flex-col justify-between gap-10 border-r border-white/[0.06] bg-gradient-to-br from-black/40 via-black/20 to-transparent px-12 py-10 lg:flex xl:px-16 [@media(min-height:860px)]:py-14">
        <BrandLockup />

        <div className="max-w-lg">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Gestão de rotina e equipes
          </p>
          <h2 className="text-[2.15rem] font-semibold leading-[1.15] tracking-tight text-white xl:text-[2.5rem]">
            Planeje o dia, acompanhe a equipe e entregue mais.
          </h2>
          <p className="mt-5 text-base leading-relaxed text-zinc-400">
            Atividades, metas e indicadores da sua operação em um só lugar —
            do analista à diretoria.
          </p>

          <ul className="mt-8 space-y-4 [@media(min-height:860px)]:mt-10 [@media(min-height:860px)]:space-y-5">
            {FEATURES.map(({ icon: Icon, title, text }) => (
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

      {/* Formulário */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-8">
        <div className="mb-10 lg:hidden">
          <BrandLockup />
        </div>

        <div className="login-card-enter w-full max-w-[400px] rounded-2xl border border-white/[0.08] bg-zinc-950/70 p-7 shadow-2xl shadow-black/60 backdrop-blur-xl sm:p-9">
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Bem-vindo de volta
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Entre com seu e-mail e senha para acessar sua conta.
          </p>

          <form
            className="mt-7 space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!loading) void handleLogin();
            }}
          >
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="text-sm font-medium text-zinc-200">
                E-mail
              </label>
              <div className="relative">
                <Mail
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                />
                <input
                  id="login-email"
                  type="email"
                  inputMode="email"
                  placeholder="voce@empresa.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  autoFocus
                  className={fieldClass}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="text-sm font-medium text-zinc-200">
                  Senha
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  disabled={resetLoading || cooldown > 0}
                  className="text-xs font-medium text-primary hover:text-primary/80 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {resetLoading
                    ? "Enviando…"
                    : cooldown > 0
                      ? `Reenviar em ${cooldown}s`
                      : "Esqueceu a senha?"}
                </button>
              </div>
              <div className="relative">
                <Lock
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
                />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Sua senha"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className={`${fieldClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-zinc-500 hover:text-zinc-200"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            {message ? (
              <div
                role={messageKind === "error" ? "alert" : "status"}
                className={`flex gap-2 rounded-lg px-3 py-2.5 text-xs leading-relaxed ${
                  messageKind === "success"
                    ? "border border-emerald-800/60 bg-emerald-950/50 text-emerald-200"
                    : messageKind === "error"
                      ? "border border-red-900/60 bg-red-950/40 text-red-200"
                      : "border border-border bg-muted/50 text-zinc-300"
                }`}
              >
                {messageKind === "success" ? (
                  <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : messageKind === "error" ? (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                ) : null}
                <span>{message}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="group flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-wait disabled:opacity-70"
            >
              {loading ? (
                <>
                  <Loader2 size={17} className="animate-spin" />
                  Entrando…
                </>
              ) : (
                <>
                  Entrar
                  <ArrowRight size={17} className="transition-transform group-hover:translate-x-0.5" />
                </>
              )}
            </button>
          </form>

          <div className="my-6 h-px bg-white/[0.07]" />

          <p className="text-center text-sm text-zinc-400">
            Ainda não usa o Coffe Planner?{" "}
            <Link to="/cadastro" className="font-medium text-white hover:text-primary">
              Criar conta grátis
            </Link>
          </p>
        </div>

        <div className="mt-6 w-full max-w-[400px] text-xs [&_button]:text-xs [&_button]:text-zinc-500 [&_button]:no-underline [&_button:hover]:text-zinc-300">
          <LoginTutorialLink />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-zinc-600">
          <ShieldCheck size={13} /> Conexão segura e criptografada
        </p>
        <p className="mt-2 flex gap-4 text-[11px] text-zinc-600">
          <Link to="/termos" className="hover:text-zinc-400">
            Termos de uso
          </Link>
          <Link to="/privacidade" className="hover:text-zinc-400">
            Privacidade
          </Link>
        </p>
      </main>
    </div>
  );
}

const FEATURES = [
  {
    icon: CalendarCheck,
    title: "Agenda e tarefas do dia",
    text: "Calendário mensal e semanal com prioridades, lembretes e recorrência.",
  },
  {
    icon: BarChart3,
    title: "Indicadores da equipe",
    text: "Taxa de conclusão, ranking e alertas para gestores acompanharem em tempo real.",
  },
  {
    icon: Target,
    title: "Metas e OKRs",
    text: "Objetivos e resultados-chave conectados à rotina de cada colaborador.",
  },
] as const;

function BrandLockup() {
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
