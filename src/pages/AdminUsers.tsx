import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { supabase } from "@/lib/supabase";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { CheckCircle2, Clock, Link2, Plus, Search, Trash2, UserPlus, UsersRound, X } from "lucide-react";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { EmptyState } from "@/components/ui/Card";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { MANAGER_ROLES, initials, roleLabel } from "@/lib/teamDirectory";
import { confirmAction, confirmDiscard } from "@/lib/uiStore";
import type { UserManagerRow, UserRow } from "@/types/db";
import { LeadsPanel } from "@/components/LeadsPanel";
import { OrganizationsPanel } from "@/components/admin/OrganizationsPanel";
import { rpcErrorMessage, useOrgContext } from "@/lib/organization";

const ROLES = [
  "assistente",
  "analista",
  "coordenador",
  "supervisor",
  "gerente",
  "diretor",
  "admin",
];

type ManagerOption = { id: string; nome: string };

type AdminTab = "usuarios" | "aprovacoes" | "empresas" | "contatos";
const ADMIN_TAB_LABEL: Record<AdminTab, string> = {
  usuarios: "Usuários",
  aprovacoes: "Aprovações",
  empresas: "Empresas",
  contatos: "Contatos comerciais",
};


type LastLogin = { lastSignInAt: string | null; createdAt: string | null };

function formatWhen(iso: string): { quando: string; days: number } {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  const quando = d
    .toLocaleString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
    .replace(", ", " às ");
  return { quando, days };
}

function haDias(days: number): string {
  return days <= 0 ? "hoje" : days === 1 ? "há 1 dia" : `há ${days} dias`;
}

/**
 * Linhas de "último uso" (public.users.last_seen_at) e "último login"
 * (Auth). Fica em âmbar se a atividade mais recente tem mais de 30 dias.
 */
function describeAccess(
  lastSeenAt: string | null | undefined,
  info: LastLogin | undefined
): { lines: string[]; stale: boolean } | null {
  const lines: string[] = [];
  const recent: number[] = [];

  if (lastSeenAt) {
    const { quando, days } = formatWhen(lastSeenAt);
    lines.push(`Último uso: ${quando} (${haDias(days)})`);
    recent.push(days);
  }
  if (info?.lastSignInAt) {
    const { quando, days } = formatWhen(info.lastSignInAt);
    lines.push(`Último login: ${quando} (${haDias(days)})`);
    recent.push(days);
  } else if (info && !lastSeenAt) {
    return { lines: ["Nunca entrou no sistema"], stale: true };
  }

  if (lines.length === 0) return null;
  return { lines, stale: Math.min(...recent) > 30 };
}

type DeleteTarget = { id: string; nome?: string | null; email?: string | null };

