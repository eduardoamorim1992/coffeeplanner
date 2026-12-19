import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  CalendarCheck,
  CalendarSync,
  Check,
  ChevronDown,
  Eye,
  Menu,
  Network,
  Repeat,
  Smartphone,
  Target,
  Trophy,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

/** Para onde vão os botões comerciais ("Pedir demonstração", "Falar com vendas"). */
const CONTACT_HREF = "/contato";

const NAV = [
  { href: "#recursos", label: "Recursos" },
  { href: "#como-funciona", label: "Como funciona" },
  { href: "#planos", label: "Planos" },
  { href: "#perguntas", label: "Perguntas" },
];

const VALUES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Eye,
    title: "Visibilidade da operação",
    text: "Gestores enxergam o que cada pessoa da equipe está fazendo, o que foi entregue e o que está atrasado — sem cobrar por mensagem ou planilha.",
  },
  {
    icon: CalendarCheck,
    title: "Rotina organizada",
    text: "Cada colaborador planeja o dia e a semana com prioridades e horários, recebe lembretes e não deixa tarefa importante para trás.",
  },
  {
    icon: Target,
    title: "Metas conectadas ao dia a dia",
    text: "Objetivos e resultados-chave ficam ao lado das atividades, para que a estratégia vire execução e seja acompanhada de perto.",
  },
];

const FEATURES: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: CalendarCheck,
    title: "Agenda mensal e semanal",
    text: "Atividades por dia com horário, prioridade e status, em visão de mês ou de semana.",
  },
  {
    icon: Repeat,
    title: "Recorrência e replicação",
    text: "Repita tarefas diárias, semanais ou mensais e replique a rotina para o mês seguinte em um clique.",
  },
  {
    icon: Bell,
    title: "Lembretes e notificações",
    text: "Avisos antes de cada atividade, resumo do dia e central de notificações no navegador e no celular.",
  },
  {
    icon: BarChart3,
    title: "Dashboard de indicadores",
    text: "Taxa de conclusão, pendências e evolução diária, de cada pessoa ou da equipe inteira.",
  },
  {
    icon: Trophy,
    title: "Ranking e conquistas",
    text: "Sequência de dias produtivos, conquistas e ranking da equipe para manter o engajamento.",
  },
  {
    icon: Target,
    title: "OKRs",
    text: "Cadastre objetivos, resultados-chave e prazos e acompanhe o que já foi concluído.",
  },
  {
    icon: Network,
    title: "Hierarquia e permissões",
    text: "Cada gestor vê apenas a própria equipe; colaboradores podem autorizar quem acompanha suas atividades.",
  },
  {
    icon: CalendarSync,
    title: "Integração com Outlook",
    text: "Importe os compromissos da agenda do Outlook ou de qualquer calendário .ics.",
  },
  {
    icon: Smartphone,
    title: "Funciona no celular",
    text: "Acesse pelo navegador ou instale como aplicativo, sem passar por loja.",
  },
];

const STEPS = [
  {
    title: "Cadastre sua equipe",
    text: "Crie os acessos e defina quem responde a quem: analistas, coordenadores, gerentes e diretoria.",
  },
  {
    title: "Organize a rotina",
    text: "Cada pessoa planeja as atividades do dia e da semana, com prioridades, horários e lembretes.",
  },
  {
    title: "Acompanhe os resultados",
    text: "Gestores veem indicadores, pendências e metas da equipe em tempo real e agem antes do atraso.",
  },
];

const AUDIENCE: { icon: LucideIcon; role: string; text: string }[] = [
  {
    icon: UserRound,
    role: "Analistas e assistentes",
    text: "Um lugar só para o planejamento do dia, com lembretes e o histórico do que foi entregue.",
  },
  {
    icon: Users,
    role: "Coordenadores e supervisores",
    text: "Acompanhe a agenda e as pendências de cada pessoa da equipe sem precisar perguntar.",
  },
  {
    icon: Briefcase,
    role: "Gerentes e diretoria",
    text: "Indicadores consolidados por área para decidir com base em dados, não em impressões.",
  },
];

