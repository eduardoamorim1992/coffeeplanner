import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Copy, Link2, Mail, MessageCircle, RefreshCw, ShieldAlert, X } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { inputClass } from "@/components/ui/Modal";
import { confirmAction } from "@/lib/uiStore";
import { roleLabel, useDirectory } from "@/lib/teamDirectory";
import {
  INVITE_ROLES,
  createInvite,
  inviteMessage,
  inviteUrl,
  listInvites,
  planLabel,
  refreshOrgContext,
  renameOrganization,
  revokeInvite,
  useOrgContext,
  whatsappShareUrl,
  type Invite,
} from "@/lib/organization";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
      </div>
      <div className="min-w-0 sm:shrink-0">{children}</div>
    </div>
  );
}

async function copyText(text: string, okMessage: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(okMessage);
  } catch {
    toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
  }
}

/** Configurações → Empresa: nome, plano e convites por link. */
export function CompanySettings() {
  const org = useOrgContext();
  const { people } = useDirectory();

  if (org.status === "idle" || org.status === "loading") {
    return (
      <Card title="Empresa">
        <div className="space-y-3">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-5 w-1/3" />
        </div>
      </Card>
    );
  }

  const context = org.context;
  const company = context?.organization ?? null;

  if (org.status === "unavailable" || !context || !company) {
    return (
      <Card title="Empresa">
        <p className="text-sm text-muted-foreground">
          Não foi possível carregar os dados da empresa agora.
        </p>
        <ActionButton className="mt-3" icon={<RefreshCw aria-hidden />} onClick={() => void refreshOrgContext()}>
          Tentar de novo
        </ActionButton>
      </Card>
    );
  }

  const isOrgAdmin = context.role === "admin";

  return (
    <>
      <CompanyCard
        nome={company.nome}
        isOrgAdmin={isOrgAdmin}
        plan={planLabel(company)}
        trialEndsAt={company.plano === "teste" ? company.trialEndsAt : null}
        createdAt={company.createdAt}
        peopleCount={people.length}
      />
      {isOrgAdmin ? (
        <InvitesCard companyName={company.nome} />
      ) : (
        <Card title="Convidar pessoas">
          <p className="text-sm text-muted-foreground">
            Para chamar alguém para a empresa, peça ao administrador um link de convite.
          </p>
        </Card>
      )}
      {context.isPlatformAdmin ? (
        <Card title="Dono da plataforma">
          <p className="text-sm text-muted-foreground">
            Você vê todas as empresas clientes, com plano, pessoas e último uso, em{" "}
            <Link to="/admin/users?aba=empresas" className="font-medium text-foreground underline underline-offset-2">
              Administração → Empresas
            </Link>
            .
          </p>
        </Card>
      ) : null}
    </>
  );
}

function CompanyCard({
  nome,
  isOrgAdmin,
  plan,
  trialEndsAt,
  createdAt,
  peopleCount,
}: {
  nome: string;
  isOrgAdmin: boolean;
  plan: string;
  trialEndsAt: string | null;
  createdAt: string | null;
  peopleCount: number;
}) {
  const [draft, setDraft] = useState(nome);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(nome), [nome]);

  const dirty = draft.trim() !== nome.trim();

  const save = async () => {
    if (!draft.trim()) {
      toast.error("Informe o nome da empresa.");
      return;
    }
    setSaving(true);
    try {
      await renameOrganization(draft.trim());
      toast.success("Nome da empresa atualizado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Empresa" description="Os dados de cada empresa ficam separados: ninguém de fora vê suas pessoas e atividades.">
      <div className="divide-y divide-border">
        {isOrgAdmin ? (
          // Campo embaixo do rótulo: cabe em qualquer largura.
          <div className="space-y-2 pb-3.5">
            <div>
              <label htmlFor="empresa-nome" className="text-sm font-medium">
                Nome
              </label>
              <p className="mt-0.5 text-xs text-muted-foreground">Aparece no menu lateral para toda a equipe.</p>
            </div>
            <form
              className="flex max-w-md gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (dirty && !saving) void save();
              }}
            >
              <input
                id="empresa-nome"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={120}
                className={`${inputClass} min-w-0 flex-1`}
              />
              <ActionButton type="submit" variant="primary" disabled={!dirty || saving}>
                {saving ? "Salvando…" : "Salvar"}
              </ActionButton>
            </form>
          </div>
        ) : (
          <Row label="Nome">
            <span className="text-sm">{nome}</span>
          </Row>
        )}
        <Row label="Plano" hint={trialEndsAt ? `O teste vai até ${formatDate(trialEndsAt)}.` : undefined}>
          <span className="text-sm">{plan}</span>
        </Row>
        {/* Só o admin vê todo mundo; para os outros a lista é a própria equipe. */}
        {isOrgAdmin ? (
          <Row label="Pessoas">
            <span className="flex items-center gap-3 text-sm">
              {peopleCount > 0 ? peopleCount : "—"}
              <Link to="/admin/users" className="text-xs font-medium text-primary hover:underline">
                Gerenciar
              </Link>
            </span>
          </Row>
        ) : null}
        <Row label="Criada em">
          <span className="text-sm tabular-nums">{formatDate(createdAt)}</span>
        </Row>
      </div>
    </Card>
  );
}

