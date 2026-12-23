import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { LEGAL, identificacaoLegal } from "@/lib/legal";

export type LegalSection = { id: string; title: string; content: ReactNode };

/** Canal de contato dos documentos: o e-mail, se houver, senão o formulário. */
export function ContatoLegal() {
  const email = LEGAL.email.trim();
  if (email) {
    return (
      <>
        e-mail <a href={`mailto:${email}`}>{email}</a>
      </>
    );
  }
  return <Link to="/contato">formulário de contato</Link>;
}

/** Moldura dos documentos públicos (Termos de uso, Política de privacidade). */
export function LegalPage({
  eyebrow = "Documentos",
  title,
  intro,
  sections,
}: {
  eyebrow?: string;
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  useEffect(() => {
    const prev = document.title;
    document.title = `${title} — Coffe Planner`;
    return () => {
      document.title = prev;
    };
  }, [title]);

  const ident = identificacaoLegal();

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

      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-8 lg:py-16">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">{title}</h1>
        <p className="mt-3 text-sm text-zinc-500">Última atualização: {LEGAL.atualizadoEm}</p>
        <div className="mt-6 space-y-3 text-base leading-relaxed text-zinc-300 [&_a]:font-medium [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-primary">
          {intro}
        </div>

        <nav aria-label="Nesta página" className="mt-8 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
          <p className="text-sm font-medium text-white">Nesta página</p>
          <ol className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-zinc-400 transition hover:text-white">
                  {i + 1}. {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="mt-12 space-y-10">
          {sections.map((s, i) => (
            <section key={s.id} id={s.id} aria-labelledby={`${s.id}-titulo`} className="scroll-mt-6">
              <h2 id={`${s.id}-titulo`} className="text-xl font-semibold tracking-tight text-white">
                {i + 1}. {s.title}
              </h2>
              <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-zinc-300 [&_a]:font-medium [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-primary [&_strong]:font-semibold [&_strong]:text-white [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 marker:[&_ul]:text-zinc-600">
                {s.content}
              </div>
            </section>
          ))}
        </div>
      </main>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 py-8 text-sm text-zinc-500 sm:flex-row sm:px-8">
          <div className="text-center sm:text-left">
            <p>© {new Date().getFullYear()} Coffe Planner. Todos os direitos reservados.</p>
            {ident ? <p className="mt-1 text-xs text-zinc-600">{ident}</p> : null}
          </div>
          <nav className="flex flex-wrap justify-center gap-x-5 gap-y-2" aria-label="Documentos">
            <Link to="/termos" className="hover:text-zinc-300">
              Termos de uso
            </Link>
            <Link to="/privacidade" className="hover:text-zinc-300">
              Privacidade
            </Link>
            <Link to="/contato" className="hover:text-zinc-300">
              Contato
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
