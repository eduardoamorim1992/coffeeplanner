import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, Sparkles, User, UsersRound } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  AuthField,
  AuthLayout,
  AuthMessage,
  AuthSubmit,
  authFieldClass,
  type AuthFeature,
} from "@/components/auth/AuthLayout";
import { getInviteInfo, nomeEmpresaPadrao, refreshOrgContext, type InviteInfo } from "@/lib/organization";
import { roleLabel } from "@/lib/teamDirectory";
import { LEGAL } from "@/lib/legal";
import { usePageTitle } from "@/hooks/usePageTitle";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FEATURES: readonly AuthFeature[] = [
  {
    icon: Sparkles,
    title: "14 dias grátis, sem cartão",
    text: "Use tudo com a sua equipe antes de decidir.",
  },
  {
    icon: UsersRound,
    title: "Convide a equipe por link",
    text: "Mande o link pelo WhatsApp ou e-mail; cada pessoa cria o próprio acesso.",
  },
  {
    icon: ShieldCheck,
    title: "Dados da empresa separados",
    text: "Só quem é da sua empresa vê as atividades, metas e indicadores dela.",
  },
];

type InviteState =
  | { status: "none" }
  | { status: "loading" }
  | { status: "ok"; info: InviteInfo }
  | { status: "invalid" };

/** Traduz as mensagens mais comuns do login do Supabase. */
function signupErrorMessage(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes("rate limit") || m.includes("too many")) {
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  }
  if (m.includes("invalid format") || m.includes("invalid email")) return "Digite um e-mail válido.";
  if (m.includes("password")) return "Escolha uma senha mais forte (mínimo de 8 caracteres).";
  if (m.includes("signups not allowed") || m.includes("disabled")) {
    return "O cadastro está desativado no momento. Fale com o suporte.";
  }
  return "Não foi possível criar a conta. Tente novamente.";
}