function InvitesCard({ companyName }: { companyName: string }) {
  const [role, setRole] = useState<string>("assistente");
  const [dias, setDias] = useState(7);
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<Invite | null>(null);
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setInvites(await listInvites());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar os convites.");
      setInvites([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setCreating(true);
    try {
      const inv = await createInvite(role, dias);
      setFresh(inv);
      await load();
      toast.success("Link de convite criado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível gerar o convite.");
    } finally {
      setCreating(false);
    }
  };

  const cancel = async (inv: Invite) => {
    const ok = await confirmAction({
      title: "Desativar este link?",
      description: "Quem ainda não usou o link não vai conseguir entrar por ele. Quem já entrou continua na empresa.",
      confirmLabel: "Desativar link",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await revokeInvite(inv.id);
      if (fresh?.id === inv.id) setFresh(null);
      await load();
      toast.success("Link desativado.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível desativar o link.");
    }
  };

  const freshUrl = fresh ? inviteUrl(fresh.token) : "";
  const freshText = fresh ? inviteMessage(companyName, freshUrl) : "";

  return (
    <Card
      title="Convidar pessoas"
      description="Gere um link e mande pelo WhatsApp ou e-mail. Quem abrir cria o próprio acesso e já entra na empresa, sem esperar aprovação."
    >
      <div className="flex flex-wrap items-end gap-2">
        <label className="space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Entra como</span>
          <select value={role} onChange={(e) => setRole(e.target.value)} className={`${inputClass} w-40`}>
            {INVITE_ROLES.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Link vale por</span>
          <select value={dias} onChange={(e) => setDias(Number(e.target.value))} className={`${inputClass} w-32`}>
            <option value={1}>1 dia</option>
            <option value={7}>7 dias</option>
            <option value={30}>30 dias</option>
          </select>
        </label>
        <ActionButton variant="primary" icon={<Link2 aria-hidden />} onClick={() => void generate()} disabled={creating}>
          {creating ? "Gerando…" : "Gerar link"}
        </ActionButton>
      </div>

      {role === "admin" ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-400">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          Quem entrar como Admin poderá criar, aprovar e excluir usuários da empresa.
        </p>
      ) : null}

      {fresh ? (
        <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <p className="text-xs font-medium">
            Link para {roleLabel(fresh.role)} · vale até {formatDate(fresh.expiresAt)}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              readOnly
              value={freshUrl}
              aria-label="Link de convite"
              onFocus={(e) => e.currentTarget.select()}
              className={`${inputClass} min-w-[min(100%,16rem)] flex-1 font-mono text-xs`}
            />
            <ActionButton icon={<Copy aria-hidden />} onClick={() => void copyText(freshUrl, "Link copiado.")}>
              Copiar
            </ActionButton>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={whatsappShareUrl(freshText)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-[13px] hover:bg-muted"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden /> Enviar no WhatsApp
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent("Convite para o Coffe Planner")}&body=${encodeURIComponent(freshText)}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-[13px] hover:bg-muted"
            >
              <Mail className="h-4 w-4 text-muted-foreground" aria-hidden /> Enviar por e-mail
            </a>
          </div>
        </div>
      ) : null}

      <div className="mt-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Links ativos</p>
        {invites === null ? (
          <div className="mt-2 space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : error ? (
          <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : invites.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nenhum link ativo.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-md border border-border">
            {invites.map((inv) => (
              <li key={inv.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    {roleLabel(inv.role)}
                    <span className="text-muted-foreground"> · vale até {formatDate(inv.expiresAt)}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {inv.uses === 0 ? "Ainda não usado" : `Usado ${inv.uses} vez${inv.uses === 1 ? "" : "es"}`}
                    {inv.createdByNome ? ` · criado por ${inv.createdByNome}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(inviteUrl(inv.token), "Link copiado.")}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label="Copiar link"
                  title="Copiar link"
                >
                  <Copy className="h-4 w-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => void cancel(inv)}
                  className="rounded-md p-1.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-600"
                  aria-label="Desativar link"
                  title="Desativar link"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Qualquer pessoa com o link entra na empresa enquanto ele valer. Desative os links que não for usar.
        </p>
      </div>
    </Card>
  );
}
