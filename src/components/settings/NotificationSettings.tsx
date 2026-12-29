import { useState, type ReactNode } from "react";
import { Bell, Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/Card";
import { ActionButton } from "@/components/ui/ActionButton";
import { Row, Toggle, selectClass } from "@/components/settings/SettingsRow";
import { closedText, useNotificationPermission, type NotificationAccess } from "@/hooks/useNotificationPermission";
import { copyText } from "@/lib/copyText";
import {
  BRIEFING_TIMES,
  LEAD_OPTIONS,
  WRAP_UP_TIMES,
  getPushMemo,
  setPrefs,
  showSystemNotification,
  useNotificationCenter,
  type NotificationPrefs,
} from "@/lib/notificationCenter";
import {
  disablePush,
  isBrave,
  isPhone,
  removeDevice,
  testPush,
  usePush,
  type PushDevice,
  type PushState,
} from "@/lib/notificationPush";
import { useOrgContext } from "@/lib/organization";
import { playNotificationChime } from "@/lib/playNotificationChime";
import { useDirectory } from "@/lib/teamDirectory";

const QUIET_TIMES = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

/** "Ativadas" só quando os avisos chegam com o sistema fechado. */
function accessLabel(access: NotificationAccess, here: PushState["here"]): string {
  if (access === "denied") return "Bloqueadas pelo navegador";
  if (access === "default") return "Desativadas";
  if (access === "unsupported") return "Não disponíveis aqui";
  if (here === "on") return "Ativadas";
  return here === null ? "Verificando…" : "Só com o sistema aberto";
}

function accessHint(access: NotificationAccess, here: PushState["here"]): ReactNode {
  if (access === "denied")
    return "Para liberar, clique no ícone ao lado do endereço do site, permita as notificações e recarregue a página.";
  if (here === "on") return closedText();
  if (here === "invite" || here === "off") {
    const why = "Ative para receber os avisos mesmo com o Coffe Planner fechado.";
    if (access !== "default" || !isBrave()) return why;
    return getPushMemo().choice === "on"
      ? "O Brave esqueceu a permissão deste aparelho. Ative de novo e, antes de permitir, troque “até eu fechar este site” por “para sempre”."
      : `${why} Quando o Brave perguntar, escolha “para sempre” antes de permitir.`;
  }
  if (access === "granted") {
    if (here === null) return "Conferindo se os avisos chegam aqui com o Coffe Planner fechado. Pode levar até um minuto.";
    // No celular, o Brave recebe como os outros.
    if (here === "failed" && isBrave() && !isPhone()) return <BraveSteps />;
    if (here === "failed")
      return "O navegador não conseguiu ligar os avisos com o Coffe Planner fechado. Confira a internet e tente de novo. Em janela anônima, não funciona.";
    return "Os avisos aparecem com o Coffe Planner aberto, mesmo em segundo plano. Com ele fechado, não chegam aqui.";
  }
  if (access === "default") return "Sem elas, os avisos só aparecem com o sistema aberto na sua frente.";
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent))
    return "No iPhone e no iPad, toque em Compartilhar e em Adicionar à Tela de Início. Abra o sistema pelo ícone novo e ative os avisos aqui.";
  return "Este navegador não mostra notificações. Os avisos continuam aparecendo dentro do sistema.";
}

/** No iPhone, a notificação não tem botões: a pessoa toca nela e resolve no sistema. */
function noticeHasButtons(): boolean {
  return !("Notification" in window) || "actions" in Notification.prototype;
}

