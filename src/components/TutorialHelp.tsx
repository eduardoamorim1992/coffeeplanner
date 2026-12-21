import {
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ActionButton } from "@/components/ui/ActionButton";
import {
  BookOpen,
  CalendarDays,
  LayoutDashboard,
  Share2,
  Users,
  X,
  KeyRound,
  Sparkles,
  Repeat,
  RefreshCw,
  CalendarCheck2,
  Lightbulb,
  HelpCircle,
  Link2,
  UserPlus,
} from "lucide-react";

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-border bg-muted/30 px-3 py-3 sm:px-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        {title}
      </h3>
      <div className="space-y-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
        {children}
      </div>
    </section>
  );
}

export function TutorialModal({ onClose }: { onClose: () => void }) {
  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose]
  );

  useEffect(() => {
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onKey]);

  const layer = (
    <div
      className="fixed inset-0 z-[100050] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-black/50"
        aria-label="Fechar tutorial"
        onClick={onClose}
      />
      <div
        className="relative z-10 flex max-h-[min(90dvh,760px)] w-full max-w-lg flex-col overflow-hidden rounded-lg border border-border bg-background shadow-xl ring-1 ring-white/10 dark:bg-zinc-950 dark:ring-white/5"
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p
              id="tutorial-title"
              className="text-base font-semibold leading-tight text-foreground"
            >
              Guia rápido — CoffePlanner
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Passo a passo para usar o sistema no dia a dia.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-4">
          <Section icon={Sparkles} title="Primeiro acesso">
            <p>
              Faça login com o e-mail e a senha cadastrados. Se a sua empresa
              ainda não usa o sistema, clique em{" "}
              <strong className="text-foreground">Criar conta grátis</strong> na
              tela de login: você cria a conta e entra como administrador da
              sua empresa. O nome da empresa você ajusta depois, em{" "}
              <strong className="text-foreground">Configurações → Empresa</strong>.
              Se alguém da sua empresa já usa, peça a ele o{" "}
              <strong className="text-foreground">link de convite</strong>.
            </p>
            <p>
              Depois do cadastro, abra o link de confirmação que enviamos para o
              seu e-mail antes de entrar.
            </p>
          </Section>

          <Section icon={Users} title="Menu lateral (usuários)">
            <p>
              À esquerda aparecem as <strong className="text-foreground">pessoas</strong>{" "}
              que você acompanha: sua equipe (se for gestor) e colegas que
              autorizaram ver as atividades deles em{" "}
              <strong className="text-foreground">Compartilhamentos</strong>.
            </p>
            <p>
              O administrador escolhe quem aparece na lista em{" "}
              <strong className="text-foreground">Equipe</strong>, clicando no
              ícone de olho ao lado de cada pessoa.
            </p>
            <p>
              Toque no nome para abrir o <strong className="text-foreground">calendário</strong>{" "}
              daquela pessoa. O número ao lado indica as tarefas ainda não concluídas (no grupo, a soma de todos).
            </p>
          </Section>

          <Section icon={CalendarDays} title="Calendário e atividades">
            <p>
              No calendário, adicione atividades por dia, marque como concluídas
              e use o gráfico ou a aba <strong className="text-foreground">OKR</strong>{" "}
              para acompanhar objetivos, quando disponível.
            </p>
            <p>
              Gestores costumam ver a equipe agregada; analistas veem em geral
              só o próprio planejamento, salvo permissões extras.
            </p>
          </Section>

          <Section icon={Repeat} title="Replicar na semana (ícone de repetir)">
            <p>
              Na visão <strong className="text-foreground">Semana</strong>, cada
              atividade tem um botão com ícone de repetir (azul). Ele abre um
              painel para escolher em quais{" "}
              <strong className="text-foreground">dias da semana</strong> do{" "}
              <strong className="text-foreground">mês atual</strong> você quer
              criar a mesma tarefa (mesmo texto, horário e prioridade).
            </p>
            <p>
              Há atalhos: dias da semana que já têm atividades nesta semana,
              segunda a sexta, semana inteira ou só o mesmo dia da semana da
              tarefa original. O sistema não duplica se já existir uma combinação
              igual (data + hora + título + prioridade).
            </p>
          </Section>

          <Section icon={RefreshCw} title="Replicar para o próximo mês (botão azul)">
            <p>
              No topo do calendário, o botão{" "}
              <strong className="text-foreground">Replicar p/ próximo mês</strong>{" "}
              usa o <strong className="text-foreground">mês que está visível</strong>{" "}
              na aba <strong className="text-foreground">Mensal</strong> como
              origem. Depois de confirmar, o sistema copia cada atividade desse
              mês para <strong className="text-foreground">todas as datas do mês seguinte</strong>{" "}
              que coincidem com o <strong className="text-foreground">mesmo dia da semana</strong>{" "}
              (ex.: toda segunda, toda terça…). Atividades já existentes no
              destino com o mesmo horário e título são ignoradas.
            </p>
            <p>
              Esse botão só aparece quando você está vendo{" "}
              <strong className="text-foreground">o seu próprio calendário</strong>{" "}
              (não o de outro usuário no menu lateral).
            </p>
          </Section>

          <Section icon={CalendarCheck2} title="Conectar o Outlook (agenda automática)">
            <p>
              No calendário, toque em{" "}
              <strong className="text-foreground">Conectar Outlook</strong>, faça
              login na sua conta da Microsoft e autorize. É preciso fazer isso{" "}
              <strong className="text-foreground">uma única vez</strong>.
            </p>
            <p>
              A partir daí, seus compromissos da agenda do Outlook entram{" "}
              <strong className="text-foreground">automaticamente</strong> como
              atividades (próximos 90 dias), com o prefixo{" "}
              <strong className="text-foreground">[Outlook]</strong> no título.
              Depois de conectado, o botão vira{" "}
              <strong className="text-foreground">Sincronizar Outlook</strong> para
              buscar novidades quando quiser. Disponível só no{" "}
              <strong className="text-foreground">seu calendário</strong>.
            </p>
          </Section>

          <Section icon={Lightbulb} title="Insight rápido (notação rápida)">
            <p>
              O botão flutuante de <strong className="text-foreground">insight rápido</strong>{" "}
              (canto da tela) abre uma captura rápida: anote ideias em uma ou duas
              frases, use tags e modelos quando disponíveis, e salve na lista.
              Atalho de teclado:{" "}
              <strong className="text-foreground">Alt + Shift + I</strong>.
            </p>
            <p>
              Os insights ficam na sua conta: você pode editar, marcar como
              concluído, fixar, copiar ou exportar — são independentes do
              calendário de atividades.
            </p>
          </Section>

          <Section icon={LayoutDashboard} title="Dashboard">
            <p>
              O <strong className="text-foreground">Dashboard</strong>{" "}
              (menu superior, para perfis com acesso) mostra indicadores do
              período — visão da organização ou da sua equipe, conforme seu
              papel.
            </p>
          </Section>

          <Section icon={Share2} title="Compartilhamentos">
            <p>
              Em <strong className="text-foreground">Compartilhamentos</strong>{" "}
              você pode pedir por email permissão para ver as atividades de um
              colega. Ele aprova ou recusa; se aprovar, o nome dele aparece no
              menu para você acompanhar.
            </p>
          </Section>

          <Section icon={UserPlus} title="Cadastrar colaborador (gestores)">
            <p>
              Em <strong className="text-foreground">Equipe</strong>, o botão{" "}
              <strong className="text-foreground">Cadastrar colaborador</strong>{" "}
              cria o acesso na hora, com uma senha temporária. Envie o acesso por
              WhatsApp ou copie a mensagem: no primeiro login a pessoa cria a
              senha dela.
            </p>
            <p>
              Quem você cadastra já entra na sua lista do menu lateral.
            </p>
          </Section>

          <Section icon={Link2} title="Links">
            <p>
              Guarde em <strong className="text-foreground">Links</strong> os
              endereços que você abre todo dia (ERP, portais, planilhas). Um
              clique abre o site numa aba nova do navegador. Os mais recentes
              também aparecem no Início.
            </p>
          </Section>

          <Section icon={KeyRound} title="Senha e conta">
            <p>
              Para trocar a senha, abra{" "}
              <strong className="text-foreground">Configurações → Segurança</strong>. Em{" "}
              <strong className="text-foreground">Esqueci minha senha</strong>{" "}
              na tela de login você recebe um link por email para redefinir.
            </p>
          </Section>
        </div>

        <div className="shrink-0 border-t border-border bg-muted/20 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-lg bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:opacity-95"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === "undefined") return null;

  return createPortal(layer, document.body);
}

