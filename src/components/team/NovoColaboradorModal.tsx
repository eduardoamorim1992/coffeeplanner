import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, MessageCircle, UserPlus } from "lucide-react";
import { Modal, Field, inputClass } from "@/components/ui/Modal";
import { ActionButton } from "@/components/ui/ActionButton";
import { supabase } from "@/lib/supabase";
import { roleLabel, requestDirectoryRefresh } from "@/lib/teamDirectory";
import { whatsappShareUrl } from "@/lib/organization";
import { acrescimoAoCadastrar, formatarReais } from "@/lib/billing";
import { papeisQuePodeCriar } from "../../../api/_lib/roles";
import { mensagemDeAcesso } from "@/lib/colaborador";
import { markDelivered } from "@/lib/notificationCenter";
import { confirmDiscard } from "@/lib/uiStore";

type Criado = { nome: string; email: string; senha: string; warning?: string };

async function copiar(texto: string, ok: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(ok);
  } catch {
    toast.error("Não foi possível copiar. Selecione o texto e copie manualmente.");
  }
}

/**
 * Cadastro de colaborador pelo gestor: o servidor cria o login com uma senha
 * temporária (a pessoa troca no primeiro acesso) e a coloca na lista de quem
 * cadastrou.
 */
export function NovoColaboradorModal({
  open,
  onClose,
  myRole,
  pessoasNaEmpresa,
  mostrarCusto,
}: {
  open: boolean;
  onClose: () => void;
  myRole: string;
  /** Para mostrar quanto a mensalidade sobe (só para o admin, que paga). */
  pessoasNaEmpresa: number;
  mostrarCusto: boolean;
}) {
  const papeis = useMemo(() => papeisQuePodeCriar(myRole).filter((r) => r !== "admin"), [myRole]);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("assistente");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [criado, setCriado] = useState<Criado | null>(null);

  useEffect(() => {
    if (open) {
      setNome("");
      setEmail("");
      setRole(papeis.includes("assistente") ? "assistente" : papeis[papeis.length - 1] ?? "assistente");
      setError("");
      setCriado(null);
    }
  }, [open, papeis]);

  const acrescimo = acrescimoAoCadastrar(Math.max(1, pessoasNaEmpresa));

  async function onSubmit(e?: FormEvent) {
    e?.preventDefault();
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!nome.trim()) return setError("Informe o nome.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return setError("Informe um e-mail válido.");
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      const res = await fetch("/api/create-user", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ nome: nome.trim(), email: cleanEmail, role, senhaTemporaria: true, acompanhar: true }),
      });
      const payload = (await res.json().catch(() => null)) as {
        id?: string;
        error?: string;
        senhaTemporaria?: string;
        warning?: string;
      } | null;
      if (!res.ok || !payload?.senhaTemporaria) {
        setError(
          payload?.error ||
            (res.status === 404 || res.status >= 500
              ? "O servidor não respondeu. Tente de novo em alguns minutos."
              : "Não foi possível cadastrar.")
        );
        return;
      }
      // Quem cadastrou não precisa ser avisado de que a pessoa entrou.
      if (payload.id) markDelivered(`joined:${payload.id}`);
      setCriado({ nome: nome.trim(), email: cleanEmail, senha: payload.senhaTemporaria, warning: payload.warning });
      requestDirectoryRefresh();
    } catch {
      setError("Sem conexão com o servidor. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  const msg = criado ? mensagemDeAcesso(criado, window.location.origin) : "";
  const digitado = !criado && Boolean(nome.trim() || email.trim());

  async function requestClose() {
    if (busy || (digitado && !(await confirmDiscard()))) return;
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={() => void requestClose()}
      // A senha temporária só aparece aqui: Esc ou um clique fora não pode sumir com ela.
      dismissable={!criado}
      title={criado ? "Colaborador cadastrado" : "Cadastrar colaborador"}
      description={
        criado
          ? "Passe o acesso para a pessoa. A senha temporária não aparece de novo."
          : "A conta já nasce pronta para usar. A pessoa troca a senha no primeiro acesso e entra na sua lista."
      }
      footer={
        criado ? (
          <ActionButton variant="primary" onClick={onClose}>
            Concluir
          </ActionButton>
        ) : (
          <>
            <ActionButton onClick={onClose} disabled={busy}>
              Cancelar
            </ActionButton>
            <ActionButton variant="primary" icon={<UserPlus aria-hidden />} onClick={() => void onSubmit()} disabled={busy}>
              {busy ? "Cadastrando…" : "Cadastrar"}
            </ActionButton>
          </>
        )
      }
    >
      {criado ? (
        <div className="space-y-3">
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
            <div className="text-muted-foreground">{criado.nome} · {criado.email}</div>
            <div className="mt-2 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" aria-hidden />
              <code className="select-all rounded bg-background px-2 py-1 font-mono text-base tracking-wide">{criado.senha}</code>
              <button
                type="button"
                onClick={() => void copiar(criado.senha, "Senha copiada")}
                className="ml-auto rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Copiar senha temporária"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
          </div>
          {criado.warning ? <p className="text-xs text-amber-700 dark:text-amber-300">{criado.warning}</p> : null}
          <div className="flex flex-wrap gap-2">
            <ActionButton icon={<Copy aria-hidden />} onClick={() => void copiar(msg, "Mensagem copiada")}>
              Copiar mensagem
            </ActionButton>
            <a
              href={whatsappShareUrl(msg)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm text-foreground hover:bg-muted sm:h-8 sm:text-[13px]"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden />
              Enviar no WhatsApp
            </a>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <Field label="Nome" htmlFor="nc-nome">
            <input id="nc-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoComplete="off" className={inputClass} />
          </Field>
          <Field label="E-mail de trabalho" htmlFor="nc-email">
            <input
              id="nc-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
              className={inputClass}
            />
          </Field>
          <Field label="Cargo" htmlFor="nc-role">
            <select id="nc-role" value={role} onChange={(e) => setRole(e.target.value)} className={inputClass}>
              {papeis.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </Field>
          {mostrarCusto ? (
            <p className="rounded-md bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
              {acrescimo > 0
                ? `Este cadastro soma ${formatarReais(acrescimo)} à mensalidade da empresa.`
                : "Este cadastro está incluído no plano atual (gestor + até 3 colaboradores)."}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  );
}