function TimeSelect({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  disabled?: boolean;
  onChange: (v: string) => void;
}) {
  return (
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={selectClass}>
      {(options.includes(value) ? options : [value, ...options]).map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}

/** Aba "Notificações" das Configurações. */
export function NotificationSettings() {
  const { prefs } = useNotificationCenter();
  const { access, request, busy } = useNotificationPermission();
  const { here, hereId, devices } = usePush();
  const { isAdmin } = useDirectory();
  const org = useOrgContext();
  const [testing, setTesting] = useState(false);
  /** Recebe os avisos com o sistema fechado. */
  const on = here === "on" && access === "granted";
  /** Dá para ativar aqui, e ainda não está ativado. */
  const inactive = access !== "denied" && (here === "invite" || here === "off" || (access === "default" && here !== "on"));
  const others = devices.filter((d) => d.id !== hereId);

  const update = (patch: Partial<NotificationPrefs>) => setPrefs(patch);

  async function test() {
    setTesting(true);
    if (on) {
      toast("O teste chega em 5 segundos", { description: "Feche ou minimize o Coffe Planner para ver como fica." });
      await testPush().catch((e: Error) => toast.error("O teste não saiu", { description: e.message }));
      setTesting(false);
      return;
    }
    const body = "Com o Coffe Planner aberto, os avisos chegam assim. Com ele fechado, ainda não chegam neste aparelho.";
    const sent = await showSystemNotification("Notificação de teste", {
      body,
      tag: "teste",
      href: "/configuracoes?aba=notificacoes",
      silent: !prefs.sound,
    });
    if (!sent) {
      if (prefs.sound) playNotificationChime();
      toast("Notificação de teste", { description: body });
    }
    setTesting(false);
  }

  async function turnOff() {
    await disablePush();
    toast("Avisos desativados neste aparelho", {
      description: "Eles continuam aparecendo enquanto o Coffe Planner está aberto.",
    });
  }

  const kind = (key: keyof NotificationPrefs, label: string, hint: ReactNode, extra?: ReactNode) => (
    <Row label={label} hint={hint}>
      <div className="flex items-center gap-3">
        {extra}
        <Toggle checked={Boolean(prefs[key])} onChange={(v) => update({ [key]: v })} label={label} />
      </div>
    </Row>
  );

  return (
    <>
      <Card title="Neste aparelho">
        <div className="divide-y divide-border">
          <Row label="Notificações" hint={accessHint(access, here)}>
            {inactive ? (
              <ActionButton variant="primary" disabled={busy} onClick={() => void request()} icon={<Bell aria-hidden />}>
                {busy ? "Ativando…" : "Ativar"}
              </ActionButton>
            ) : (
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${
                    on ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground"
                  }`}
                >
                  {on ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                  {accessLabel(access, here)}
                </span>
                {on ? <ActionButton onClick={() => void turnOff()}>Desativar</ActionButton> : null}
                {here === "failed" && access === "granted" ? (
                  <ActionButton disabled={busy} onClick={() => void request()}>
                    {busy ? "Tentando…" : "Tentar de novo"}
                  </ActionButton>
                ) : null}
              </div>
            )}
          </Row>
          <Row label="Som" hint="Toca junto com cada aviso.">
            <Toggle checked={prefs.sound} onChange={(v) => update({ sound: v })} label="Som nos avisos" />
          </Row>
          <Row
            label="Testar"
            hint={
              on
                ? "Manda um aviso para este aparelho em 5 segundos. Dá tempo de fechar o sistema."
                : "Mostra um aviso agora, com o Coffe Planner aberto."
            }
          >
            <ActionButton onClick={() => void test()} disabled={testing || (access === "granted" && here === null)}>
              Enviar teste
            </ActionButton>
          </Row>
        </div>
      </Card>

      {others.length > 0 ? <OtherDevices devices={others} /> : null}

      <Card title="O que avisar">
        <div className="divide-y divide-border">
          {kind(
            "reminders",
            "Lembrete das atividades",
            noticeHasButtons()
              ? "Antes de cada atividade com horário. Dá para concluir ou adiar pelo próprio aviso."
              : "Antes de cada atividade com horário. Toque no aviso para abrir o sistema e concluir.",
            <select
              aria-label="Quanto tempo antes lembrar"
              value={prefs.leadMin}
              disabled={!prefs.reminders}
              onChange={(e) => update({ leadMin: Number(e.target.value) })}
              className={selectClass}
            >
              {LEAD_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m === 0 ? "Na hora" : m < 60 ? `${m} min antes` : "1 hora antes"}
                </option>
              ))}
            </select>
          )}
          {kind(
            "briefing",
            "Resumo da manhã",
            devices.length > 0
              ? "O que tem para hoje e o que ficou atrasado, neste horário."
              : "O que tem para hoje e o que ficou atrasado, no primeiro acesso depois deste horário.",
            <TimeSelect
              label="Horário do resumo da manhã"
              value={prefs.briefingTime}
              options={BRIEFING_TIMES}
              disabled={!prefs.briefing}
              onChange={(v) => update({ briefingTime: v })}
            />
          )}
          {kind(
            "wrapUp",
            "Fechamento do dia",
            "O que ainda falta. Não aparece quando está tudo concluído.",
            <TimeSelect
              label="Horário do fechamento do dia"
              value={prefs.wrapUpTime}
              options={WRAP_UP_TIMES}
              disabled={!prefs.wrapUp}
              onChange={(v) => update({ wrapUpTime: v })}
            />
          )}
          {kind("assigned", "Atividades recebidas", "Quando o gestor adiciona uma na sua agenda.")}
          {kind("goals", "Metas", "Quando o gestor cria uma para você e quando o prazo está perto ou já passou.")}
          {kind("shareRequests", "Compartilhamentos", "Pedidos para ver sua agenda e respostas aos pedidos que você fez.")}
          {isAdmin ? kind("team", "Equipe", "Cadastros esperando aprovação e pessoas que entraram na empresa.") : null}
          {isAdmin ? kind("billing", "Plano e pagamento", "Fim do teste grátis e fatura em atraso.") : null}
          {org.context?.isPlatformAdmin ? kind("sales", "Vendas", "Contatos enviados pelo site e empresas novas no teste grátis.") : null}
        </div>
      </Card>

      <Card title="Horário de silêncio" description="Nesse período os avisos ficam guardados no sino, sem som e sem aparecer na tela.">
        <div className="divide-y divide-border">
          <Row label="Silenciar todos os dias" hint="Vale para todos os avisos.">
            <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
              <span>das</span>
              <TimeSelect
                label="Início do silêncio"
                value={prefs.quietFrom}
                options={QUIET_TIMES}
                disabled={!prefs.quiet}
                onChange={(v) => update({ quietFrom: v })}
              />
              <span>às</span>
              <TimeSelect
                label="Fim do silêncio"
                value={prefs.quietTo}
                options={QUIET_TIMES}
                disabled={!prefs.quiet}
                onChange={(v) => update({ quietTo: v })}
              />
              <span className="ml-1 inline-flex">
                <Toggle checked={prefs.quiet} onChange={(v) => update({ quiet: v })} label="Horário de silêncio" />
              </span>
            </div>
          </Row>
          {prefs.quiet ? (
            <Row label="Sábado e domingo" hint="Silencia o dia inteiro.">
              <Toggle checked={prefs.quietWeekends} onChange={(v) => update({ quietWeekends: v })} label="Silenciar no fim de semana" />
            </Row>
          ) : null}
        </div>
      </Card>

      <p className="text-xs text-muted-foreground">
        {devices.length > 0
          ? "Com o Coffe Planner fechado, os avisos chegam nos aparelhos ativados. Estas escolhas valem para todos os seus aparelhos; só o som é separado."
          : "Sem ativar, os avisos só chegam com o Coffe Planner aberto. Estas escolhas valem para você neste navegador."}
      </p>
    </>
  );
}

const BRAVE_PRIVACY = "brave://settings/privacy";

/** Os nomes são os que o Brave mostra em português. Uma página não pode abrir as configurações dele. */
function BraveSteps() {
  return (
    <>
      O Brave vem com uma opção desligada, e sem ela os avisos não chegam com o Coffe Planner fechado. Para ligar:
      <ol className="mt-2 list-decimal space-y-1.5 pl-4">
        <li>
          Copie{" "}
          <button
            type="button"
            onClick={() => void copyText(BRAVE_PRIVACY, "Endereço copiado. Cole na barra do navegador.")}
            aria-label={`Copiar ${BRAVE_PRIVACY}`}
            className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 font-medium text-foreground transition-colors hover:bg-muted"
          >
            {BRAVE_PRIVACY}
            <Copy className="h-3 w-3 text-muted-foreground" aria-hidden />
          </button>{" "}
          e cole na barra de endereço, numa aba nova.
        </li>
        <li>
          Ligue <strong className="font-medium text-foreground">Use os serviços do Google para receber mensagens push</strong>.
        </li>
        <li>
          Clique em <strong className="font-medium text-foreground">Reiniciar</strong>, ao lado da opção, e abra o Coffe Planner de novo.
        </li>
      </ol>
      <p className="mt-2">Se ela já estiver ligada, confira a internet e tente de novo.</p>
    </>
  );
}

/** Onde mais a pessoa recebe os avisos com o sistema fechado. */
function OtherDevices({ devices }: { devices: PushDevice[] }) {
  const remove = async (d: PushDevice) => {
    try {
      await removeDevice(d.id);
      toast("Aparelho removido", { description: `${d.aparelho} não recebe mais avisos.` });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <Card title="Outros aparelhos" description="Recebem os avisos com o Coffe Planner fechado.">
      <div className="divide-y divide-border">
        {devices.map((d) => (
          <Row key={d.id} label={d.aparelho} hint={`Ativado em ${new Date(d.created_at).toLocaleDateString("pt-BR")}`}>
            <ActionButton onClick={() => void remove(d)} aria-label={`Remover ${d.aparelho}`}>
              Remover
            </ActionButton>
          </Row>
        ))}
      </div>
    </Card>
  );
}
