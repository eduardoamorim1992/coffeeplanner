# CoffePlanner

Planejamento semanal, metas e acompanhamento de equipes em um só lugar.

Cada pessoa organiza a própria agenda de atividades; gestores acompanham a
equipe com indicadores, ranking e alertas. Funciona no navegador e pode ser
instalado como app (PWA) no computador e no celular.

## Recursos

- **Calendário** mensal e semanal, com feriados nacionais e semanas numeradas (ISO)
- **Tarefas recorrentes** e replicação para a semana ou para o próximo mês
- **Metas** com alvo, andamento e prazo; o gestor cria e acompanha as da equipe
- **Dashboard executivo** da equipe: indicadores, evolução, ranking e alertas
- **Insight rápido** (Alt + Shift + I): anotações com tags e modelos
- **Notificações**: briefing do dia, lembretes antes dos compromissos e pedidos
  de compartilhamento, com histórico e preferências. Chegam no celular e no
  computador mesmo com o sistema fechado, nos aparelhos que a pessoa ativar
- **Compartilhamento** de agenda entre colegas, com aprovação
- **Integração com o Outlook** (Microsoft Graph): compromissos viram atividades
- **Sequência e conquistas** para incentivar a constância
- **Vila do café** no Início: cresce com as atividades concluídas e só a própria
  pessoa vê
- **Administração**: aprovação de cadastros, papéis, gestores, último login e
  exclusão de contas

## Tecnologias

| Camada | Stack |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Recharts |
| Backend | Funções serverless na Vercel (`api/`) |
| Banco e autenticação | Supabase (Postgres + Auth + RLS) |
| E-mail | Resend |

## Rodando localmente

Requisitos: Node.js 20+.

```sh
npm install
npm run dev        # http://localhost:8080
```

> **Atenção:** sem um `.env`, o app local usa o **Supabase de produção**.
> Para desenvolver sem mexer em dados reais, crie um projeto Supabase de teste
> e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (veja `.env.example`).

As funções de `api/` (exclusão de contas, último login, Outlook, e-mails) só
rodam na Vercel. Para testá-las localmente use `npx vercel dev`.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção em `dist/` |
| `npm run typecheck` | Checagem de tipos (TypeScript) |
| `npm run lint` | ESLint |
| `npm test` | Testes (Vitest) |

## Variáveis de ambiente

Veja [`.env.example`](.env.example). Na Vercel, configure em
*Settings → Environment Variables*:

| Variável | Onde | Para quê |
| --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | servidor | Funções de admin (secretas) |
| `RESEND_API_KEY`, `APP_FROM_EMAIL`, `APP_LOGIN_URL` | servidor | E-mail de aprovação, aviso de novos contatos comerciais e e-mails do teste grátis |
| `LEADS_NOTIFY_EMAIL` | servidor | Opcional. E-mails (separados por vírgula) que recebem os contatos do formulário `/contato`; sem ela, avisa todos os admins |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT_ID`, `MS_REDIRECT_URI` | servidor | Outlook (ver [OUTLOOK_SETUP.md](OUTLOOK_SETUP.md)) |
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | frontend | Opcional: outro projeto Supabase |

## Estrutura

```
api/              funções serverless (Vercel)
  _lib/           autenticação, cliente admin do Supabase, proteção SSRF e as
                  regras das notificações, que as telas também usam
public/           manifest, service worker, ícones
src/
  components/     componentes de tela
  contexts/       provedores React (avisos)
  hooks/          hooks (sessão, lembretes, tema)
  lib/            regras e acesso a dados (Supabase, feriados, notificações)
  pages/          páginas (rotas)
supabase/
  migrations/     migrações SQL
```

## Avisos com o sistema fechado

O banco confere de minuto em minuto se há algo para avisar (`pg_cron`) e, se
houver, chama `/api/touch?acao=enviar`, que envia por Web Push. Tudo começa em
`supabase/migrations/20261225120000_avisos_no_aparelho.sql`, que também explica
como ver as execuções e como desligar.

Um aparelho sai da lista quando a pessoa sai da conta nele, desliga os avisos, o
remove em Configurações → Notificações ou troca a senha em outro aparelho.

Não há chave para cadastrar: a do Web Push é calculada a partir da
`SUPABASE_SERVICE_ROLE_KEY`. Se esse segredo for trocado, cada aparelho se
inscreve de novo sozinho quando a pessoa abre o sistema; até lá, não recebe.

O Brave do computador vem com o serviço de avisos desligado, e a inscrição falha.
Nele, Configurações → Notificações mostra os passos para ligar. Na pergunta da
permissão, o Brave também vem marcado "até eu fechar este site": sem trocar para
"para sempre", ele esquece a permissão ao fechar a página. A tela avisa na hora.

## Deploy

Cada push na branch `main` publica automaticamente na Vercel.
O GitHub Actions roda checagem de tipos, testes e build em cada push e pull request.
