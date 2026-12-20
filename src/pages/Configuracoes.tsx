import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Bell,
  Building2,
  CalendarCheck2,
  Check,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Plug,
  SlidersHorizontal,
  Sun,
  UserRound,
  CreditCard,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, inputClass } from "@/components/ui/Modal";
import { supabase } from "@/lib/supabase";
import { getMyProfile } from "@/lib/tasks";
import { initials, roleLabel } from "@/lib/teamDirectory";
import { setPreferences, usePreferences, type Preferences } from "@/lib/preferences";
import { useTheme } from "@/hooks/useTheme";
import { useAccent } from "@/hooks/useAccent";
import {
  LEAD_OPTIONS,
  addNotification,
  getPrefs,
  setPrefs,
  showSystemNotification,
  subscribeNotifications,
  systemNotificationsSupported,
  type NotificationPrefs,
} from "@/lib/notificationCenter";
import { disconnectOutlook, getOutlookStatus, startOutlookConnect, syncOutlook, type OutlookStatus } from "@/lib/outlookApi";
import { confirmAction } from "@/lib/uiStore";
import type { UserRow } from "@/types/db";
import { CompanySettings } from "@/components/settings/CompanySettings";
import { BillingSettings } from "@/components/settings/BillingSettings";
import { useOrgContext } from "@/lib/organization";

