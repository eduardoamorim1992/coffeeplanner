import { useState, type ReactNode } from "react";
import { Bell, Check } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/Card";
import { ActionButton } from "@/components/ui/ActionButton";
import { Row, Toggle, selectClass } from "@/components/settings/SettingsRow";
import { useNotificationPermission } from "@/hooks/useNotificationPermission";
import {
  BRIEFING_TIMES,
  LEAD_OPTIONS,
  WRAP_UP_TIMES,
  setPrefs,
  showSystemNotification,
  useNotificationCenter,
  type NotificationPrefs,
} from "@/lib/notificationCenter";
import { useOrgContext } from "@/lib/organization";
import { playNotificationChime } from "@/lib/playNotificationChime";
import { useDirectory } from "@/lib/teamDirectory";

const QUIET_TIMES = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, "0")}:00`);

const ACCESS_LABEL = {
  granted: "Ativadas",
  denied: "Bloqueadas pelo navegador",
  default: "Desativadas",
  unsupported: "Não disponíveis aqui",
} as const;

function accessHint(access: keyof typeof ACCESS_LABEL): string {
  if (access === "granted") return "Os avisos aparecem no computador ou no celular mesmo com o sistema em segundo plano.";
  if (access === "denied")
    return "Para liberar, clique no ícone ao lado do endereço do site, permita as notificações e recarregue a página.";
  if (access === "default") return "Sem elas, os avisos só aparecem com o sistema aberto na sua frente.";
  if (/iPhone|iPad|iPod/i.test(navigator.userAgent))
    return "No iPhone e no iPad, toque em Compartilhar e em Adicionar à Tela de Início. Abra o sistema pelo ícone novo e ative os avisos aqui.";
  return "Este navegador não mostra notificações. Os avisos continuam aparecendo dentro do sistema.";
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
  const { access, request } = useNotificationPermission();
  const { isAdmin } = useDirectory();
  const org = useOrgContext();
  const [testing, setTesting] = useState(false);

  const update = (patch: Partial<NotificationPrefs>) => setPrefs(patch);

  async function test() {
    setTesting(true);
    const sent = await showSystemNotification("Notificação de teste", {
      body: "É assim que os avisos do Coffe Planner chegam.",
      tag: "teste",
      href: "/configuracoes?aba=notificacoes",
      silent: !prefs.sound,
    });
    if (!sent) {
      if (prefs.sound) playNotificationChime();
      toast("Notificação de teste", { description: "É assim que os avisos do Coffe Planner chegam." });
    }
    setTesting(false);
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
          <Row label="Notificações do navegador" hint={accessHint(access)}>
            {access === "default" ? (
              <ActionButton variant="primary" onClick={() => void request()} icon={<Bell aria-hidden />}>
                Ativar
              </ActionButton>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${
                  access === "granted" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground"
                }`}
              >
                {access === "granted" ? <Check className="h-3.5 w-3.5" aria-hidden /> : null}
                {ACCESS_LABEL[access]}
              </span>
            )}
          </Row>
          <Row label="Som" hint="Toca junto com cada aviso.">
            <Toggle checked={prefs.sound} onChange={(v) => update({ sound: v })} label="Som nos avisos" />
          </Row>
          <Row label="Testar" hint="Mostra um aviso agora, do jeito que ele chega neste aparelho.">
            <ActionButton onClick={() => void test()} disabled={testing}>
              Enviar teste
            </ActionButton>
          </Row>
        </div>
      </Card>

      <Card title="O que avisar">
        <div className="divide-y divide-border">
          {kind(
            "reminders",
            "Lembrete das atividades",
            "Antes de cada atividade com horário. Dá para concluir ou adiar pelo próprio aviso.",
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
            "O que tem para hoje e o que ficou atrasado, no primeiro acesso depois deste horário.",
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
          {kind("goals", "Metas perto do prazo", "Uma semana antes, na véspera, no dia e quando o prazo passa.")}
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
        Os avisos chegam enquanto o Coffe Planner está aberto numa aba ou instalado como aplicativo. Estas escolhas valem
        para você neste navegador.
      </p>
    </>
  );
}