/** Confirmação de exclusão: exige digitar o e-mail (ou nome) do usuário. */
function DeleteUserDialog({
  target,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  target: DeleteTarget;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  const expected = String(target.email || target.nome || "").trim().toLowerCase();
  const matches = expected !== "" && typed.trim().toLowerCase() === expected;

  return (
    <Modal
      open
      role="alertdialog"
      onClose={() => {
        if (!busy) onCancel();
      }}
      title={`Excluir a conta de ${target.nome || "usuário"}?`}
      description="Remove o login, o perfil e todos os dados dessa pessoa: atividades, metas, anotações, vínculos com gestores, compartilhamentos e conexão com o Outlook. Não dá para desfazer."
      footer={
        <>
          <ActionButton onClick={onCancel} disabled={busy}>
            Cancelar
          </ActionButton>
          <ActionButton
            type="submit"
            form="delete-user-form"
            variant="primary"
            disabled={!matches || busy}
            className="bg-red-600 text-white shadow-none hover:bg-red-600/90"
          >
            {busy ? "Excluindo…" : "Excluir definitivamente"}
          </ActionButton>
        </>
      }
    >
      <form
        id="delete-user-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (matches && !busy) onConfirm();
        }}
        className="space-y-3"
      >
        <Field
          label={
            <>
              Para confirmar, digite <span className="break-all font-mono">{expected}</span>
            </>
          }
          htmlFor="delete-user-confirm"
        >
          <input
            id="delete-user-confirm"
            data-autofocus
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className={inputClass}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

/** Menu de gestores. Fica por cima da tabela (não é cortado pela rolagem). */
function AddManagerMenu({
  candidates,
  onPick,
}: {
  candidates: ManagerOption[];
  onPick: (managerId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) =>
      Boolean(btnRef.current?.contains(t as Node) || menuRef.current?.contains(t as Node));
    const onDown = (e: MouseEvent) => {
      if (!inside(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onScroll = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const width = 224;
      const height = Math.min(208, Math.max(1, candidates.length) * 36 + 8);
      const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
      const top = window.innerHeight - r.bottom < height + 12 ? Math.max(8, r.top - height - 4) : r.bottom + 4;
      setPos({ top, left });
    }
    setOpen(true);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={toggle}
        className="inline-flex h-7 items-center gap-1 rounded-md border border-dashed border-border px-2 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
      >
        <Plus className="h-3 w-3" aria-hidden /> Gestor
      </button>
      {open && pos
        ? createPortal(
            <ul
              ref={menuRef}
              role="listbox"
              aria-label="Escolher gestor"
              style={{ position: "fixed", top: pos.top, left: pos.left, width: 224 }}
              className="z-[300] max-h-52 overflow-auto rounded-md border border-border bg-popover py-1 text-popover-foreground shadow-lg"
            >
              {candidates.length === 0 ? (
                <li className="px-3 py-2 text-xs text-muted-foreground">Nenhum gestor disponível</li>
              ) : (
                candidates.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={false}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] transition-colors hover:bg-muted"
                      onClick={() => {
                        onPick(m.id);
                        setOpen(false);
                      }}
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
                        {initials(m.nome)}
                      </span>
                      <span className="truncate">{m.nome}</span>
                    </button>
                  </li>
                ))
              )}
            </ul>,
            document.body
          )
        : null}
    </>
  );
}

