import { useState, type ReactNode } from "react";
import {
  Bell,
  CalendarCheck2,
  CalendarDays,
  ChevronDown,
  CopyPlus,
  Keyboard,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  Link2,
  ListChecks,
  ListPlus,
  Palette,
  Share2,
  Sparkles,
  Sprout,
  Target,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { ActionButton } from "@/components/ui/ActionButton";
import { Modal } from "@/components/ui/Modal";

/** Nome de botão, tela ou tecla dentro do texto. */
function B({ children }: { children: ReactNode }) {
  return <strong className="font-medium text-foreground">{children}</strong>;
}

const TOPICS: { icon: LucideIcon; title: string; text: ReactNode[] }[] = [
  {
    icon: Sparkles,
    title: "Primeiro acesso",
    text: [
      <>
        Entre com seu e-mail e senha. Se a sua empresa ainda não usa o sistema, toque em <B>Criar conta grátis</B> na tela
        de login: você entra como administrador. Se alguém da empresa já usa, peça o link de convite.
      </>,
      <>
        Depois do cadastro, abra o link de confirmação que chega no seu e-mail. Se não chegar, use{" "}
        <B>Reenviar e-mail de confirmação</B>.
      </>,
    ],
  },
  {
    icon: ListPlus,
    title: "Montar sua rotina",
    text: [
      <>
        Na primeira vez, o <B>Início</B> mostra <B>Monte sua rotina</B>: escreva uma atividade por linha e o sistema cria
        as próximas 4 semanas, só nos dias úteis.
      </>,
      <>
        Depois, use <B>Nova atividade</B>, no topo de qualquer tela. Em <B>Repetir</B>, escolha se ela volta nos dias
        úteis, todo dia, toda semana ou todo mês.
      </>,
      <>Ao editar ou excluir uma atividade que se repete, você escolhe se a mudança vale também para as próximas iguais.</>,
    ],
  },
  {
    icon: CalendarDays,
    title: "Agenda do mês e da semana",
    text: [
      <>
        Em <B>Minha agenda</B>, clique no texto da atividade para concluir ou reabrir. O lápis edita. As concluídas vão
        para o fim da lista do dia.
      </>,
      <>
        No <B>Mês</B>, os dias que passaram com algo pendente ficam destacados. Os dias com tudo concluído ganham um ✓.
      </>,
      <>
        Na <B>Semana</B>, escreva em <B>Adicionar</B> e tecle Enter. O ícone de repetir cria a mesma atividade em outros
        dias.
      </>,
    ],
  },
  {
    icon: CopyPlus,
    title: "Copiar a rotina para o mês seguinte",
    text: [
      <>
        No topo da agenda, o botão <B>Copiar</B> leva a rotina do mês que está na tela para o mês seguinte. O que você faz
        toda semana vai para todas as semanas.
      </>,
      <>
        Feriados nacionais e atividades que já existem ficam de fora. Antes de criar, o sistema mostra quantas são. Dá para
        desfazer.
      </>,
    ],
  },
  {
    icon: ListChecks,
    title: "Tarefas",
    text: [
      <>
        A tela <B>Tarefas</B> junta tudo em uma lista, com filtros de período, prioridade e situação. Selecione várias para
        concluir, mudar a data ou excluir de uma vez.
      </>,
    ],
  },
  {
    icon: Bell,
    title: "Avisos",
    text: [
      <>
        O sino guarda os lembretes das atividades com horário, o resumo da manhã, o fechamento do dia, o que o gestor
        adicionou na sua agenda e os pedidos dos colegas. No lembrete, dá para concluir ou adiar ali mesmo.
      </>,
      <>
        Para ser avisado com o sistema fechado, toque em <B>Ativar</B> em <B>Configurações → Notificações</B>, uma vez em
        cada aparelho. No computador, o navegador precisa estar aberto. No mesmo lugar, escolha o que avisar e o horário de
        silêncio.
      </>,
      <>
        No iPhone, adicione antes o Coffe Planner à tela de início. Lá o aviso não tem botões: toque nele para abrir o
        sistema e concluir.
      </>,
    ],
  },
  {
    icon: Target,
    title: "Metas",
    text: [
      <>
        Na sua agenda, a aba <B>Metas</B> mostra aonde você quer chegar e quanto falta. Crie com o valor de hoje, o alvo
        e o prazo, e use <B>Atualizar andamento</B> sempre que o número mudar. Ao chegar ao alvo, ela é concluída.
      </>,
      <>
        O gestor cria metas para a equipe em <B>Equipe</B> ou na agenda da pessoa. Quem recebe atualiza o andamento; o
        alvo e o prazo só mudam com quem criou, com o gestor ou com o administrador.
      </>,
    ],
  },
  {
    icon: Sprout,
    title: "Sua vila",
    text: [
      <>
        Cada atividade que você conclui faz crescer a vila do <B>Início</B>: primeiro as árvores, depois a padaria, as ruas,
        as casas e os prédios. Ela não tem fim: com a cidade completa, uma ponte leva à praia, e depois vêm outros lugares.
      </>,
      <>
        Toque na vila para ver de perto, visitar os lugares que já abriram e saber o que vem em seguida. O botão no canto do
        desenho para o movimento.
      </>,
      <>
        Cada atividade conta uma vez, até 10 por dia. O que já abriu fica, mesmo se você reabrir uma atividade. Só você vê a
        sua vila.
      </>,
      <>
        Para esconder ou mostrar de novo, abra <B>Configurações → Preferências</B>.
      </>,
    ],
  },
  {
    icon: UsersRound,
    title: "Equipe, para gestores",
    text: [
      <>
        Em <B>Equipe</B>, o botão <B>Cadastrar colaborador</B> cria o acesso na hora, com uma senha temporária para você
        enviar pelo WhatsApp. No primeiro acesso, a pessoa cria a senha dela.
      </>,
      <>
        A mesma tela mostra quem está com atividades atrasadas. O ícone de olho escolhe quem aparece no seu menu lateral.
      </>,
      <>
        Para passar uma atividade, use <B>Nova atividade</B> e escolha <B>Para quem</B>: uma pessoa, várias ou a equipe
        toda, com repetição. Na agenda da pessoa, toque em <B>Adicionar</B> no dia.
      </>,
      <>
        Quem recebe vê um aviso e o nome de quem criou. A pessoa conclui e pode mudar a data, mas só o gestor exclui o
        que ele criou. O administrador vê e edita a agenda de todos e cria para quem ele acompanha (o ícone de olho).
      </>,
    ],
  },
  {
    icon: LayoutDashboard,
    title: "Dashboard, para gestores",
    text: [
      <>
        Mostra as atividades da equipe nos últimos 7, 30 ou 365 dias: quanto foi concluído, por dia e por pessoa, e o que
        tem prioridade alta e continua em aberto.
      </>,
    ],
  },
  {
    icon: Share2,
    title: "Compartilhamentos",
    text: [
      <>
        Peça para ver a agenda de um colega pelo e-mail dele. Se ele aceitar, o nome aparece no seu menu, só para ver. Quem
        compartilhou pode parar quando quiser.
      </>,
    ],
  },
  {
    icon: CalendarCheck2,
    title: "Outlook",
    text: [
      <>
        Em <B>Minha agenda</B>, toque em <B>Conectar Outlook</B>, entre na sua conta da Microsoft e autorize. É só uma vez.
      </>,
      <>
        Os compromissos dos próximos 90 dias entram como atividades. Para buscar novidades, use <B>Sincronizar Outlook</B>.
      </>,
    ],
  },
  {
    icon: Lightbulb,
    title: "Anotação rápida",
    text: [
      <>
        O ícone de lâmpada guarda uma ideia sem sair da tela. Só você vê suas anotações. As concluídas somem depois de 24
        horas.
      </>,
    ],
  },
  {
    icon: Link2,
    title: "Links",
    text: [
      <>
        Guarde em <B>Links</B> os endereços que você abre todo dia. Um clique abre o site em outra aba. Eles também
        aparecem no Início.
      </>,
    ],
  },
  {
    icon: KeyRound,
    title: "Senha",
    text: [
      <>
        Para trocar a senha, abra <B>Configurações → Segurança</B>. Se esqueceu, toque em <B>Esqueceu a senha?</B> na tela
        de login e siga o link que chega no seu e-mail.
      </>,
      <>Perdeu um aparelho? Troque a senha em outro: o perdido sai da conta e para de receber avisos.</>,
    ],
  },
  {
    icon: Palette,
    title: "Temas",
    text: [
      <>
        No botão da paleta, no topo, escolha o visual do sistema: Clássico, Minimalista, Ciberpunk, Café, Quadrinhos ou
        Caderno. Cada um tem modo claro e modo escuro.
      </>,
      <>
        No celular, abra o menu, toque no seu nome e em <B>Temas</B>. A escolha vale só para o aparelho em que você está.
      </>,
    ],
  },
  {
    icon: Keyboard,
    title: "Atalhos de teclado",
    text: [
      <>
        <B>N</B> cria uma atividade, <B>Ctrl + K</B> busca e <B>Alt + Shift + I</B> abre a anotação rápida. A tecla{" "}
        <B>?</B> mostra todos os atalhos.
      </>,
    ],
  },
];

/** Guia de uso: um assunto por vez. */
export function TutorialModal({
  onClose,
  start = 1,
}: {
  onClose: () => void;
  /** Assunto que já vem aberto. Quem está dentro do sistema já passou do primeiro acesso. */
  start?: number;
}) {
  return (
    <Modal
      open
      onClose={onClose}
      title="Como usar o Coffe Planner"
      description="Toque em um assunto para abrir."
      footer={
        <ActionButton variant="primary" onClick={onClose}>
          Fechar
        </ActionButton>
      }
    >
      <div className="-my-2 divide-y divide-border">
        {TOPICS.map(({ icon: Icon, title, text }, i) => (
          <details key={title} open={i === start} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-md py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
              <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 flex-1">{title}</span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-2 pb-4 pl-[1.625rem] pr-2 text-[13px] leading-relaxed text-muted-foreground">
              {text.map((p, j) => (
                <p key={j}>{p}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </Modal>
  );
}

/** Link da tela de login para o mesmo guia. */
export function LoginTutorialLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="block w-full text-center text-xs text-zinc-400 transition-colors hover:text-zinc-200"
      >
        Como usar o sistema
      </button>
      {open ? <TutorialModal start={0} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