export default function Cadastro() {
  usePageTitle("Criar conta");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = (params.get("convite") || "").trim();

  const [invite, setInvite] = useState<InviteState>(token ? { status: "loading" } : { status: "none" });
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setInvite({ status: "none" });
      return;
    }
    let cancelled = false;
    setInvite({ status: "loading" });
    void getInviteInfo(token).then((info) => {
      if (cancelled) return;
      setInvite(info && info !== "unavailable" && info.valido ? { status: "ok", info } : { status: "invalid" });
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const byInvite = invite.status === "ok";

  const handleSubmit = async () => {
    setMessage("");
    const cleanNome = nome.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanNome) return setMessage("Informe seu nome.");
    if (!EMAIL_RE.test(cleanEmail)) return setMessage("Digite um e-mail válido.");
    if (password.length < 8) return setMessage("A senha precisa ter ao menos 8 caracteres.");
    if (!aceite) return setMessage("Para criar a conta, aceite os Termos de uso e a Política de privacidade.");

    setLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        // O banco lê estes dados no cadastro: usa o convite ou cria a empresa.
        // O cadastro não pede o nome da empresa: ela nasce com um nome provisório
        // ("Empresa de Ana"), que o administrador troca em Configurações → Empresa.
        // O aceite dos termos fica guardado na conta (versão e quando).
        data: {
          ...(byInvite ? { nome: cleanNome, convite: token } : { nome: cleanNome, empresa: nomeEmpresaPadrao(cleanNome) }),
          termos_versao: LEGAL.versao,
          termos_aceitos_em: new Date().toISOString(),
        },
        // O link de confirmação já abre a sessão: leva direto para o sistema.
        emailRedirectTo: `${window.location.origin}/app`,
      },
    });

    const alreadyRegistered =
      /already registered|already exists/i.test(error?.message || "") ||
      (Array.isArray(data?.user?.identities) && data.user.identities.length === 0);

    if (alreadyRegistered) {
      setLoading(false);
      setMessage("Já existe uma conta com este e-mail. Entre com ela ou use “Esqueceu a senha?” na tela de login.");
      return;
    }
    if (error || !data?.user) {
      setLoading(false);
      setMessage(signupErrorMessage(error?.message || ""));
      return;
    }

    if (data.session) {
      // Sem confirmação de e-mail: já entra no sistema.
      await refreshOrgContext();
      navigate("/app", { replace: true });
      return;
    }
    navigate("/cadastro/obrigado", { replace: true, state: { email: cleanEmail } });
  };

  return (
    <AuthLayout
      eyebrow={byInvite ? "Convite para a equipe" : "Teste grátis por 14 dias"}
      headline={byInvite ? "Sua equipe já está te esperando." : "Organize a rotina da sua equipe em minutos."}
      lead={
        byInvite
          ? "Crie seu acesso e veja as atividades, metas e a agenda junto com o seu time."
          : "Crie a conta da empresa, convide as pessoas e acompanhe atividades, metas e indicadores em um só lugar."
      }
      features={FEATURES}
    >
      {invite.status === "loading" ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-zinc-400">
          <Loader2 size={17} className="animate-spin" /> Conferindo o convite…
        </div>
      ) : (
        <>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            {byInvite ? `Entrar na ${invite.info.organizacao}` : "Crie sua conta"}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            {byInvite
              ? `Você foi convidado como ${roleLabel(invite.info.role)}. Crie seu acesso para começar.`
              : "14 dias grátis, sem cartão. Depois você convida a sua equipe."}
          </p>

          {invite.status === "invalid" ? (
            <div className="mt-5">
              <AuthMessage kind="error">
                Este convite expirou ou foi cancelado. Peça um novo link ao administrador da sua empresa, ou crie uma
                empresa nova abaixo.
              </AuthMessage>
            </div>
          ) : null}

          <form
            className="mt-6 space-y-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (!loading) void handleSubmit();
            }}
          >
            <AuthField id="cad-nome" label="Seu nome" icon={User}>
              <input
                id="cad-nome"
                type="text"
                placeholder="Nome e sobrenome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                autoComplete="name"
                autoFocus
                maxLength={120}
                className={authFieldClass}
              />
            </AuthField>

            <AuthField id="cad-email" label="E-mail de trabalho" icon={Mail}>
              <input
                id="cad-email"
                type="email"
                inputMode="email"
                placeholder="voce@empresa.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className={authFieldClass}
              />
            </AuthField>

            <AuthField id="cad-senha" label="Senha" icon={Lock} hint="Mínimo de 8 caracteres">
              <input
                id="cad-senha"
                type={showPassword ? "text" : "password"}
                placeholder="Crie uma senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                className={`${authFieldClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-zinc-500 hover:text-zinc-200"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </AuthField>

            <div className="flex items-start gap-2.5">
              <input
                id="cad-termos"
                type="checkbox"
                checked={aceite}
                onChange={(e) => setAceite(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-white/20 bg-white/5 accent-primary"
              />
              <label htmlFor="cad-termos" className="cursor-pointer text-sm leading-snug text-zinc-400">
                Li e aceito os{" "}
                <a
                  href="/termos"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-zinc-200 underline underline-offset-2 hover:text-white"
                >
                  Termos de uso
                </a>{" "}
                e a{" "}
                <a
                  href="/privacidade"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-zinc-200 underline underline-offset-2 hover:text-white"
                >
                  Política de privacidade
                </a>
                .
              </label>
            </div>

            {message ? <AuthMessage kind="error">{message}</AuthMessage> : null}

            <AuthSubmit loading={loading} loadingLabel="Criando a conta…">
              {byInvite ? "Criar meu acesso" : "Criar conta grátis"}
            </AuthSubmit>
          </form>

          <div className="my-6 h-px bg-white/[0.07]" />

          <p className="text-center text-sm text-zinc-400">
            Já tem conta?{" "}
            <Link to="/login" className="font-medium text-white hover:text-primary">
              Entrar
            </Link>
          </p>
          {!byInvite ? (
            <p className="mt-2 text-center text-xs text-zinc-500">
              Foi convidado por alguém? Abra o link que o administrador da sua empresa mandou.
            </p>
          ) : null}
        </>
      )}
    </AuthLayout>
  );
}