export default function AdminUsers() {
  const navigate = useNavigate();

  const [users, setUsers] = useState<UserRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [relations, setRelations] = useState<UserManagerRow[]>([]);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("assistente");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  /** Filtro da lista (não confundir com email do formulário de novo usuário) */
  const [listSearch, setListSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [newLeads, setNewLeads] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();

  // Avisos de sucesso viram notificação rápida.
  useEffect(() => {
    if (!successMessage) return;
    toast.success(successMessage);
    setSuccessMessage("");
  }, [successMessage]);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  /** Último login por id do Auth e por e-mail (vem de /api/users-last-login). */
  const [lastLogins, setLastLogins] = useState<{
    byAuthId: Map<string, LastLogin>;
    byEmail: Map<string, LastLogin>;
  } | null>(null);
  const [lastLoginError, setLastLoginError] = useState("");

  async function loadLastLogins() {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch("/api/users-last-login", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(String(res.status));
      const payload = (await res.json()) as {
        users: Array<{ authId: string; email: string | null } & LastLogin>;
      };
      const byAuthId = new Map<string, LastLogin>();
      const byEmail = new Map<string, LastLogin>();
      for (const u of payload.users || []) {
        const info = { lastSignInAt: u.lastSignInAt, createdAt: u.createdAt };
        byAuthId.set(u.authId, info);
        if (u.email) byEmail.set(u.email, info);
      }
      setLastLogins({ byAuthId, byEmail });
      setLastLoginError("");
    } catch {
      setLastLoginError("Não foi possível carregar o último login de cada pessoa.");
    }
  }

  function lastLoginOf(u: { id: string; auth_id?: string | null; email?: string | null }) {
    if (!lastLogins) return undefined;
    return (
      (u.auth_id && lastLogins.byAuthId.get(u.auth_id)) ||
      lastLogins.byAuthId.get(u.id) ||
      (u.email ? lastLogins.byEmail.get(String(u.email).trim().toLowerCase()) : undefined)
    );
  }

  /** id (Auth) de quem está logado — não mostramos "Excluir" na própria conta. */
  const [myAuthId, setMyAuthId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyAuthId(data.user?.id ?? null));
  }, []);

  function isMe(u: { id: string; auth_id?: string | null }) {
    return !!myAuthId && (u.id === myAuthId || u.auth_id === myAuthId);
  }

  // 🔥 EXCLUIR CONTA (via API do servidor; só admin)
  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    setDeleting(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch("/api/delete-user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ userId: deleteTarget.id }),
      });
      const payload = (await res.json().catch(() => null)) as
        | { error?: string; warning?: string }
        | null;
      if (!res.ok) {
        setErrorMessage(
          payload?.error ||
            (res.status === 404 || res.status >= 500
              ? "O servidor não respondeu. Tente de novo em alguns minutos."
              : "Não foi possível excluir a conta.")
        );
        return;
      }
      setSuccessMessage(
        payload?.warning || `Conta de ${deleteTarget.nome || deleteTarget.email || "usuário"} excluída.`
      );
      setDeleteTarget(null);
      await loadData();
    } catch {
      setErrorMessage("Erro de conexão ao excluir a conta.");
    } finally {
      setDeleting(false);
    }
  }

  // 🔥 LOAD
  const loadData = useCallback(async () => {
    const [people, links] = await Promise.all([
      supabase.from("users").select("*").order("nome"),
      supabase.from("user_managers").select("*"),
    ]);
    setLoaded(true);
    if (people.error || links.error) {
      // A lista que já estava na tela continua lá.
      setErrorMessage("Não foi possível carregar as pessoas. Atualize a página para tentar de novo.");
      return;
    }
    setUsers(people.data);
    setRelations(links.data);
  }, []);

  useEffect(() => {
    void loadData();
    void loadLastLogins();
  }, [loadData]);

  function validateForm() {
    if (!nome.trim()) {
      return "Informe o nome";
    }

    if (!email.trim()) {
      return "Informe o e-mail";
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(email.trim())) {
      return "Informe um e-mail válido";
    }

    if (!password.trim()) {
      return "Informe a senha";
    }

    if (password.length < 8) {
      return "A senha deve ter pelo menos 8 caracteres";
    }

    return "";
  }

  // 🔥 CRIAR USUÁRIO
  async function handleCreateUser() {
    setErrorMessage("");
    setSuccessMessage("");

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setLoading(true);

    try {
      // Criação no servidor: não troca a sessão do admin no navegador.
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const res = await fetch("/api/create-user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nome: nome.trim(),
          email: email.trim().toLowerCase(),
          password,
          role,
        }),
      });
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;

      if (!res.ok) {
        setErrorMessage(
          payload?.error ||
            (res.status === 404 || res.status >= 500
              ? "O servidor não respondeu. Tente de novo em alguns minutos."
              : "Não foi possível criar o usuário.")
        );
        return;
      }

      setSuccessMessage(`Usuário ${nome.trim()} criado e já aprovado.`);
      setCreateOpen(false);
      setNome("");
      setEmail("");
      setPassword("");
      setRole("assistente");
      loadData();
    } catch (err) {
      console.error(err);
      setErrorMessage("Erro de conexão ao criar o usuário.");
    } finally {
      setLoading(false);
    }
  }

  async function approveUser(user: { id: string; email?: string | null; nome?: string | null }) {
    setErrorMessage("");
    setSuccessMessage("");
    const { error } = await supabase
      .from("users")
      .update({ aprovado: true })
      .eq("id", user.id);
    if (error) {
      setErrorMessage(rpcErrorMessage(error, "Não foi possível aprovar. Tente de novo."));
      return;
    }

    const email = String(user.email || "").trim().toLowerCase();
    const nome = String(user.nome || "").trim();
    let notifyError = "";
    if (email) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData.session?.access_token;
        const notifyRes = await fetch("/api/notify-user-approved", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({ email, nome }),
        });
        if (!notifyRes.ok) {
          const payload = await notifyRes
            .json()
            .catch(() => null as { error?: string } | null);
          notifyError =
            payload?.error || "Usuário aprovado, mas falhou ao enviar e-mail.";
        }
      } catch {
        notifyError = "Usuário aprovado, mas houve erro de conexão ao enviar e-mail.";
      }
    } else {
      notifyError = "Usuário aprovado, mas sem e-mail válido para notificação.";
    }

    if (notifyError) {
      setErrorMessage(notifyError);
      setSuccessMessage("Usuário aprovado.");
    } else {
      setSuccessMessage("Usuário aprovado e notificado por e-mail.");
    }
    loadData();
  }

  // O banco recusa com uma mensagem legível (ex.: tirar o último admin da empresa).
  async function updateRole(u: UserRow, newRole: string) {
    const id = u.id;
    // Virar ou deixar de ser admin muda tudo o que a pessoa vê: um toque errado na lista não basta.
    if (newRole === "admin" || u.role === "admin") {
      const gives = newRole === "admin";
      const ok = await confirmAction({
        title: gives ? `Tornar ${u.nome} administrador?` : isMe(u) ? "Deixar de ser administrador?" : `Tirar ${u.nome} da administração?`,
        description: gives
          ? "Administradores veem e alteram as atividades de todos, mudam cargos, excluem contas e cuidam do pagamento."
          : isMe(u)
            ? "Você perde o acesso a esta tela. Só outro administrador pode devolver."
            : "A pessoa deixa de ver a empresa toda, e os convites que ela criou param de valer.",
        confirmLabel: gives ? "Tornar administrador" : "Confirmar",
        tone: gives ? undefined : "danger",
      });
      if (!ok) return;
    }
    setErrorMessage("");
    const { error } = await supabase
      .from("users")
      .update({ role: newRole })
      .eq("id", id);
    if (error) setErrorMessage(rpcErrorMessage(error, "Não foi possível mudar o papel. Tente de novo."));
    else setSuccessMessage("Papel alterado");

    void loadData();
  }

  async function addManager(userId: string, managerId: string) {
    if (!managerId) return;
    setErrorMessage("");
    const { error } = await supabase.from("user_managers").insert({
      user_id: userId,
      manager_id: managerId,
    });
    if (error) setErrorMessage(rpcErrorMessage(error, "Não foi possível adicionar o gestor. Tente de novo."));
    else setSuccessMessage("Gestor adicionado");

    void loadData();
  }

  async function removeManager(userId: string, managerId: string) {
    setErrorMessage("");
    const { error } = await supabase
      .from("user_managers")
      .delete()
      .eq("user_id", userId)
      .eq("manager_id", managerId);
    if (error) setErrorMessage(rpcErrorMessage(error, "Não foi possível remover o gestor. Tente de novo."));
    else setSuccessMessage("Gestor removido");

    void loadData();
  }

  // 🔥 PEGAR GESTORES
  function getManagers(userId: string) {
    return relations
      .filter((r) => r.user_id === userId)
      .map((r) => r.manager_id);
  }

  const filteredUsers = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const nomeStr = String(u.nome ?? "").toLowerCase();
      const emailStr = String(u.email ?? "").toLowerCase();
      return nomeStr.includes(q) || emailStr.includes(q);
    });
  }, [users, listSearch]);

  const pendentesAprovacao = useMemo(
    () => users.filter((u) => u.aprovado === false),
    [users]
  );

  // Dono da plataforma vê as empresas e os contatos comerciais. Sem a migração
  // multiempresa ("unavailable"), vale o comportamento antigo: todo admin vê
  // os contatos, e não há aba de empresas.
  const org = useOrgContext();
  const isPlatformAdmin = org.status === "ready" && Boolean(org.context?.isPlatformAdmin);
  const showLeads = isPlatformAdmin || org.status === "unavailable";
  const companyName = org.context?.organization?.nome ?? "";
  const allowedTabs: AdminTab[] = [
    "usuarios",
    "aprovacoes",
    ...(isPlatformAdmin ? (["empresas"] as AdminTab[]) : []),
    ...(showLeads ? (["contatos"] as AdminTab[]) : []),
  ];
  const requested = (searchParams.get("aba") || "usuarios") as AdminTab;
  const tab: AdminTab = allowedTabs.includes(requested) ? requested : "usuarios";
  const setTab = (t: AdminTab) => setSearchParams(t === "usuarios" ? {} : { aba: t }, { replace: true });

  async function closeCreate() {
    if (loading || ((nome.trim() || email.trim() || password) && !(await confirmDiscard()))) return;
    setCreateOpen(false);
    setNome("");
    setEmail("");
    setPassword("");
    setErrorMessage("");
  }

  const selectCls =
    "h-9 rounded-md sm:h-8 border border-input bg-background px-2 text-[13px] text-foreground outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 [color-scheme:light] dark:[color-scheme:dark]";

  /* As mesmas peças na tabela (computador) e nos cartões (celular). */
  const person = (u: UserRow) => (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-semibold text-muted-foreground" aria-hidden>
        {initials(u.nome)}
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium">{u.nome}</span>
          {isMe(u) ? <span className="text-xs text-muted-foreground">(você)</span> : null}
          {u.aprovado === false ? (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">Pendente</span>
          ) : null}
        </div>
        <div className="break-all text-xs text-muted-foreground">{u.email}</div>
      </div>
    </div>
  );

  const roleSelect = (u: UserRow) => (
    <select value={u.role} onChange={(e) => void updateRole(u, e.target.value)} aria-label={`Papel de ${u.nome}`} className={selectCls}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {roleLabel(r)}
        </option>
      ))}
    </select>
  );

  const managers = (u: UserRow) => {
    const ids = getManagers(u.id);
    return (
      <div className="flex flex-wrap items-center gap-1">
        {ids.map((id) => {
          const name = users.find((x) => x.id === id)?.nome || "Pessoa removida";
          return (
            <span key={id} className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-muted/50 pl-2 pr-0.5 text-xs sm:h-7">
              {name}
              <button
                type="button"
                onClick={() => void removeManager(u.id, id)}
                aria-label={`Remover ${name} dos gestores de ${u.nome}`}
                className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400 sm:p-1"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          );
        })}
        <AddManagerMenu
          candidates={users
            .filter((x) => x.id !== u.id && MANAGER_ROLES.includes(x.role) && !ids.includes(x.id))
            .map((x) => ({ id: x.id, nome: x.nome }))}
          onPick={(managerId) => void addManager(u.id, managerId)}
        />
      </div>
    );
  };

  const access = (u: UserRow) => {
    const acc = describeAccess(u.last_seen_at, lastLoginOf(u));
    return acc ? (
      <div className={`space-y-0.5 text-xs ${acc.stale ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>
        {acc.lines.map((line) => (
          <div key={line} className="xl:whitespace-nowrap">
            {line}
          </div>
        ))}
      </div>
    ) : (
      <span className="text-xs text-muted-foreground">Sem registro</span>
    );
  };

  const deleteButton = (u: UserRow) =>
    isMe(u) ? null : (
      <button
        type="button"
        onClick={() => {
          setErrorMessage("");
          setDeleteTarget(u);
        }}
        aria-label={`Excluir a conta de ${u.nome}`}
        title="Excluir conta"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-700 dark:hover:text-red-400 sm:h-8 sm:w-8"
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </button>
    );

  return (
    <AppShell crumbs={[{ label: "Administração", to: "/admin/users" }, ADMIN_TAB_LABEL[tab]]}>
      <PageHeader
        title="Administração"
        description={
          isPlatformAdmin
            ? `Pessoas${companyName ? ` da ${companyName}` : ""}, aprovações, empresas clientes e contatos comerciais.`
            : showLeads
              ? "Usuários, papéis e gestores, aprovações de cadastro e contatos comerciais."
              : `Pessoas, papéis e gestores${companyName ? ` da ${companyName}` : ""} e aprovações de cadastro.`
        }
        actions={
          tab === "usuarios" ? (
            <>
              <ActionButton onClick={() => navigate("/configuracoes?aba=empresa")} icon={<Link2 aria-hidden />}>
                Convidar por link
              </ActionButton>
              <ActionButton
                variant="primary"
                onClick={() => {
                  setErrorMessage("");
                  setCreateOpen(true);
                }}
                icon={<UserPlus aria-hidden />}
              >
                Novo usuário
              </ActionButton>
            </>
          ) : null
        }
      />

      <div role="tablist" aria-label="Seções da administração" className="flex gap-5 overflow-x-auto overflow-y-hidden border-b border-border">
        {(
          [
            ["usuarios", "Usuários", users.length, "muted"],
            ["aprovacoes", "Aprovações", pendentesAprovacao.length, "warning"],
            ["empresas", "Empresas", 0, "muted"],
            ["contatos", "Contatos comerciais", newLeads, "primary"],
          ] as const
        )
          .filter(([id]) => allowedTabs.includes(id))
          .map(([id, label, count, tone]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-sm font-medium transition-colors ${
              tab === id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {label}
            {count > 0 ? (
              <span
                className={`rounded px-1.5 text-[11px] tabular-nums ${
                  tone === "warning"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
                    : tone === "primary"
                      ? "bg-primary/15 text-primary"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {count}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {errorMessage && !createOpen && !deleteTarget ? (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <span className="flex-1">{errorMessage}</span>
          <button type="button" onClick={() => setErrorMessage("")} aria-label="Fechar aviso" className="rounded p-0.5 hover:bg-red-500/10">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ) : null}

      {tab === "usuarios" ? (
        <>
          {pendentesAprovacao.length > 0 ? (
            <button
              type="button"
              onClick={() => setTab("aprovacoes")}
              className="flex w-full items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-left text-sm text-amber-800 transition-colors hover:bg-amber-500/10 dark:text-amber-300"
            >
              <Clock className="h-4 w-4 shrink-0" aria-hidden />
              {pendentesAprovacao.length} cadastro{pendentesAprovacao.length === 1 ? "" : "s"} aguardando aprovação
              <span className="ml-auto text-xs font-medium underline underline-offset-2">Revisar</span>
            </button>
          ) : null}

          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <input
                  id="admin-users-search"
                  type="search"
                  placeholder="Buscar por nome ou e-mail"
                  aria-label="Buscar usuários"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  autoComplete="off"
                  className={`${inputClass} h-8 pl-8 text-[13px]`}
                />
              </div>
              <span className="text-xs text-muted-foreground sm:ml-auto">
                {listSearch.trim()
                  ? `${filteredUsers.length} de ${users.length} usuário${users.length === 1 ? "" : "s"}`
                  : `${users.length} usuário${users.length === 1 ? "" : "s"}`}
              </span>
            </div>
            {lastLoginError ? <p className="border-b border-border px-3 py-2 text-xs text-muted-foreground">{lastLoginError}</p> : null}

            {!loaded ? (
              <SkeletonRows rows={6} className="p-3" />
            ) : filteredUsers.length === 0 ? (
              <EmptyState
                icon={<UsersRound />}
                title={listSearch.trim() ? "Nenhum usuário encontrado" : "Nenhum usuário ainda"}
                description={listSearch.trim() ? "Confira o nome ou o e-mail digitado." : undefined}
              />
            ) : (
              <>
                <ul className="divide-y divide-border lg:hidden">
                  {filteredUsers.map((u) => (
                    <li key={u.id} className="space-y-3 px-3 py-3.5">
                      <div className="flex items-start justify-between gap-2">
                        {person(u)}
                        {deleteButton(u)}
                      </div>
                      <dl className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-2.5 [&_dt]:text-xs [&_dt]:text-muted-foreground">
                        <dt>Papel</dt>
                        <dd>{roleSelect(u)}</dd>
                        <dt>Gestores</dt>
                        <dd>{managers(u)}</dd>
                        <dt>Acesso</dt>
                        <dd>{access(u)}</dd>
                      </dl>
                    </li>
                  ))}
                </ul>

                <table className="hidden w-full text-sm lg:table">
                  <thead className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2.5 font-medium">Pessoa</th>
                      <th className="w-40 px-3 py-2.5 font-medium">Papel</th>
                      <th className="px-3 py-2.5 font-medium">Gestores</th>
                      <th className="w-64 px-3 py-2.5 font-medium">Acesso</th>
                      <th className="w-12 px-3 py-2.5">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="align-top transition-colors hover:bg-muted/30">
                        <td className="px-3 py-3">{person(u)}</td>
                        <td className="px-3 py-3">{roleSelect(u)}</td>
                        <td className="px-3 py-3">{managers(u)}</td>
                        <td className="px-3 py-3">{access(u)}</td>
                        <td className="px-3 py-3 text-right">{deleteButton(u)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
          </div>
        </>
      ) : null}

      {tab === "aprovacoes" ? (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          {pendentesAprovacao.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 />}
              title="Nenhum cadastro aguardando"
              description="Quando alguém pedir acesso pelo formulário de cadastro, o pedido aparece aqui."
            />
          ) : (
            <>
              <p className="border-b border-border px-4 py-3 text-sm text-muted-foreground">
                Confira o papel informado (cargos de gestão ficam destacados) e aprove para liberar o login.
              </p>
              <ul className="divide-y divide-border">
                {pendentesAprovacao.map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                        {initials(u.nome)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium">{u.nome}</div>
                        <div className="break-words text-xs text-muted-foreground">
                          {u.email}
                          {u.created_at ? ` · cadastro em ${new Date(u.created_at).toLocaleDateString("pt-BR")}` : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                      <label className="flex w-full items-center gap-2 text-xs text-muted-foreground sm:w-auto">
                        Papel
                        <select
                          value={u.role || "assistente"}
                          onChange={(e) => void updateRole(u, e.target.value)}
                          title="Papel informado no cadastro — confira antes de aprovar"
                          className={`${selectCls} ${["diretor", "gerente", "admin"].includes(u.role) ? "border-amber-500/70" : ""}`}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {roleLabel(r)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <ActionButton
                        onClick={() => {
                          setErrorMessage("");
                          setDeleteTarget(u);
                        }}
                      >
                        Recusar
                      </ActionButton>
                      <button
                        type="button"
                        onClick={() => void approveUser(u)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-sm font-medium text-white transition-colors hover:bg-emerald-600 sm:h-8"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden /> Aprovar
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : null}

      {tab === "empresas" && isPlatformAdmin ? <OrganizationsPanel /> : null}

      {/* Sempre montado (para o dono da plataforma): assim o número de contatos novos aparece na aba. */}
      {showLeads ? (
        <div className={tab === "contatos" ? "" : "hidden"}>
          <LeadsPanel embedded onNewCount={setNewLeads} />
        </div>
      ) : null}

      <Modal
        open={createOpen}
        onClose={() => void closeCreate()}
        title="Novo usuário"
        description="A conta já nasce aprovada. Passe a senha inicial para a pessoa por um canal seguro."
        footer={
          <>
            <ActionButton onClick={() => void closeCreate()} disabled={loading}>
              Cancelar
            </ActionButton>
            <ActionButton type="submit" form="create-user-form" variant="primary" disabled={loading}>
              {loading ? "Criando…" : "Criar usuário"}
            </ActionButton>
          </>
        }
      >
        <form
          id="create-user-form"
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreateUser();
          }}
          className="space-y-3"
        >
          <Field label="Nome" htmlFor="nu-nome">
            <input id="nu-nome" data-autofocus autoComplete="off" value={nome} onChange={(e) => setNome(e.target.value)} className={inputClass} />
          </Field>
          <Field label="E-mail" htmlFor="nu-email">
            <input id="nu-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Senha inicial" htmlFor="nu-pass" hint="Pelo menos 8 caracteres.">
              <input id="nu-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
            </Field>
            <Field label="Papel" htmlFor="nu-role">
              <select id="nu-role" value={role} onChange={(e) => setRole(e.target.value)} className={`${inputClass} [color-scheme:light] dark:[color-scheme:dark]`}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {errorMessage ? (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {errorMessage}
            </p>
          ) : null}
        </form>
      </Modal>

      {deleteTarget ? (
        <DeleteUserDialog
          key={deleteTarget.id}
          target={deleteTarget}
          busy={deleting}
          error={errorMessage}
          onCancel={() => {
            setErrorMessage("");
            setDeleteTarget(null);
          }}
          onConfirm={() => void confirmDeleteUser()}
        />
      ) : null}
    </AppShell>
  );
}