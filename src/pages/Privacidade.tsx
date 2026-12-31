import { Link } from "react-router-dom";
import { ContatoLegal, LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { identificacaoLegal } from "@/lib/legal";

/**
 * Política de privacidade (rascunho para revisão jurídica). Descreve o que o
 * sistema faz hoje: se um fornecedor ou um dado guardado mudar, atualize aqui.
 */
export default function Privacidade() {
  const ident = identificacaoLegal();

  const sections: LegalSection[] = [
    {
      id: "controlador",
      title: "Quem cuida dos seus dados",
      content: (
        <>
          <p>
            {ident ? `O Coffe Planner é oferecido por ${ident}, que é o controlador` : "O Coffe Planner é o controlador"}{" "}
            dos dados das contas, dos contatos comerciais e da cobrança.
          </p>
          <p>
            Já os dados que cada empresa cliente registra sobre a própria equipe, como atividades, metas e hierarquia, são
            de responsabilidade dessa empresa, que é a controladora deles. Nesse caso, o Coffe Planner atua como operador:
            trata os dados só para prestar o serviço, conforme as instruções da empresa.
          </p>
        </>
      ),
    },
    {
      id: "dados",
      title: "Quais dados tratamos",
      content: (
        <ul>
          <li>
            <strong>Conta:</strong> nome, e-mail, senha (guardada apenas em formato protegido, nunca em texto), função na
            empresa e quem é o seu gestor.
          </li>
          <li>
            <strong>Uso do sistema:</strong> atividades, horários, prioridades e status, metas, links salvos,
            notificações, quantas atividades contaram para a sua vila do café, que só você vê, e as autorizações de
            acompanhamento que você concede.
          </li>
          <li>
            <strong>Acessos:</strong> data e hora do último acesso e do último login, que o administrador da empresa pode
            ver, e registros técnicos, como o endereço IP, mantidos por segurança.
          </li>
          <li>
            <strong>Cobrança:</strong> nome ou razão social e CPF ou CNPJ de quem assina, enviados ao Asaas para emitir as
            faturas. No Coffe Planner ficam só a identificação da assinatura e a situação dos pagamentos. Os dados do
            cartão são digitados na página do Asaas e não passam por nós.
          </li>
          <li>
            <strong>Agenda do Outlook (opcional):</strong> se você conectar a sua conta Microsoft, guardamos a autorização
            de acesso e importamos os seus compromissos como atividades. Você pode desconectar quando quiser.
          </li>
          <li>
            <strong>Avisos no aparelho (opcional):</strong> se você ativar as notificações, guardamos o endereço de envio que
            o seu navegador cria, o nome do aparelho (como &quot;Chrome no Windows&quot;), o seu fuso horário e o registro dos
            avisos. Você pode desativar em cada aparelho quando quiser.
          </li>
          <li>
            <strong>Contato comercial:</strong> nome, e-mail, telefone, empresa, cargo, tamanho da equipe e mensagem,
            quando você preenche o formulário de contato.
          </li>
        </ul>
      ),
    },
    {
      id: "finalidades",
      title: "Para que usamos os dados",
      content: (
        <>
          <ul>
            <li>
              <strong>Prestar o serviço:</strong> criar e manter a conta, mostrar agenda, painéis e metas e enviar
              lembretes (execução de contrato).
            </li>
            <li>
              <strong>E-mails do serviço:</strong> confirmação de cadastro, troca de senha e avisos da conta (execução de
              contrato).
            </li>
            <li>
              <strong>Cobrança:</strong> emitir as faturas e guardar os registros exigidos pela legislação fiscal (execução
              de contrato e cumprimento de obrigação legal).
            </li>
            <li>
              <strong>Segurança:</strong> proteger as contas, evitar fraudes e corrigir erros (legítimo interesse e
              obrigação legal de guardar registros de acesso).
            </li>
            <li>
              <strong>Contatos comerciais:</strong> responder quem pede uma demonstração, com a autorização dada no
              formulário (procedimentos preliminares a um contrato).
            </li>
            <li>
              <strong>Integração com o Outlook:</strong> só se você conectar a sua conta (consentimento, que você revoga
              desconectando).
            </li>
            <li>
              <strong>Avisos no aparelho:</strong> só se você ativar as notificações (consentimento, que você revoga
              desativando).
            </li>
          </ul>
          <p>Não vendemos dados pessoais e não usamos os dados das empresas para publicidade.</p>
        </>
      ),
    },
    {
      id: "compartilhamento",
      title: "Com quem compartilhamos",
      content: (
        <>
          <p>Contamos com fornecedores que nos ajudam a prestar o serviço. Cada um recebe só o necessário:</p>
          <ul>
            <li>
              <strong>Supabase:</strong> banco de dados e autenticação.
            </li>
            <li>
              <strong>Vercel:</strong> hospedagem do site e dos servidores.
            </li>
            <li>
              <strong>Asaas:</strong> emissão e recebimento das faturas.
            </li>
            <li>
              <strong>Resend:</strong> envio dos e-mails do sistema.
            </li>
            <li>
              <strong>Microsoft:</strong> somente se você conectar a agenda do Outlook.
            </li>
            <li>
              <strong>Google, Apple, Mozilla ou Microsoft, conforme o seu navegador:</strong> entregam os avisos no aparelho,
              somente se você ativar as notificações. O conteúdo vai criptografado e só o seu aparelho consegue ler.
            </li>
          </ul>
          <p>
            Dentro da empresa cliente, administradores e gestores veem as atividades das pessoas da sua equipe, conforme a
            hierarquia definida pela empresa, e cada pessoa pode autorizar outras a acompanhar as próprias atividades.
          </p>
          <p>Também podemos compartilhar dados quando a lei ou uma ordem judicial exigir.</p>
        </>
      ),
    },
    {
      id: "internacional",
      title: "Transferência para fora do Brasil",
      content: (
        <p>
          Alguns desses fornecedores guardam ou processam dados em servidores fora do Brasil, como nos Estados Unidos.
          Escolhemos empresas que adotam medidas de segurança e de proteção de dados compatíveis com a LGPD.
        </p>
      ),
    },
    {
      id: "cookies",
      title: "Cookies e armazenamento no navegador",
      content: (
        <p>
          Não usamos cookies de publicidade nem ferramentas de rastreamento. O navegador guarda apenas o necessário para
          manter você conectado, lembrar preferências como tema e notificações e permitir instalar o Coffe Planner como
          aplicativo.
        </p>
      ),
    },
    {
      id: "retencao",
      title: "Por quanto tempo guardamos",
      content: (
        <ul>
          <li>
            Os dados ficam guardados enquanto a conta da empresa existir, inclusive depois de um cancelamento, para que a
            empresa possa voltar de onde parou.
          </li>
          <li>O administrador pode pedir a exclusão definitiva dos dados da empresa a qualquer momento.</li>
          <li>
            Quando o administrador exclui uma pessoa, apagamos o acesso dela e os dados ligados a ela, como atividades,
            metas e a conexão com o Outlook.
          </li>
          <li>
            O registro dos avisos é apagado depois de 60 dias. O aparelho sai da lista quando você sai da conta nele ou
            desativa as notificações.
          </li>
          <li>Registros de cobrança e de acesso são guardados pelo prazo que a lei exige, mesmo após a exclusão da conta.</li>
        </ul>
      ),
    },
    {
      id: "direitos",
      title: "Seus direitos",
      content: (
        <>
          <p>Pela Lei Geral de Proteção de Dados, você pode pedir a qualquer momento:</p>
          <ul>
            <li>a confirmação de que tratamos seus dados e o acesso a eles;</li>
            <li>a correção de dados incompletos, inexatos ou desatualizados;</li>
            <li>a anonimização, o bloqueio ou a eliminação de dados desnecessários ou tratados em desacordo com a lei;</li>
            <li>a portabilidade dos dados para outro fornecedor;</li>
            <li>a eliminação dos dados tratados com o seu consentimento e a revogação desse consentimento;</li>
            <li>informações sobre com quem compartilhamos os seus dados.</li>
          </ul>
          <p>
            Parte disso você mesmo faz no sistema, em Configurações. Para o resto, fale com a gente pelo nosso{" "}
            <ContatoLegal />: respondemos em até 15 dias. Se os seus dados foram registrados pela empresa em que você
            trabalha, o pedido também pode ser feito ao administrador dela.
          </p>
          <p>Você também pode apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD).</p>
        </>
      ),
    },
    {
      id: "seguranca",
      title: "Segurança",
      content: (
        <>
          <p>
            Os dados trafegam por conexão criptografada (HTTPS), o acesso exige login e cada empresa só enxerga os próprios
            dados, separados por regras de acesso no banco de dados. Os dados de pagamento ficam com o Asaas.
          </p>
          <p>
            Nenhum sistema é totalmente imune a falhas. Se ocorrer um incidente de segurança que possa trazer risco ou dano
            relevante, avisamos as pessoas afetadas e a ANPD, como a lei determina.
          </p>
        </>
      ),
    },
    {
      id: "menores",
      title: "Menores de idade",
      content: <p>O Coffe Planner é feito para uso profissional e não se destina a menores de 18 anos.</p>,
    },
    {
      id: "alteracoes",
      title: "Mudanças nesta política",
      content: (
        <p>
          Podemos atualizar esta política. Quando a mudança for relevante, avisamos no sistema ou por e-mail. A data da
          última atualização fica no topo desta página.
        </p>
      ),
    },
    {
      id: "contato",
      title: "Contato e encarregado",
      content: (
        <p>
          Para dúvidas e pedidos sobre dados pessoais, fale com o nosso encarregado pelo <ContatoLegal />.
          {ident ? ` Controlador: ${ident}.` : ""}
        </p>
      ),
    },
  ];

  return (
    <LegalPage
      title="Política de privacidade"
      intro={
        <p>
          Esta política explica quais dados pessoais o Coffe Planner trata, para quê, com quem compartilha e como você
          exerce os seus direitos, de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, a LGPD). Ela
          complementa os <Link to="/termos">Termos de uso</Link>.
        </p>
      }
      sections={sections}
    />
  );
}
