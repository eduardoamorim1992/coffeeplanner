import { Link } from "react-router-dom";
import { ContatoLegal, LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { identificacaoLegal } from "@/lib/legal";
import { CARENCIA_DIAS, PRECOS, TESTE_GRATIS_DIAS, formatarReais } from "@/lib/billing";

/** "R$ 30,00" sem quebrar a linha no meio. */
function Preco({ valor }: { valor: number }) {
  return <span className="whitespace-nowrap">{formatarReais(valor)}</span>;
}

/** Termos de uso (rascunho para revisão jurídica). Preços e prazos vêm das regras da cobrança. */
export default function Termos() {
  const ident = identificacaoLegal();

  const sections: LegalSection[] = [
    {
      id: "aceite",
      title: "Aceitação",
      content: (
        <>
          <p>
            Estes termos regem o uso do Coffe Planner, sistema on-line disponível em coffeplanner.online
            {ident ? `, oferecido por ${ident}` : ""}. Ao criar uma conta ou usar o sistema, você declara que leu e
            concorda com estes termos e com a <Link to="/privacidade">Política de privacidade</Link>.
          </p>
          <p>Se você usa o Coffe Planner em nome de uma empresa, declara também que tem autorização para aceitá-los por ela.</p>
        </>
      ),
    },
    {
      id: "servico",
      title: "O serviço",
      content: (
        <>
          <p>
            O Coffe Planner é um sistema para planejar atividades e acompanhar equipes e metas, usado pelo navegador do
            computador ou do celular, sem instalação. Ele é oferecido como serviço, por assinatura mensal.
          </p>
          <p>
            Os recursos podem ser melhorados, alterados ou substituídos com o tempo. Quando uma mudança retirar algo
            importante do que foi contratado, avisamos com antecedência.
          </p>
        </>
      ),
    },
    {
      id: "conta",
      title: "Conta e responsabilidades",
      content: (
        <ul>
          <li>As informações do cadastro devem ser verdadeiras e mantidas atualizadas.</li>
          <li>Cada pessoa tem o próprio acesso. Guarde a sua senha e avise a gente se suspeitar de uso indevido.</li>
          <li>
            Quem cria a conta da empresa é o administrador: ele convida ou cadastra as pessoas, define os gestores e
            responde pelo uso do sistema pela empresa, inclusive por ter base legal para registrar os dados da equipe.
          </li>
          <li>O sistema é para uso profissional, por maiores de 18 anos.</li>
        </ul>
      ),
    },
    {
      id: "teste",
      title: "Teste grátis",
      content: (
        <>
          <p>
            Toda empresa nova tem {TESTE_GRATIS_DIAS} dias de teste grátis, com todos os recursos e sem informar cartão.
            Não há cobrança automática no fim do teste: para continuar, o administrador assina em Configurações → Plano.
          </p>
          <p>Sem assinatura, o acesso fica bloqueado até o pagamento. Os dados continuam guardados nesse período.</p>
        </>
      ),
    },
    {
      id: "precos",
      title: "Planos e preços",
      content: (
        <>
          <ul>
            <li>
              <strong>Individual:</strong> <Preco valor={PRECOS.individual} /> por mês, para 1 pessoa.
            </li>
            <li>
              <strong>Equipe:</strong> <Preco valor={PRECOS.equipe} /> por mês, para o gestor e até{" "}
              {PRECOS.incluidasNaEquipe - 1} colaboradores. Cada pessoa a mais soma <Preco valor={PRECOS.porPessoaExtra} />{" "}
              por mês.
            </li>
          </ul>
          <p>
            O plano acompanha o número de pessoas ativas na empresa: ao cadastrar ou excluir alguém, a mensalidade é
            ajustada automaticamente, inclusive na fatura em aberto.
          </p>
          <p>
            Podemos reajustar os preços. Avisamos com pelo menos 30 dias de antecedência, e o novo valor vale a partir da
            fatura seguinte ao aviso.
          </p>
        </>
      ),
    },
    {
      id: "pagamento",
      title: "Pagamento",
      content: (
        <ul>
          <li>
            A cobrança é mensal, por Pix, boleto ou cartão de crédito, feita pelo Asaas, nosso parceiro de pagamentos. Os
            dados do cartão são digitados na página do Asaas e não passam pelo Coffe Planner.
          </li>
          <li>
            O primeiro vencimento é no dia em que o teste termina (ou no dia da assinatura, se o teste já acabou). Os
            seguintes vencem no mesmo dia dos meses seguintes.
          </li>
          <li>
            Depois do primeiro pagamento, se uma fatura vencer em aberto, o acesso continua por mais {CARENCIA_DIAS} dias.
            Passado esse prazo, fica bloqueado até a confirmação do pagamento.
          </li>
        </ul>
      ),
    },
    {
      id: "cancelamento",
      title: "Cancelamento",
      content: (
        <>
          <p>
            O administrador pode cancelar a assinatura a qualquer momento em Configurações → Plano, sem multa nem
            fidelidade.
          </p>
          <p>
            Ao cancelar, as faturas em aberto são removidas e nenhuma nova é gerada. O acesso continua até o fim do período
            já pago (ou do teste) e depois fica bloqueado. Para voltar, basta assinar de novo: o tempo que já estava pago é
            respeitado e os dados continuam lá enquanto a conta existir.
          </p>
          <p>
            Valores já pagos não são devolvidos, exceto nos casos previstos em lei, como o direito de arrependimento do
            consumidor.
          </p>
        </>
      ),
    },
    {
      id: "uso",
      title: "Uso permitido",
      content: (
        <>
          <p>Ao usar o Coffe Planner, você se compromete a não:</p>
          <ul>
            <li>usar o sistema para atividades ilegais ou que violem direitos de outras pessoas;</li>
            <li>tentar acessar dados de outras empresas ou contornar as regras de segurança;</li>
            <li>sobrecarregar, copiar, revender ou fazer engenharia reversa do sistema;</li>
            <li>registrar conteúdo ofensivo, discriminatório ou que você não tenha o direito de usar.</li>
          </ul>
          <p>
            Podemos suspender ou encerrar contas que descumprirem estas regras, avisando o administrador sempre que
            possível.
          </p>
        </>
      ),
    },
    {
      id: "dados",
      title: "Dados da empresa",
      content: (
        <>
          <p>
            Os dados que a empresa registra no sistema, como atividades, metas e equipes, pertencem a ela. Nós os tratamos
            apenas para prestar o serviço, como explica a <Link to="/privacidade">Política de privacidade</Link>.
          </p>
          <p>
            O administrador pode pedir uma cópia ou a exclusão definitiva dos dados da empresa pelo nosso <ContatoLegal />.
          </p>
        </>
      ),
    },
    {
      id: "disponibilidade",
      title: "Disponibilidade e suporte",
      content: (
        <>
          <p>
            Trabalhamos para manter o sistema no ar o tempo todo, mas podem ocorrer interrupções por manutenção, falhas de
            fornecedores ou da internet, ou por motivos fora do nosso controle. Sempre que possível, manutenções
            programadas são avisadas com antecedência.
          </p>
          <p>
            Dúvidas e pedidos de suporte podem ser enviados pelo nosso <ContatoLegal />.
          </p>
        </>
      ),
    },
    {
      id: "responsabilidade",
      title: "Limites de responsabilidade",
      content: (
        <>
          <p>
            O Coffe Planner é uma ferramenta de organização: as decisões tomadas com base nas informações do sistema são de
            quem as toma, e a exatidão dos dados registrados é de quem os registra.
          </p>
          <p>
            Não respondemos por danos indiretos, como lucros cessantes ou perda de oportunidades. Quando a lei permitir,
            nossa responsabilidade total fica limitada ao valor pago pela empresa nos 12 meses anteriores ao fato. Nada
            nestes termos afasta direitos que a lei garante ao consumidor.
          </p>
        </>
      ),
    },
    {
      id: "propriedade",
      title: "Propriedade intelectual",
      content: (
        <p>
          O software, a marca e o visual do Coffe Planner pertencem aos seus titulares. A assinatura dá direito de usar o
          sistema enquanto estiver ativa, sem transferir nenhum direito sobre ele.
        </p>
      ),
    },
    {
      id: "alteracoes",
      title: "Mudanças nestes termos",
      content: (
        <p>
          Podemos atualizar estes termos. Mudanças relevantes são avisadas no sistema ou por e-mail antes de valer. Se você
          continuar usando o Coffe Planner depois disso, a nova versão passa a valer para você. A data da última
          atualização fica no topo desta página.
        </p>
      ),
    },
    {
      id: "lei",
      title: "Lei aplicável",
      content: (
        <p>Estes termos seguem as leis do Brasil. Se você for consumidor, pode recorrer ao foro do seu domicílio.</p>
      ),
    },
    {
      id: "contato",
      title: "Contato",
      content: (
        <p>
          Fale com a gente pelo nosso <ContatoLegal />.{ident ? ` Responsável: ${ident}.` : ""}
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      title="Termos de uso"
      intro={
        <p>
          Estes são os termos para usar o Coffe Planner. Eles explicam o que oferecemos, como funcionam o teste grátis, a
          cobrança e o cancelamento, e o que esperamos de quem usa o sistema.
        </p>
      }
      sections={sections}
    />
  );
}
