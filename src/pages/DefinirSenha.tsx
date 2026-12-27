import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { EmailOtpType } from "@supabase/supabase-js";
import { Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { AuthField, AuthMessage, AuthSubmit, authFieldClass } from "@/components/auth/AuthLayout";
import { LoginMouseBackground } from "@/components/LoginMouseBackground";
import { usePageTitle } from "@/hooks/usePageTitle";
import { newPasswordErrorMessage } from "@/lib/authErrors";
import { changePassword } from "@/lib/changePassword";
import { supabase } from "@/lib/supabase";

/**
 * Processa o retorno do e-mail de recuperação (código, token_hash na consulta
 * ou sessão no hash). Sem sessão válida, trocar a senha falha.
 */
async function establishRecoverySession(): Promise<boolean> {
  const cleanUrl = () => window.history.replaceState({}, document.title, "/definir-senha");
  try {
    const search = new URL(window.location.href).searchParams;

    if (search.get("code")) {
      const { error } = await supabase.auth.exchangeCodeForSession(window.location.href);
      if (error) throw error;
      cleanUrl();
      return true;
    }

    const token_hash = search.get("token_hash");
    const type = search.get("type") as EmailOtpType | null;
    if (token_hash && type) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash });
      if (error) throw error;
      cleanUrl();
      return true;
    }

    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    if (access_token && refresh_token) {
      const { error } = await supabase.auth.setSession({ access_token, refresh_token });
      if (error) throw error;
      cleanUrl();
      return true;
    }

    const { data } = await supabase.auth.getSession();
    return data.session !== null;
  } catch (err) {
    console.error("definir senha:", err);
    return false;
  }
}

export default function DefinirSenha() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">("checking");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  // Conta criada pelo gestor com senha temporária: troca no primeiro acesso.
  const [primeiroAcesso, setPrimeiroAcesso] = useState(false);
  usePageTitle(primeiroAcesso ? "Crie sua senha" : "Nova senha");

  const initSession = useCallback(async () => {
    const ok = await establishRecoverySession();
    // A sessão pode ter sido aberta pelo aviso abaixo enquanto isto rodava.
    setStatus((s) => (ok ? "ready" : s === "ready" ? s : "invalid"));
    if (!ok) return;
    const { data } = await supabase.auth.getUser();
    setPrimeiroAcesso(data.user?.user_metadata?.senha_temporaria === true);
  }, []);

  useEffect(() => {
    void initSession();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN" || event === "INITIAL_SESSION")) {
        setStatus("ready");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [initSession]);

  async function salvar() {
    setMessage("");
    if (senha.length < 8) return setMessage("Use pelo menos 8 caracteres.");
    if (senha !== confirmacao) return setMessage("As duas senhas precisam ser iguais.");

    setLoading(true);
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      setLoading(false);
      setStatus("invalid");
      return;
    }
    const { error, others } = await changePassword(senha);
    if (error) {
      setLoading(false);
      setMessage(newPasswordErrorMessage(error));
      return;
    }
    if (primeiroAcesso) {
      // Continua com a sessão aberta e segue para o sistema.
      navigate("/app", { replace: true });
      return;
    }
    // Quem esqueceu a senha pode ter perdido um aparelho: aqui, todos saem da conta.
    await supabase.auth.signOut({ scope: "global" });
    const left = others === null ? " Não deu para tirar os outros aparelhos dos avisos: confira em Configurações → Notificações." : "";
    navigate("/login", { replace: true, state: { message: `Senha alterada. Entre com a nova senha.${left}` } });
  }

  const field = (id: string, label: string, value: string, onChange: (v: string) => void, autoFocus = false) => (
    <AuthField id={id} label={label} icon={Lock}>
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="new-password"
        autoFocus={autoFocus}
        className={`${authFieldClass} pr-11`}
      />
      {autoFocus ? (
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-zinc-400 hover:text-zinc-200"
          aria-label={show ? "Ocultar as senhas" : "Mostrar as senhas"}
        >
          {show ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
        </button>
      ) : null}
    </AuthField>
  );

  return (
    <div className="dark relative flex min-h-[100dvh] w-full items-center justify-center overflow-hidden bg-background px-4 text-foreground">
      <LoginMouseBackground />
      <main className="relative z-10 w-full max-w-[420px] rounded-2xl border border-white/[0.08] bg-zinc-950/70 p-7 shadow-2xl shadow-black/60 backdrop-blur-xl sm:p-9">
        {status === "checking" ? (
          <p role="status" className="flex items-center justify-center gap-2 py-6 text-sm text-zinc-400">
            <Loader2 size={17} className="animate-spin" aria-hidden /> Conferindo o link…
          </p>
        ) : status === "invalid" ? (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-white">Este link não vale mais</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Ele expirou ou já foi usado. Na tela de login, digite seu e-mail e toque em “Esqueceu a senha?” para receber
              outro.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110"
            >
              Ir para o login
            </Link>
          </>
        ) : (
          <>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              {primeiroAcesso ? "Crie sua senha" : "Nova senha"}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-400">
              {primeiroAcesso
                ? "Troque a senha temporária por uma só sua, com pelo menos 8 caracteres."
                : "Use pelo menos 8 caracteres. Depois, entre com a senha nova."}
            </p>
            <form
              className="mt-6 space-y-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!loading) void salvar();
              }}
            >
              {field("ds-senha", "Nova senha", senha, setSenha, true)}
              {field("ds-confirma", "Repita a nova senha", confirmacao, setConfirmacao)}
              {message ? <AuthMessage kind="error">{message}</AuthMessage> : null}
              <AuthSubmit loading={loading} loadingLabel="Salvando…">
                {primeiroAcesso ? "Salvar e entrar" : "Salvar nova senha"}
              </AuthSubmit>
            </form>
          </>
        )}
      </main>
    </div>
  );
}