/** Botão que abre o guia (use no header ou em qualquer tela logada). */
export function TutorialHelpButton({
  className = "",
  collapsedLabel,
  iconOnly,
}: {
  className?: string;
  /** Se definido, esconde o texto em telas pequenas */
  collapsedLabel?: boolean;
  /** Só o ícone (barra do topo) */
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {iconOnly ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="Como usar o sistema"
          aria-label="Como usar o sistema"
          className={`touch-target rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${className}`}
        >
          <HelpCircle className="h-[18px] w-[18px]" aria-hidden />
        </button>
      ) : (
        <ActionButton
          onClick={() => setOpen(true)}
          title="Como usar o sistema"
          variant="secondary"
          icon={<BookOpen className="h-4 w-4" aria-hidden />}
          className={className}
        >
          <span className={collapsedLabel ? "hidden sm:inline" : ""}>Tutorial</span>
        </ActionButton>
      )}
      {open ? <TutorialModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Link de texto para a tela de login (mesmo conteúdo do tutorial). */
export function LoginTutorialLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full text-center text-sm text-zinc-400 hover:text-white underline underline-offset-2"
      >
        Guia rápido — como usar o sistema
      </button>
      {open ? <TutorialModal onClose={() => setOpen(false)} /> : null}
    </>
  );
}
