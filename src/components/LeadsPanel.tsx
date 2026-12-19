import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Mail, Phone, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Lead = {
  id: string;
  created_at: string;
  nome: string;
  empresa: string;
  email: string;
  telefone: string | null;
  cargo: string | null;
  tamanho_equipe: string | null;
  plano: string | null;
  mensagem: string | null;
  status: "novo" | "em_contato" | "convertido" | "descartado";
};

const STATUS: { value: Lead["status"]; label: string; cls: string }[] = [
  { value: "novo", label: "Novo", cls: "border-primary/60 text-primary" },
  { value: "em_contato", label: "Em contato", cls: "border-amber-500/60 text-amber-700 dark:text-amber-400" },
  { value: "convertido", label: "Convertido", cls: "border-emerald-500/60 text-emerald-700 dark:text-emerald-400" },
  { value: "descartado", label: "Descartado", cls: "border-border text-muted-foreground" },
];

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function whatsappLink(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}`;
}

/** Contatos enviados pelo formulário comercial (/contato). Só para admin. */
export function LeadsPanel({
  embedded = false,
  onNewCount,
}: {
  /** Dentro de uma aba: sem cartão nem título recolhível. */
  embedded?: boolean;
  /** Informa quantos contatos estão como "novo" (para o número na aba). */
  onNewCount?: (n: number) => void;
} = {}) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const [showClosed, setShowClosed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/leads", { headers: await authHeader() });
      const data = (await res.json().catch(() => null)) as { leads?: Lead[]; error?: string } | null;
      if (!res.ok) {
        setError(
          res.status === 404
            ? "A lista de contatos só funciona no site publicado (Vercel)."
            : data?.error || "Não foi possível carregar os contatos."
        );
        return;
      }
      setLeads(data?.leads ?? []);
    } catch {
      setError("Sem conexão com o servidor.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function changeStatus(id: string, status: Lead["status"]) {
    const prev = leads;
    setLeads((ls) => ls.map((l) => (l.id === id ? { ...l, status } : l)));
    const res = await fetch("/api/leads", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...(await authHeader()) },
      body: JSON.stringify({ id, status }),
    }).catch(() => null);
    if (!res?.ok) {
      setLeads(prev);
      setError("Não foi possível atualizar o status.");
    }
  }

  const novos = leads.filter((l) => l.status === "novo").length;
  useEffect(() => {
    onNewCount?.(novos);
  }, [novos, onNewCount]);
  const isOpen = embedded || open;
  const visible = showClosed
    ? leads
    : leads.filter((l) => l.status === "novo" || l.status === "em_contato");

  return (
    <section className={embedded ? "" : "mb-8 rounded-lg border border-border bg-card p-4"}>
      {embedded ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">Pedidos enviados pelo formulário "Fale com vendas" do site.</p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-[13px] font-medium hover:bg-muted"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} aria-hidden /> Atualizar
          </button>
        </div>
      ) : null}
      <div className={embedded ? "hidden" : "flex items-center justify-between gap-3"}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-left"
          aria-expanded={open}
        >
          <h2 className="text-lg font-semibold text-foreground">Contatos comerciais</h2>
          {novos > 0 ? (
            <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
              {novos} {novos === 1 ? "novo" : "novos"}
            </span>
          ) : null}
          <ChevronDown size={18} className={`text-muted-foreground transition-transform ${open ? "" : "-rotate-90"}`} />
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-md p-2 text-muted-foreground hover:text-foreground"
          aria-label="Atualizar contatos"
          title="Atualizar"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
        </button>
      </div>

      {isOpen ? (
        <div className={embedded ? "" : "mt-3"}>
          {!embedded ? (
            <p className="mb-3 text-sm text-muted-foreground">
              Pedidos enviados pelo formulário "Fale com vendas" do site.
            </p>
          ) : null}

          {error ? (
            <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">{error}</p>
          ) : null}

          {!loading && !error && visible.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
              {leads.length === 0 ? "Nenhum contato recebido ainda." : "Nenhum contato em aberto."}
            </p>
          ) : null}

          <ul className="space-y-2">
            {visible.map((l) => {
              const st = STATUS.find((s) => s.value === l.status) ?? STATUS[0];
              return (
                <li key={l.id} className="rounded-lg border border-border bg-card px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">
                        {l.empresa} <span className="font-normal text-muted-foreground">· {l.nome}</span>
                      </div>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        {new Date(l.created_at).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {l.cargo ? ` · ${l.cargo}` : ""}
                        {l.tamanho_equipe ? ` · ${l.tamanho_equipe} pessoas` : ""}
                        {l.plano ? ` · Plano ${l.plano}` : ""}
                      </div>
                    </div>
                    <select
                      value={l.status}
                      onChange={(e) => void changeStatus(l.id, e.target.value as Lead["status"])}
                      className={`h-7 rounded-md border bg-background px-2 text-xs font-medium [color-scheme:light] dark:[color-scheme:dark] ${st.cls}`}
                      aria-label={`Status de ${l.empresa}`}
                    >
                      {STATUS.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {l.mensagem ? (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-foreground/90">{l.mensagem}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <a href={`mailto:${l.email}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
                      <Mail size={14} /> {l.email}
                    </a>
                    {l.telefone ? (
                      <a
                        href={whatsappLink(l.telefone)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-primary hover:underline"
                      >
                        <Phone size={14} /> {l.telefone}
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>

          {leads.some((l) => l.status === "convertido" || l.status === "descartado") ? (
            <button
              type="button"
              onClick={() => setShowClosed((v) => !v)}
              className="mt-3 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              {showClosed ? "Ocultar convertidos e descartados" : "Mostrar convertidos e descartados"}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