const PLANS: {
  name: string;
  tagline: string;
  features: string[];
  highlight?: boolean;
}[] = [
  {
    name: "Essencial",
    tagline: "Para organizar a rotina individual.",
    features: [
      "Agenda mensal e semanal",
      "Recorrência e replicação de tarefas",
      "Lembretes e notificações",
      "Dashboard pessoal e conquistas",
      "Acesso pelo celular",
    ],
  },
  {
    name: "Equipe",
    tagline: "Para gestores que acompanham pessoas.",
    highlight: true,
    features: [
      "Tudo do Essencial",
      "Hierarquia de gestores e equipes",
      "Dashboard da equipe e ranking",
      "OKRs com prazos",
      "Integração com Outlook e calendários .ics",
    ],
  },
  {
    name: "Empresa",
    tagline: "Para várias áreas e níveis de gestão.",
    features: [
      "Tudo do Equipe",
      "Visão executiva de toda a organização",
      "Gestão centralizada de usuários",
      "Implantação assistida",
      "Atendimento prioritário",
    ],
  },
];

const FAQ = [
  {
    q: "Preciso instalar alguma coisa?",
    a: "Não. O Coffe Planner funciona no navegador do computador e do celular. Se quiser, é possível instalá-lo como aplicativo direto pelo navegador.",
  },
  {
    q: "Cada gestor vê os dados de todo mundo?",
    a: "Não. Cada gestor vê apenas as pessoas vinculadas à sua equipe. A diretoria e os administradores têm a visão consolidada, e o próprio colaborador pode autorizar outras pessoas a acompanhar suas atividades.",
  },
  {
    q: "Funciona com a agenda do Outlook?",
    a: "Sim. É possível conectar a conta do Outlook para importar os compromissos, ou usar o link de qualquer calendário no formato .ics.",
  },
  {
    q: "Como é definido o preço?",
    a: "O valor depende do número de usuários e do plano escolhido. Fale com a gente para receber uma proposta sob medida para a sua empresa.",
  },
  {
    q: "Quanto tempo leva para começar a usar?",
    a: "A configuração é rápida: basta cadastrar os usuários e definir os gestores de cada equipe. Cada pessoa já pode planejar a rotina no mesmo dia.",
  },
];

function useLoggedIn(): boolean {
  const [loggedIn, setLoggedIn] = useState(false);
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setLoggedIn(Boolean(data.session));
    });
    return () => {
      active = false;
    };
  }, []);
  return loggedIn;
}

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Coffe Planner — início">
      <img
        src="/coffee.svg"
        alt=""
        width={36}
        height={36}
        className="h-9 w-9 rounded-lg object-contain ring-1 ring-white/10"
      />
      <span className="whitespace-nowrap text-base font-semibold tracking-tight text-white">Coffe Planner</span>
    </Link>
  );
}

function SectionHeading({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{title}</h2>
      {text ? <p className="mt-4 text-base leading-relaxed text-zinc-400">{text}</p> : null}
    </div>
  );
}

const primaryBtn =
  "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950";
const secondaryBtn =
  "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-white/[0.03] px-5 text-sm font-semibold text-white transition hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40";

