import { useState } from "react";
import { Link } from "react-router-dom";
import { Building2, Link2, LogOut, PauseCircle, ShieldCheck, Sparkles, UsersRound } from "lucide-react";
import { supabase } from "@/lib/supabase";
import {
  AuthField,
  AuthLayout,
  AuthMessage,
  AuthSubmit,
  authFieldClass,
  type AuthFeature,
} from "@/components/auth/AuthLayout";
import { acceptInvite, createOrganization, extractInviteToken } from "@/lib/organization";
import { usePageTitle } from "@/hooks/usePageTitle";

const FEATURES: readonly AuthFeature[] = [
  { icon: Building2, title: "Um espaço por empresa", text: "Cada empresa vê só as próprias pessoas e atividades." },
  { icon: UsersRound, title: "Equipe por convite", text: "O administrador gera um link e cada pessoa cria o acesso." },
  { icon: ShieldCheck, title: "Dados protegidos", text: "As regras de acesso ficam no banco, não só na tela." },
];

async function signOut() {
  await supabase.auth.signOut();
  window.location.replace("/login");
}

/** Conta sem empresa (criar ou entrar por convite) ou empresa suspensa. */
export default function SemEmpresa({ kind }: { kind: "sem-empresa" | "suspensa" }) {
  usePageTitle(kind === "suspensa" ? "Acesso suspenso" : "Escolha a sua empresa");
  const [mode, setMode] = useState<"criar" | "convite">("criar");
  const [nome, setNome] = useState("");
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  if (kind === "suspensa") {
    return (
      <AuthLayout
        eyebrow="Acesso suspenso"
        headline="Os dados da sua empresa estão guardados."
        lead="Assim que o acesso for reativado, tudo volta como estava: atividades, metas e histórico."
        features={FEATURES}
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/10 text-amber-400">
          <PauseCircle className="h-6 w-6" aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">O acesso da sua empresa está suspenso</h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Enquanto isso, ninguém da empresa consegue abrir o sistema. Fale com o administrador da sua empresa ou com a
          equipe do Coffe Planner para reativar.
        </p>
        <Link
          to="/contato"
          className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110"
        >
          Falar com a equipe Coffe Planner
        </Link>
        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
        >
          <LogOut size={16} aria-hidden /> Sair da conta
        </button>
      </AuthLayout>
    );
  }

  const submit = async () => {
    setMessage("");
    setLoading(true);
    try {
      if (mode === "criar") {
        if (!nome.trim()) throw new Error("Informe o nome da empresa.");
        await createOrganization(nome.trim());
      } else {
        const token = extractInviteToken(link);
        if (!token) throw new Error("Cole o link de convite completo que você recebeu.");
        await acceptInvite(token);
      }
      // Recarrega para todas as telas lerem a empresa nova.
      window.location.replace("/app");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Não foi possível concluir.");
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Primeiro acesso"
      headline="Falta só ligar a sua conta a uma empresa."
      lead="Crie a sua empresa para começar o teste grátis, ou entre na empresa que te convidou."
      features={FEATURES}
    >
      <h1 className="text-2xl font-semibold tracking-tight text-white">Escolha a sua empresa</h1>
      <p className="mt-1.5 text-sm text-zinc-400">Sua conta ainda não está em nenhuma empresa.</p>

      <div role="tablist" aria-label="Como continuar" className="mt-6 grid grid-cols-2 rounded-lg border border-white/10 bg-white/[0.03] p-1">
        {(
          [
            ["criar", "Criar empresa", Sparkles],
            ["convite", "Tenho um convite", Link2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={mode === id}
            onClick={() => {
              setMode(id);
              setMessage("");
            }}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors ${
              mode === id ? "bg-white/10 text-white" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Icon size={15} aria-hidden /> {label}
          </button>
        ))}
      </div>

      <form
        className="mt-5 space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!loading) void submit();
        }}
      >
        {mode === "criar" ? (
          <AuthField id="se-nome" label="Nome da empresa" icon={Building2}>
            <input
              id="se-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: Transportes Andrade"
              autoComplete="organization"
              autoFocus
              maxLength={120}
              className={authFieldClass}
            />
          </AuthField>
        ) : (
          <AuthField id="se-link" label="Link do convite" icon={Link2}>
            <input
              id="se-link"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="Cole aqui o link que você recebeu"
              autoComplete="off"
              autoFocus
              className={authFieldClass}
            />
          </AuthField>
        )}

        {message ? <AuthMessage kind="error">{message}</AuthMessage> : null}

        <AuthSubmit loading={loading} loadingLabel="Um momento…">
          {mode === "criar" ? "Criar empresa e começar" : "Entrar na empresa"}
        </AuthSubmit>
      </form>

      <button
        type="button"
        onClick={() => void signOut()}
        className="mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg text-sm text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
      >
        <LogOut size={16} aria-hidden /> Sair da conta
      </button>
    </AuthLayout>
  );
}
