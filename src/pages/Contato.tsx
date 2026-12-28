import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Presentation,
  Send,
} from "lucide-react";

const TEAM_SIZES = ["1-10", "11-50", "51-200", "201-500", "500+"];
const PLANS = ["Individual", "Equipe", "Empresa", "Ainda não sei"];

const NEXT_STEPS = [
  {
    icon: MessageSquare,
    title: "Entendemos sua operação",
    text: "Conversamos sobre o tamanho da equipe, a hierarquia e como a rotina é acompanhada hoje.",
  },
  {
    icon: Presentation,
    title: "Mostramos o sistema",
    text: "Uma demonstração com o que faz sentido para o seu time: agenda, indicadores, metas e integrações.",
  },
  {
    icon: CalendarCheck,
    title: "Enviamos a proposta",
    text: "Plano e valor de acordo com o número de usuários, sem compromisso.",
  },
];

const field =
  "h-11 w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 text-sm text-foreground placeholder:text-zinc-500 transition-colors focus:border-primary/70 focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-primary/25";

function Label({ htmlFor, children, optional }: { htmlFor: string; children: string; optional?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-zinc-200">
      {children}
      {optional ? <span className="ml-1 font-normal text-zinc-500">(opcional)</span> : null}
    </label>
  );
}

/** Formata enquanto digita: (11) 98765-4321 */
function maskPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export default function Contato() {
  const [params] = useSearchParams();
  const initialPlan = PLANS.includes(params.get("plano") || "") ? params.get("plano")! : "";

  const [form, setForm] = useState({
    nome: "",
    empresa: "",
    email: "",
    telefone: "",
    cargo: "",
    tamanho_equipe: "",
    plano: initialPlan,
    mensagem: "",
    website: "", // armadilha para robôs (campo escondido)
  });
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const prev = document.title;
    document.title = "Fale com vendas — Coffe Planner";
    return () => {
      document.title = prev;
    };
  }, []);

  const set =
    (k: keyof typeof form) =>
    (e: { target: { value: string } }) =>
      setForm((f) => ({ ...f, [k]: k === "telefone" ? maskPhone(e.target.value) : e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");

    if (form.nome.trim().length < 2) return setError("Informe seu nome.");
    if (form.empresa.trim().length < 2) return setError("Informe o nome da empresa.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      return setError("Informe um e-mail válido.");
    }
    if (!consent) return setError("Marque a autorização de contato para enviar.");

    setSending(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          consentimento: true,
          origem: document.referrer ? new URL(document.referrer).pathname : "direto",
        }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setError(
          data?.error ||
            (res.status === 404 || res.status >= 500
              ? "Não foi possível enviar agora. Tente novamente em instantes."
              : "Confira os dados e tente novamente.")
        );
        return;
      }
      setSent(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("Sem conexão. Verifique a internet e tente novamente.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="dark min-h-[100dvh] bg-[hsl(220,20%,7%)] text-foreground">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="Coffe Planner — início">
            <img src="/coffee.svg" alt="" width={36} height={36} className="h-9 w-9 rounded-lg ring-1 ring-white/10" />
            <span className="whitespace-nowrap text-base font-semibold tracking-tight text-white">Coffe Planner</span>
          </Link>
          <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-white">
            <ArrowLeft size={16} /> Voltar ao site
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:gap-y-10 lg:py-20">
        <section className="lg:col-start-1 lg:row-start-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Fale com vendas</p>
          <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
            Vamos montar a proposta ideal para a sua equipe
          </h1>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            Conte um pouco sobre a sua empresa. Nossa equipe entra em contato pelo e-mail ou telefone
            informado para agendar uma demonstração.
          </p>
        </section>

        <section className="rounded-2xl border border-white/[0.08] bg-zinc-950/70 p-6 shadow-2xl shadow-black/50 sm:p-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
          {sent ? (
            <div className="flex flex-col items-center py-10 text-center" role="status">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 size={30} />
              </span>
              <h2 className="mt-5 text-2xl font-semibold text-white">Recebemos seu contato!</h2>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-zinc-400">
                Obrigado, {form.nome.trim().split(" ")[0]}. Em breve nossa equipe vai falar com você pelo
                e-mail <span className="text-zinc-200">{form.email.trim()}</span>
                {form.telefone ? " ou pelo telefone informado" : ""}.
              </p>
              <Link
                to="/"
                className="mt-8 inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-5 text-sm font-semibold text-white hover:bg-white/[0.06]"
              >
                <ArrowLeft size={16} /> Voltar ao site
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <Label htmlFor="c-nome">Nome</Label>
                  <input id="c-nome" className={field} value={form.nome} onChange={set("nome")} autoComplete="name" placeholder="Seu nome completo" />
                </div>
                <div>
                  <Label htmlFor="c-empresa">Empresa</Label>
                  <input id="c-empresa" className={field} value={form.empresa} onChange={set("empresa")} autoComplete="organization" placeholder="Nome da empresa" />
                </div>
                <div>
                  <Label htmlFor="c-email">E-mail corporativo</Label>
                  <input id="c-email" type="email" inputMode="email" className={field} value={form.email} onChange={set("email")} autoComplete="email" placeholder="voce@empresa.com.br" />
                </div>
                <div>
                  <Label htmlFor="c-tel" optional>
                    Telefone / WhatsApp
                  </Label>
                  <input id="c-tel" type="tel" inputMode="tel" className={field} value={form.telefone} onChange={set("telefone")} autoComplete="tel" placeholder="(11) 98765-4321" />
                </div>
                <div>
                  <Label htmlFor="c-cargo" optional>
                    Cargo
                  </Label>
                  <input id="c-cargo" className={field} value={form.cargo} onChange={set("cargo")} autoComplete="organization-title" placeholder="Ex.: Gerente de operações" />
                </div>
                <div>
                  <Label htmlFor="c-tamanho" optional>
                    Tamanho da equipe
                  </Label>
                  <select id="c-tamanho" className={field} value={form.tamanho_equipe} onChange={set("tamanho_equipe")}>
                    <option value="">Selecione</option>
                    {TEAM_SIZES.map((t) => (
                      <option key={t} value={t}>
                        {t} pessoas
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <Label htmlFor="c-plano" optional>
                  Plano de interesse
                </Label>
                <select id="c-plano" className={field} value={form.plano} onChange={set("plano")}>
                  <option value="">Selecione</option>
                  {PLANS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="c-msg" optional>
                  Como podemos ajudar?
                </Label>
                <textarea
                  id="c-msg"
                  rows={4}
                  maxLength={2000}
                  className={`${field} h-auto resize-y py-2.5`}
                  value={form.mensagem}
                  onChange={set("mensagem")}
                  placeholder="Conte como sua equipe organiza a rotina hoje e o que gostaria de melhorar."
                />
              </div>

              {/* Armadilha para robôs: invisível para pessoas */}
              <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                <label htmlFor="c-website">Site</label>
                <input id="c-website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
              </div>

              <label className="flex cursor-pointer items-start gap-3 text-sm text-zinc-400">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                />
                <span>
                  Autorizo o Coffe Planner a entrar em contato comigo sobre este pedido, usando os dados
                  informados acima, como explica a{" "}
                  <Link to="/privacidade" className="font-medium text-zinc-200 underline underline-offset-2 hover:text-white">
                    Política de Privacidade
                  </Link>
                  .
                </span>
              </label>

              {error ? (
                <div role="alert" className="flex gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2.5 text-sm text-red-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={sending}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:cursor-wait disabled:opacity-70"
              >
                {sending ? (
                  <>
                    <Loader2 size={17} className="animate-spin" /> Enviando…
                  </>
                ) : (
                  <>
                    Enviar e falar com vendas <Send size={16} />
                  </>
                )}
              </button>
            </form>
          )}
        </section>

        <section className="lg:col-start-1 lg:row-start-2">
          <ol className="space-y-6">
            {NEXT_STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-primary">
                  <Icon size={18} />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">
                    {i + 1}. {title}
                  </p>
                  <p className="mt-0.5 text-sm leading-relaxed text-zinc-400">{text}</p>
                </div>
              </li>
            ))}
          </ol>

          <p className="mt-10 text-sm text-zinc-500">
            Já é cliente?{" "}
            <Link to="/login" className="font-medium text-zinc-300 hover:text-white">
              Entrar no sistema
            </Link>
          </p>
        </section>

      </main>
    </div>
  );
}