/** Ilustração do produto feita em HTML (calendário + indicadores). */
function ProductPreview() {
  const days = Array.from({ length: 35 }, (_, i) => i - 1);
  const busy: Record<number, string> = {
    2: "bg-emerald-500",
    3: "bg-emerald-500",
    6: "bg-amber-500",
    9: "bg-emerald-500",
    10: "bg-primary",
    13: "bg-emerald-500",
    16: "bg-amber-500",
    17: "bg-emerald-500",
    20: "bg-primary",
    23: "bg-emerald-500",
  };
  return (
    <div className="relative" aria-hidden>
      <div className="absolute -inset-6 rounded-[2rem] bg-primary/20 blur-3xl" />
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-950/90 shadow-2xl shadow-black/60">
        <div className="flex items-center gap-1.5 border-b border-white/[0.06] px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-3 text-[11px] text-zinc-500">coffeplanner.online</span>
        </div>
        <div className="grid gap-4 p-4 sm:grid-cols-[1.4fr_1fr] sm:p-5">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Dezembro</span>
              <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary">
                Mensal
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
                <span key={i} className="pb-1 text-center text-[9px] text-zinc-500">
                  {d}
                </span>
              ))}
              {days.map((d) => (
                <div
                  key={d}
                  className={`relative aspect-square rounded-md border text-[9px] ${
                    d === 18
                      ? "border-primary/70 bg-primary/10 text-white"
                      : "border-white/[0.06] bg-white/[0.02] text-zinc-500"
                  }`}
                >
                  {d > 0 && d <= 31 ? <span className="absolute left-1 top-0.5">{d}</span> : null}
                  {busy[d] ? (
                    <span className={`absolute bottom-1 left-1 h-1 w-3 rounded-full ${busy[d]}`} />
                  ) : null}
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-3">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="text-[10px] text-zinc-500">Taxa de conclusão</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-400">92%</p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-[92%] rounded-full bg-emerald-500" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="text-[10px] text-zinc-500">Concluídas</p>
                <p className="mt-1 text-lg font-semibold text-white">148</p>
              </div>
              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="text-[10px] text-zinc-500">Pendentes</p>
                <p className="mt-1 text-lg font-semibold text-amber-400">12</p>
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
              <p className="mb-2 text-[10px] text-zinc-500">Hoje</p>
              {[
                ["08:30", "Reunião de alinhamento", "bg-primary"],
                ["10:00", "Relatório semanal", "bg-amber-500"],
                ["14:00", "Visita ao cliente", "bg-emerald-500"],
              ].map(([h, t, c]) => (
                <div key={h} className="flex items-center gap-2 py-1">
                  <span className={`h-1.5 w-1.5 rounded-full ${c}`} />
                  <span className="text-[10px] tabular-nums text-zinc-500">{h}</span>
                  <span className="truncate text-[11px] text-zinc-200">{t}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const loggedIn = useLoggedIn();
  const [menuOpen, setMenuOpen] = useState(false);
  const year = new Date().getFullYear();

  useEffect(() => {
    const prev = document.title;
    document.title = "Coffe Planner — Gestão de rotina, metas e equipes";
    return () => {
      document.title = prev;
    };
  }, []);

  const enterLink = loggedIn ? (
    <Link to="/dashboard" className={secondaryBtn + " h-9 px-4"}>
      Ir para o sistema
    </Link>
  ) : (
    <Link to="/login" className={secondaryBtn + " h-9 px-4"}>
      Entrar
    </Link>
  );

  return (
    <div className="dark min-h-[100dvh] scroll-smooth bg-[hsl(220,20%,7%)] text-foreground">
      {/* Cabeçalho */}
      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[hsl(220,20%,7%)]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Brand />
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Seções">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="text-sm text-zinc-400 transition hover:text-white">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="hidden items-center gap-3 lg:flex">
            {enterLink}
            <Link to={CONTACT_HREF} className={primaryBtn + " h-9 px-4"}>
              Pedir demonstração
            </Link>
          </div>
          <button
            type="button"
            className="rounded-md p-2 text-zinc-300 lg:hidden"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {menuOpen ? (
          <div className="border-t border-white/[0.06] px-5 pb-5 pt-2 lg:hidden">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setMenuOpen(false)}
                className="block py-3 text-sm text-zinc-300"
              >
                {n.label}
              </a>
            ))}
            <div className="mt-3 grid gap-3">
              <Link to={loggedIn ? "/dashboard" : "/login"} className={secondaryBtn}>
                {loggedIn ? "Ir para o sistema" : "Entrar"}
              </Link>
              <Link to={CONTACT_HREF} className={primaryBtn}>
                Pedir demonstração
              </Link>
            </div>
          </div>
        ) : null}
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute left-1/2 top-0 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-16 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-zinc-300">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                Planejamento e gestão de equipes
              </p>
              <h1 className="mt-6 text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
                A rotina da sua equipe, organizada e{" "}
                <span className="text-primary">visível</span>.
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-zinc-400">
                O Coffe Planner une agenda de atividades, lembretes, indicadores e metas em um só
                lugar. Cada pessoa organiza o próprio dia; cada gestor acompanha a equipe em tempo
                real.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Link to={CONTACT_HREF} className={primaryBtn}>
                  Pedir demonstração <ArrowRight size={17} />
                </Link>
                <a href="#recursos" className={secondaryBtn}>
                  Conhecer os recursos
                </a>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-zinc-400">
                {["Sem instalação", "Funciona no celular", "Integra com Outlook"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <Check size={15} className="text-primary" /> {t}
                  </li>
                ))}
              </ul>
            </div>
            <ProductPreview />
          </div>
        </section>

        {/* Proposta de valor */}
        <section className="border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeading
              eyebrow="Por que Coffe Planner"
              title="Menos cobrança por mensagem. Mais clareza sobre o que está sendo feito."
              text="Planilhas, grupos e cadernos espalham a rotina da equipe. O Coffe Planner reúne tudo e transforma o dia a dia em informação para decidir."
            />
            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {VALUES.map(({ icon: Icon, title, text }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-7"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Icon size={20} />
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Recursos */}
        <section id="recursos" className="scroll-mt-16 border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeading
              eyebrow="Recursos"
              title="Tudo o que a equipe precisa para planejar e entregar"
            />
            <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.07] sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <div key={title} className="bg-[hsl(220,20%,7%)] p-7">
                  <Icon size={20} className="text-primary" />
                  <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="scroll-mt-16 border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeading eyebrow="Como funciona" title="Comece a usar em três passos" />
            <ol className="mt-14 grid gap-6 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-2xl border border-white/[0.07] bg-white/[0.02] p-7">
                  <span className="text-sm font-semibold tabular-nums text-primary">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="mt-3 text-lg font-semibold text-white">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{s.text}</p>
                </li>
              ))}
            </ol>

            <div className="mt-16 grid gap-6 md:grid-cols-3">
              {AUDIENCE.map(({ icon: Icon, role, text }) => (
                <div key={role} className="flex gap-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-zinc-200">
                    <Icon size={18} />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-white">{role}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-zinc-400">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="scroll-mt-16 border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <SectionHeading
              eyebrow="Planos"
              title="Um plano para cada momento da sua empresa"
              text="O valor é definido pelo número de usuários e pelo plano. Fale com a gente e receba uma proposta sob medida."
            />
            <div className="mt-14 grid gap-6 lg:grid-cols-3">
              {PLANS.map((p) => (
                <div
                  key={p.name}
                  className={`relative flex flex-col rounded-2xl border p-7 ${
                    p.highlight
                      ? "border-primary/60 bg-primary/[0.06] shadow-xl shadow-primary/10"
                      : "border-white/[0.07] bg-white/[0.02]"
                  }`}
                >
                  {p.highlight ? (
                    <span className="absolute -top-3 left-7 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">
                      Recomendado
                    </span>
                  ) : null}
                  <h3 className="text-lg font-semibold text-white">{p.name}</h3>
                  <p className="mt-1 text-sm text-zinc-400">{p.tagline}</p>
                  <p className="mt-6 text-3xl font-semibold tracking-tight text-white">Sob consulta</p>
                  <p className="mt-1 text-xs text-zinc-500">Valor por usuário, conforme o tamanho da equipe</p>
                  <ul className="mt-7 flex-1 space-y-3">
                    {p.features.map((f) => (
                      <li key={f} className="flex gap-2.5 text-sm text-zinc-300">
                        <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={`${CONTACT_HREF}?plano=${encodeURIComponent(p.name)}`}
                    className={`mt-8 w-full ${p.highlight ? primaryBtn : secondaryBtn}`}
                  >
                    Falar com vendas
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Perguntas frequentes */}
        <section id="perguntas" className="scroll-mt-16 border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <SectionHeading eyebrow="Perguntas frequentes" title="Tire suas dúvidas" />
            <div className="mt-12 divide-y divide-white/[0.07] rounded-2xl border border-white/[0.07] bg-white/[0.02]">
              {FAQ.map((f) => (
                <details key={f.q} className="group px-6 py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-base font-medium text-white [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <ChevronDown
                      size={18}
                      className="shrink-0 text-zinc-500 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-zinc-400">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Chamada final */}
        <section className="border-t border-white/[0.06] py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="relative overflow-hidden rounded-3xl border border-primary/30 bg-gradient-to-br from-primary/20 via-primary/[0.07] to-transparent px-8 py-14 text-center sm:px-14">
              <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                Pronto para organizar a rotina da sua equipe?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-base text-zinc-300">
                Peça uma demonstração e veja na prática como o Coffe Planner funciona para a sua operação.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Link to={CONTACT_HREF} className={primaryBtn}>
                  Pedir demonstração <ArrowRight size={17} />
                </Link>
                <Link to={loggedIn ? "/dashboard" : "/login"} className={secondaryBtn}>
                  {loggedIn ? "Ir para o sistema" : "Já tenho conta"}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-zinc-500 sm:flex-row sm:px-8">
          <Brand />
          <p>© {year} Coffe Planner. Todos os direitos reservados.</p>
          <div className="flex gap-5">
            <Link to="/login" className="hover:text-zinc-300">
              Entrar
            </Link>
            <Link to={CONTACT_HREF} className="hover:text-zinc-300">
              Contato
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