const TABS = [
  { id: "perfil", label: "Perfil", icon: UserRound },
  { id: "empresa", label: "Empresa", icon: Building2 },
  { id: "plano", label: "Plano", icon: CreditCard },
  { id: "preferencias", label: "Preferências", icon: SlidersHorizontal },
  { id: "notificacoes", label: "Notificações", icon: Bell },
  { id: "seguranca", label: "Segurança", icon: KeyRound },
  { id: "integracoes", label: "Integrações", icon: Plug },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function Configuracoes() {
  const [params, setParams] = useSearchParams();
  const org = useOrgContext();
  // Plano e pagamento: só para quem administra a empresa.
  const tabs = TABS.filter((t) => t.id !== "plano" || org.context?.role === "admin");
  const tab = (tabs.some((t) => t.id === params.get("aba")) ? params.get("aba") : "perfil") as TabId;
  const current = tabs.find((t) => t.id === tab) ?? TABS[0];

  return (
    <AppShell crumbs={[{ label: "Configurações", to: "/configuracoes" }, current.label]} maxWidth="max-w-5xl">
      <PageHeader title="Configurações" description="Sua conta, sua empresa, suas preferências e as integrações do sistema." />

      <div className="flex flex-col gap-5 md:flex-row">
        <nav aria-label="Seções" className="flex gap-1 overflow-x-auto md:w-52 md:shrink-0 md:flex-col">
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = id === tab;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setParams(id === "perfil" ? {} : { aba: id }, { replace: true })}
                aria-current={active ? "page" : undefined}
                className={`relative inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-3 text-[13px] transition-colors md:w-full ${
                  active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                {active ? <span className="absolute inset-y-2 left-0 hidden w-0.5 rounded-full bg-primary md:block" aria-hidden /> : null}
                <Icon className={`h-4 w-4 ${active ? "text-primary" : ""}`} aria-hidden />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 flex-1 space-y-4">
          {tab === "perfil" ? <ProfileTab /> : null}
          {tab === "empresa" ? <CompanySettings /> : null}
          {tab === "plano" ? <BillingSettings /> : null}
          {tab === "preferencias" ? <PreferencesTab /> : null}
          {tab === "notificacoes" ? <NotificationsTab /> : null}
          {tab === "seguranca" ? <SecurityTab /> : null}
          {tab === "integracoes" ? <IntegrationsTab /> : null}
        </div>
      </div>
    </AppShell>
  );
}

/* ------------------------------------------------------------------ */

function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <div className="text-sm font-medium">{label}</div>
        {hint ? <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-primary" : "bg-muted-foreground/30"}`}
    >
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[18px]" : "translate-x-0.5"}`} />
    </button>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`inline-flex h-7 items-center gap-1.5 rounded px-3 text-[13px] font-medium transition-colors [&_svg]:h-3.5 [&_svg]:w-3.5 ${
            value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

const selectClass =
  "h-8 rounded-md border border-input bg-background px-2 text-[13px] outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20 [color-scheme:light] dark:[color-scheme:dark]";

/* ------------------------------------------------------------------ */

function ProfileTab() {
  const [me, setMe] = useState<UserRow | null>(null);
  const [managers, setManagers] = useState<string[] | null>(null);
  const [teamSize, setTeamSize] = useState<number | null>(null);
  const [authEmail, setAuthEmail] = useState("");
  const [lastSignIn, setLastSignIn] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [profile, auth] = await Promise.all([getMyProfile(), supabase.auth.getUser()]);
      if (!alive) return;
      setMe(profile);
      setAuthEmail(auth.data.user?.email || "");
      setLastSignIn(auth.data.user?.last_sign_in_at || null);
      if (!profile) return;
      const [{ data: mine }, { count }] = await Promise.all([
        supabase.from("user_managers").select("manager_id").eq("user_id", profile.id),
        supabase.from("user_managers").select("user_id", { count: "exact", head: true }).eq("manager_id", profile.id),
      ]);
      const ids = (mine || []).map((m) => m.manager_id as string);
      let names: string[] = [];
      if (ids.length) {
        const { data } = await supabase.from("users").select("nome").in("id", ids);
        names = (data || []).map((u) => u.nome as string);
      }
      if (!alive) return;
      setManagers(names);
      setTeamSize(count ?? 0);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const fmt = (iso: string | null | undefined) =>
    iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" }) : "—";

  return (
    <>
      <Card bodyClassName="p-5">
        {!me ? (
          <div className="flex items-center gap-4">
            <Skeleton className="h-14 w-14 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-lg font-semibold text-primary">
              {initials(me.nome)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-lg font-semibold">{me.nome}</div>
              <div className="truncate text-sm text-muted-foreground">
                {roleLabel(me.role)} · {authEmail || me.email}
              </div>
            </div>
          </div>
        )}
      </Card>

      <Card title="Dados da conta" description="Nome e cargo são definidos pelo administrador do sistema.">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
          <Info label="Nome" value={me?.nome} />
          <Info label="E-mail" value={authEmail || me?.email} />
          <Info label="Cargo" value={me ? roleLabel(me.role) : undefined} />
          <Info label="Membro desde" value={me?.created_at ? new Date(me.created_at).toLocaleDateString("pt-BR", { dateStyle: "long" }) : me ? "—" : undefined} />
          <Info label="Último login" value={me ? fmt(lastSignIn) : undefined} />
          <Info
            label="Gestores"
            value={managers === null ? undefined : managers.length ? managers.join(", ") : "Nenhum gestor vinculado"}
          />
          {teamSize ? <Info label="Pessoas na sua equipe" value={String(teamSize)} /> : null}
        </dl>
      </Card>
    </>
  );
}

function Info({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate">{value === undefined ? <Skeleton className="mt-1 h-4 w-32" /> : value || "—"}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PreferencesTab() {
  const prefs = usePreferences();
  const { theme, setTheme } = useTheme();
  const { accent, setAccent, accents } = useAccent();

  const save = (patch: Partial<Preferences>) => {
    setPreferences(patch);
    toast.success("Preferência salva");
  };

  return (
    <>
      <Card title="Aparência">
        <div className="divide-y divide-border">
          <Row label="Tema" hint="Vale para todas as telas deste dispositivo.">
            <Segmented
              label="Tema"
              value={theme}
              onChange={(v) => setTheme(v)}
              options={[
                { value: "light", label: "Claro", icon: <Sun aria-hidden /> },
                { value: "dark", label: "Escuro", icon: <Moon aria-hidden /> },
              ]}
            />
          </Row>
          <Row label="Cor de destaque" hint="Botões, seleção e indicadores.">
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor de destaque">
              {accents.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  aria-checked={accent === a.id}
                  aria-label={a.label}
                  title={a.label}
                  onClick={() => setAccent(a.id)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-card transition ${accent === a.id ? "ring-2 ring-foreground/60" : "hover:scale-105"}`}
                  style={{ backgroundColor: a.swatch }}
                >
                  {accent === a.id ? <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} aria-hidden /> : null}
                </button>
              ))}
            </div>
          </Row>
        </div>
      </Card>

      <Card title="Trabalho">
        <div className="divide-y divide-border">
          <Row label="Tela inicial" hint="O que abre logo depois do login.">
            <select aria-label="Tela inicial" value={prefs.home} onChange={(e) => save({ home: e.target.value as Preferences["home"] })} className={selectClass}>
              <option value="inicio">Início</option>
              <option value="agenda">Minha agenda</option>
              <option value="tarefas">Tarefas</option>
              <option value="dashboard">Dashboard (gestores)</option>
            </select>
          </Row>
          <Row label="Calendário abre em" hint="Visualização padrão da agenda.">
            <Segmented
              label="Visualização do calendário"
              value={prefs.calendarView}
              onChange={(v) => save({ calendarView: v })}
              options={[
                { value: "month", label: "Mês" },
                { value: "week", label: "Semana" },
              ]}
            />
          </Row>
          <Row label="Confirmar antes de excluir" hint="Pergunta antes de apagar uma atividade na agenda.">
            <Toggle checked={prefs.confirmDelete} onChange={(v) => save({ confirmDelete: v })} label="Confirmar antes de excluir" />
          </Row>
        </div>
      </Card>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Monitor className="h-3.5 w-3.5" aria-hidden /> Essas preferências ficam salvas neste navegador.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */

function NotificationsTab() {
  const [prefs, setLocal] = useState<NotificationPrefs>(getPrefs);
  const supported = systemNotificationsSupported();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(supported ? Notification.permission : "unsupported");

  useEffect(() => subscribeNotifications(() => setLocal(getPrefs())), []);

  const update = (patch: Partial<NotificationPrefs>) => {
    setPrefs(patch);
    toast.success("Preferência salva");
  };

  async function ask() {
    if (!supported) return;
    const result = await Notification.requestPermission();
    setPerm(result);
    if (result === "granted") toast.success("Notificações liberadas");
    else if (result === "denied") toast.error("O navegador bloqueou as notificações. Libere nas configurações do site.");
  }

  async function test() {
    const shown = await showSystemNotification("Coffe Planner", { body: "As notificações estão funcionando.", tag: "teste" });
    addNotification({ kind: "system", title: "Notificação de teste", body: "As notificações estão funcionando." });
    if (!shown) toast.info("Aviso registrado no sino. Para aparecer fora do navegador, libere as notificações.");
  }

  const permLabel =
    perm === "granted" ? "Liberadas" : perm === "denied" ? "Bloqueadas pelo navegador" : perm === "unsupported" ? "Não suportadas neste navegador" : "Ainda não liberadas";

  return (
    <>
      <Card title="Notificações do sistema" description="Avisos que aparecem mesmo com o sistema em segundo plano.">
        <div className="divide-y divide-border">
          <Row
            label="Situação"
            hint={
              perm === "denied"
                ? "Para liberar, clique no cadeado ao lado do endereço do site e permita as notificações."
                : "Permissão do navegador para mostrar avisos."
            }
          >
            {perm === "default" ? (
              <ActionButton variant="primary" onClick={() => void ask()}>
                Permitir notificações
              </ActionButton>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${
                  perm === "granted" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground"
                }`}
              >
                {perm === "granted" ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                {permLabel}
              </span>
            )}
          </Row>
          <Row label="Enviar um aviso de teste" hint="Confere se os avisos chegam neste dispositivo.">
            <ActionButton onClick={() => void test()} icon={<Bell aria-hidden />}>
              Testar
            </ActionButton>
          </Row>
        </div>
      </Card>

      <Card title="Lembretes">
        <div className="divide-y divide-border">
          <Row label="Antecedência" hint="Quanto tempo antes de uma atividade com horário.">
            <select aria-label="Antecedência dos lembretes" value={prefs.leadMin} onChange={(e) => update({ leadMin: Number(e.target.value) })} className={selectClass}>
              {LEAD_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m < 60 ? `${m} minutos` : "1 hora"}
                </option>
              ))}
            </select>
          </Row>
          <Row label="Som" hint="Toca um aviso sonoro junto com o lembrete.">
            <Toggle checked={prefs.sound} onChange={(v) => update({ sound: v })} label="Som nos avisos" />
          </Row>
          <Row label="Pedidos de compartilhamento" hint="Avisar quando alguém pedir para ver suas atividades.">
            <Toggle checked={prefs.shareRequests} onChange={(v) => update({ shareRequests: v })} label="Avisar pedidos de compartilhamento" />
          </Row>
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */

function SecurityTab() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const strength = password.length === 0 ? 0 : password.length < 8 ? 1 : /[A-Z]/.test(password) && /\d/.test(password) && password.length >= 10 ? 3 : 2;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) return setError("A senha precisa ter pelo menos 8 caracteres.");
    if (password !== confirm) return setError("As duas senhas não são iguais.");
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password, data: { senha_temporaria: false } });
    if (err) {
      setBusy(false);
      setError(err.message.includes("different") ? "A nova senha precisa ser diferente da atual." : "Não foi possível alterar a senha. Tente novamente.");
      return;
    }
    // Tabela antiga de primeiro acesso (se existir).
    const { data } = await supabase.auth.getUser();
    await supabase.from("users_profile").update({ first_login: false }).eq("uid", data.user?.id);
    setBusy(false);
    setPassword("");
    setConfirm("");
    toast.success("Senha alterada");
  }

  async function signOut() {
    const ok = await confirmAction({ title: "Sair do sistema?", description: "Você vai precisar entrar de novo neste dispositivo.", confirmLabel: "Sair" });
    if (!ok) return;
    await supabase.auth.signOut();
    navigate("/login");
  }

  return (
    <>
      <Card title="Alterar senha" description="Use pelo menos 8 caracteres. Misture letras maiúsculas e números para uma senha mais forte.">
        <form onSubmit={(e) => void onSubmit(e)} className="max-w-sm space-y-3">
          <Field label="Nova senha" htmlFor="new-pass">
            <input id="new-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
          </Field>
          {password ? (
            <div className="flex items-center gap-2" aria-live="polite">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3].map((n) => (
                  <span
                    key={n}
                    className={`h-1 flex-1 rounded-full ${strength >= n ? (strength === 1 ? "bg-red-500" : strength === 2 ? "bg-amber-500" : "bg-emerald-500") : "bg-muted"}`}
                  />
                ))}
              </div>
              <span className="text-xs text-muted-foreground">{strength === 1 ? "Curta" : strength === 2 ? "Boa" : "Forte"}</span>
            </div>
          ) : null}
          <Field label="Repita a nova senha" htmlFor="new-pass-2">
            <input id="new-pass-2" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={inputClass} />
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {error}
            </p>
          ) : null}
          <ActionButton type="submit" variant="primary" disabled={busy} icon={busy ? <Loader2 className="animate-spin" aria-hidden /> : undefined}>
            Alterar senha
          </ActionButton>
        </form>
      </Card>

      <Card title="Sessão">
        <Row label="Sair deste dispositivo" hint="Encerra o acesso neste navegador.">
          <ActionButton onClick={() => void signOut()} icon={<LogOut aria-hidden />}>
            Sair
          </ActionButton>
        </Row>
      </Card>
    </>
  );
}

/* ------------------------------------------------------------------ */

function IntegrationsTab() {
  const [status, setStatus] = useState<OutlookStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"" | "connect" | "sync" | "disconnect">("");

  async function refresh() {
    try {
      setStatus(await getOutlookStatus());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function run(kind: "connect" | "sync" | "disconnect") {
    setBusy(kind);
    try {
      if (kind === "connect") {
        await startOutlookConnect();
        return;
      }
      if (kind === "sync") {
        const r = await syncOutlook();
        toast.success(r.inserted ? `${r.inserted} compromisso(s) novo(s) importado(s)` : "Tudo em dia. Nenhum compromisso novo.");
      } else {
        const ok = await confirmAction({
          title: "Desconectar o Outlook?",
          description: "Os compromissos já importados continuam na agenda. Novos compromissos deixam de ser trazidos.",
          confirmLabel: "Desconectar",
          tone: "danger",
        });
        if (!ok) return;
        await disconnectOutlook();
        toast.success("Outlook desconectado");
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível concluir.");
    } finally {
      setBusy("");
    }
  }

  return (
    <Card title="Calendários" description="Traga os compromissos de outros calendários para a sua agenda.">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">
          <CalendarCheck2 className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
            Microsoft Outlook
            {status?.connected ? (
              <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Conectado</span>
            ) : status ? (
              <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">Não conectado</span>
            ) : null}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {failed
              ? "Não foi possível verificar agora. A integração funciona no endereço publicado do sistema."
              : !status
                ? "Verificando…"
                : status.connected
                  ? `${status.email || "Conta conectada"}${status.lastSyncedAt ? ` · última sincronização ${new Date(status.lastSyncedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}` : ""}`
                  : "Importa os compromissos do seu calendário do Outlook ou Microsoft 365."}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {status?.connected ? (
            <>
              <ActionButton onClick={() => void run("sync")} disabled={!!busy} icon={busy === "sync" ? <Loader2 className="animate-spin" aria-hidden /> : undefined}>
                Sincronizar agora
              </ActionButton>
              <ActionButton onClick={() => void run("disconnect")} disabled={!!busy}>
                Desconectar
              </ActionButton>
            </>
          ) : (
            <ActionButton variant="primary" onClick={() => void run("connect")} disabled={!!busy || failed} icon={busy === "connect" ? <Loader2 className="animate-spin" aria-hidden /> : undefined}>
              Conectar
            </ActionButton>
          )}
        </div>
      </div>
    </Card>
  );
}
