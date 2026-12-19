import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { supabase } from "@/lib/supabase";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Trash2, UserPlus } from "lucide-react";
import type { UserManagerRow, UserRow } from "@/types/db";
import { LeadsPanel } from "@/components/LeadsPanel";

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
  onCancel,
  onConfirm,
}: {
  target: DeleteTarget;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [typed, setTyped] = useState("");
  const expected = String(target.email || target.nome || "").trim().toLowerCase();
  const matches = expected !== "" && typed.trim().toLowerCase() === expected;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  return (
    <div className="fixed inset-0 z-[400] flex items-center justify-center p-4" role="presentation">
      <button
        type="button"
        aria-label="Cancelar"
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={() => !busy && onCancel()}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-user-title"
        className="relative z-10 w-full max-w-md rounded-2xl border border-red-300 dark:border-red-900/60 bg-card p-6 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/15 text-red-500">
            <Trash2 className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0">
            <h2 id="delete-user-title" className="text-lg font-semibold text-foreground">
              Excluir conta de {target.nome || "usuário"}?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Remove o login, o perfil e todos os dados dessa pessoa: atividades, OKRs,
              insights, vínculos com gestores, compartilhamentos e conexão com o Outlook.
              <strong className="text-foreground"> Não dá para desfazer.</strong>
            </p>
          </div>
        </div>

        <label htmlFor="delete-user-confirm" className="mt-5 block text-sm text-muted-foreground">
          Para confirmar, digite{" "}
          <span className="font-mono font-semibold text-foreground">{expected}</span>
        </label>
        <input
          id="delete-user-confirm"
          autoFocus
          autoComplete="off"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches && !busy) onConfirm();
          }}
          className="mt-1.5 w-full rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-foreground focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500"
        />

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={!matches || busy}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? "Excluindo…" : "Excluir definitivamente"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Menu escuro — evita select nativo (lista branca / baixo contraste no Windows). */
function AddManagerMenu({
  candidates,
  onPick,
}: {
  candidates: ManagerOption[];
  onPick: (managerId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (rootRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative ml-auto w-full max-w-[min(100%,14rem)]"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 w-full cursor-pointer items-center rounded-xl border-0 bg-gradient-to-br from-muted/80 to-muted/40 py-2 pl-9 pr-9 text-left text-xs font-semibold text-foreground shadow-sm ring-1 ring-border/70 transition hover:from-muted hover:to-muted/60 hover:ring-primary/35 focus:outline-none focus:ring-2 focus:ring-primary/45"
      >
        <span className="truncate">Adicionar gestor</span>
      </button>
      <UserPlus
        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-primary"
        aria-hidden
      />
      <ChevronDown
        className={`pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition ${open ? "rotate-180" : ""}`}
        aria-hidden
      />

      {open ? (
        <ul
          role="listbox"
          className="absolute right-0 z-50 mt-1 max-h-52 min-w-full overflow-auto rounded-xl border border-border bg-background py-1 shadow-xl shadow-black/40 ring-1 ring-white/10"
        >
          {candidates.length === 0 ? (
            <li className="px-3 py-2 text-xs text-muted-foreground">
              Nenhum gestor disponível
            </li>
          ) : (
            candidates.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  role="option"
                  className="w-full px-3 py-2 text-left text-sm text-foreground transition hover:bg-muted active:bg-zinc-800/80"
                  onClick={() => {
                    onPick(m.id);
                    setOpen(false);
                  }}
                >
                  {m.nome}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}

export default function AdminUsers() {
  const navigate = useNavigate();

  const [users, setUsers] = useState<UserRow[]>([]);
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
      setLastLoginError("Não foi possível carregar o último login (disponível só no site publicado).");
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
              ? "O servidor não respondeu à exclusão. Ela só funciona no site publicado (Vercel), não no app rodando localmente."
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
  async function loadData() {
    const { data: usersData } = await supabase
      .from("users")
      .select("*")
      .order("nome");

    const { data: relData } = await supabase
      .from("user_managers")
      .select("*");

    setUsers(usersData || []);
    setRelations(relData || []);
  }

  useEffect(() => {
    loadData();
    void loadLastLogins();
  }, []);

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
              ? "O servidor não respondeu. A criação só funciona no site publicado (Vercel)."
              : "Não foi possível criar o usuário.")
        );
        return;
      }

      setSuccessMessage(`Usuário ${nome.trim()} criado e já aprovado.`);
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
      setErrorMessage(error.message || "Erro ao aprovar");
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

  // 🔥 ALTERAR ROLE
  async function updateRole(id: string, newRole: string) {
    await supabase
      .from("users")
      .update({ role: newRole })
      .eq("id", id);

    loadData();
  }

  // 🔥 ADICIONAR GESTOR
  async function addManager(userId: string, managerId: string) {
    if (!managerId) return;

    await supabase.from("user_managers").insert({
      user_id: userId,
      manager_id: managerId,
    });

    loadData();
  }

  // 🔥 REMOVER GESTOR
  async function removeManager(userId: string, managerId: string) {
    await supabase
      .from("user_managers")
      .delete()
      .eq("user_id", userId)
      .eq("manager_id", managerId);

    loadData();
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

  return (
    <AppShell crumbs={["Administração", "Usuários e contatos"]}>
      <PageHeader
        title="Usuários e contatos"
        description="Aprove cadastros, defina papéis e gestores, e acompanhe os contatos comerciais."
      />

      <LeadsPanel />

      {pendentesAprovacao.length > 0 ? (
        <div className="mb-8 rounded-xl border-2 border-amber-600/50 bg-amber-50 dark:bg-amber-950/25 p-4">
          <h2 className="text-lg font-semibold text-amber-800 dark:text-amber-200 mb-1">
            Aprovar cadastros
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Estes usuários pediram acesso pelo formulário de cadastro. Confira
            o papel informado (cargos de gestão ficam destacados) e aprove para
            liberar o login.
          </p>
          <ul className="space-y-2">
            {pendentesAprovacao.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card/80 px-3 py-2"
              >
                <div>
                  <div className="font-medium text-foreground">{u.nome}</div>
                  <div className="text-xs text-muted-foreground">{u.email}</div>
                  {u.created_at ? (
                    <div className="text-[11px] text-muted-foreground">
                      Cadastrou-se em {new Date(u.created_at).toLocaleDateString("pt-BR")}
                    </div>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    Papel
                    <select
                      value={u.role || "assistente"}
                      onChange={(e) => updateRole(u.id, e.target.value)}
                      title="Papel informado no cadastro — confira antes de aprovar"
                      className={`rounded border bg-muted/40 px-2 py-1.5 text-sm text-foreground ${
                        ["diretor", "gerente", "admin"].includes(u.role)
                          ? "border-amber-500/70"
                          : "border-border"
                      }`}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r.charAt(0).toUpperCase() + r.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(u)}
                    className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-muted-foreground hover:border-red-500/60 hover:text-red-600 dark:hover:text-red-400"
                  >
                    Recusar
                  </button>
                  <button
                    type="button"
                    onClick={() => approveUser(u)}
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
                  >
                    Aprovar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* FORM */}
      <div className="flex gap-2 mb-6">
        <input
          placeholder="Nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          className="w-56 rounded border border-border bg-muted/40 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />

        <input
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-64 rounded border border-border bg-muted/40 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />

        <input
          type="password"
          placeholder="Senha"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-52 rounded border border-border bg-muted/40 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground"
        />

        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="rounded border border-border bg-muted/40 px-3 py-2 text-sm text-foreground"
        >
          {ROLES.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={handleCreateUser}
          disabled={loading}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {loading ? "Criando..." : "Cadastrar"}
        </button>
      </div>

      {errorMessage ? (
        <div className="mb-4 rounded border border-red-400 dark:border-red-700 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          {errorMessage}
        </div>
      ) : null}

      {successMessage ? (
        <div className="mb-4 rounded border border-emerald-400 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
          {successMessage}
        </div>
      ) : null}

      <div className="mb-4 max-w-xl">
        <label htmlFor="admin-users-search" className="mb-1 block text-sm text-muted-foreground">
          Buscar na lista
        </label>
        <input
          id="admin-users-search"
          type="search"
          placeholder="Nome ou e-mail…"
          value={listSearch}
          onChange={(e) => setListSearch(e.target.value)}
          autoComplete="off"
          className="w-full rounded border border-border bg-muted/40 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
        {listSearch.trim() ? (
          <p className="mt-1.5 text-xs text-muted-foreground">
            {filteredUsers.length === 0
              ? "Nenhum usuário encontrado."
              : `Exibindo ${filteredUsers.length} de ${users.length} usuário${users.length === 1 ? "" : "s"}.`}
          </p>
        ) : null}
      </div>

      {lastLoginError ? (
        <p className="mb-3 text-xs text-muted-foreground">{lastLoginError}</p>
      ) : null}

      {/* LISTA */}
      <div className="space-y-3">
        {filteredUsers.map((u) => {
          const managersIds = getManagers(u.id);

          return (
            <div
              key={u.id}
              className="flex justify-between rounded border border-border bg-card/50 p-4"
            >
              {/* INFO */}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{u.nome}</span>
                  {u.aprovado === false ? (
                    <span className="rounded bg-amber-100 dark:bg-amber-900/80 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-amber-800 dark:text-amber-200">
                      Pendente
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-muted-foreground">
                  {u.email}
                </div>
                {(() => {
                  const acc = describeAccess(u.last_seen_at, lastLoginOf(u));
                  return acc ? (
                    <div
                      className={`mt-1 space-y-0.5 text-xs ${acc.stale ? "text-amber-500" : "text-muted-foreground"}`}
                    >
                      {acc.lines.map((line) => (
                        <div key={line}>{line}</div>
                      ))}
                    </div>
                  ) : null;
                })()}
              </div>

              {/* AÇÕES */}
              <div className="flex flex-col items-end gap-2">

                {/* ROLE */}
                <select
                  value={u.role}
                  onChange={(e) =>
                    updateRole(u.id, e.target.value)
                  }
                  className="rounded border border-border bg-muted/40 px-2 py-1 text-sm text-foreground"
                >
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>

                {/* GESTORES */}
                <div className="flex flex-wrap gap-1 justify-end">
                  {managersIds.map((mId: string) => {
                    const manager = users.find(
                      (x) => x.id === mId
                    );

                    return (
                      <div
                        key={mId}
                        className="flex items-center gap-2 rounded border border-border bg-muted px-2 py-1 text-sm"
                      >
                        {manager?.nome || "?"}

                        <button
                          onClick={() =>
                            removeManager(u.id, mId)
                          }
                          className="text-red-600 dark:text-red-400"
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* ADICIONAR GESTOR — menu custom (lista nativa do select fica clara no Windows) */}
                <AddManagerMenu
                  candidates={users
                    .filter(
                      (x) =>
                        (x.role === "diretor" ||
                          x.role === "coordenador" ||
                          x.role === "supervisor" ||
                          x.role === "gerente") &&
                        !managersIds.includes(x.id)
                    )
                    .map((x) => ({ id: x.id, nome: x.nome }))}
                  onPick={(managerId) => void addManager(u.id, managerId)}
                />

                {isMe(u) ? (
                  <span className="text-[11px] text-muted-foreground">Sua conta</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(u)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    Excluir conta
                  </button>
                )}

              </div>
            </div>
          );
        })}
      </div>

      {deleteTarget ? (
        <DeleteUserDialog
          key={deleteTarget.id}
          target={deleteTarget}
          busy={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void confirmDeleteUser()}
        />
      ) : null}
    </AppShell>
  );
}