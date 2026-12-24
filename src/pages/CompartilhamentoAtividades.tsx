import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, Send, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { ActionButton } from "@/components/ui/ActionButton";
import { Card, EmptyState } from "@/components/ui/Card";
import { inputClass } from "@/components/ui/Modal";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { LoadError } from "@/components/ui/LoadError";
import { emitSharesChanged, onSharesChanged, respondShare, stopSharing } from "@/lib/notificationActions";
import { supabase } from "@/lib/supabase";
import { getMyProfile } from "@/lib/tasks";
import { confirmAction } from "@/lib/uiStore";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Row = {
  id: string;
  requester_id: string;
  target_id: string;
  status: "pending" | "approved" | "rejected";
};

type Share = Row & { nome: string; email: string };

const STATUS: Record<Row["status"], { label: string; className: string }> = {
  pending: { label: "Aguardando", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  approved: { label: "Liberada", className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" },
  rejected: { label: "Não liberada", className: "bg-muted text-muted-foreground" },
};

/** Junta o nome e o e-mail da outra pessoa de cada pedido. */
async function withPeople(rows: Row[], other: "requester_id" | "target_id"): Promise<Share[]> {
  const ids = [...new Set(rows.map((r) => r[other]))];
  if (ids.length === 0) return [];
  const { data, error } = await supabase.from("users").select("id, nome, email").in("id", ids);
  if (error) throw error;
  const people = new Map((data ?? []).map((u) => [u.id as string, u]));
  return rows.map((r) => {
    const p = people.get(r[other]);
    return { ...r, nome: p?.nome || "Pessoa removida", email: p?.email || "" };
  });
}

export default function CompartilhamentoAtividades() {
  const [incoming, setIncoming] = useState<Share[]>([]);
  const [outgoing, setOutgoing] = useState<Share[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  /** Pedido sendo respondido ou removido, ou "novo" enquanto envia. */
  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try {
      const me = await getMyProfile();
      if (!me) throw new Error("sem perfil");
      const list = (column: "target_id" | "requester_id") =>
        supabase
          .from("activity_share_requests")
          .select("id, requester_id, target_id, status")
          .eq(column, me.id)
          .order("created_at", { ascending: false });
      const [received, sent] = await Promise.all([list("target_id"), list("requester_id")]);
      if (received.error || sent.error) throw received.error ?? sent.error;
      const [inc, out] = await Promise.all([
        withPeople(received.data as Row[], "requester_id"),
        withPeople(sent.data as Row[], "target_id"),
      ]);
      setIncoming(inc);
      setOutgoing(out);
      setLoaded(true);
      setFailed(false);
    } catch (err) {
      console.error("compartilhamentos:", err);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    // Um pedido também pode ser respondido pelo sino.
    return onSharesChanged(() => void load());
  }, [load]);

  async function run(id: string, action: () => Promise<unknown>) {
    setBusy(id);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  }

  /** Devolve o motivo quando não dá para enviar. */
  async function sendRequest(clean: string): Promise<string> {
    const me = await getMyProfile().catch(() => null);
    if (!me) return "Não foi possível identificar sua conta. Atualize a página.";
    const { data: target, error: findError } = await supabase.from("users").select("id, nome").eq("email", clean).maybeSingle();
    if (findError) return "O servidor não respondeu. Tente de novo em alguns minutos.";
    if (!target) return "Ninguém da sua empresa usa este e-mail no sistema.";
    if (target.id === me.id) return "Este é o seu próprio e-mail.";
    const { error } = await supabase
      .from("activity_share_requests")
      .insert({ requester_id: me.id, target_id: target.id, status: "pending" });
    if (error) {
      return error.code === "23505"
        ? "Você já fez um pedido para esta pessoa. Ele está na lista abaixo."
        : "Não foi possível enviar o pedido. Tente de novo.";
    }
    toast.success("Pedido enviado", { description: `${target.nome} recebe um aviso e decide se libera a agenda.` });
    return "";
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) {
      setFormError("Digite um e-mail válido.");
      return;
    }
    setFormError("");
    await run("novo", async () => {
      const problem = await sendRequest(clean);
      setFormError(problem);
      if (problem) return;
      setEmail("");
      await load();
    });
  }

  async function stop(r: Share) {
    const ok = await confirmAction({
      title: `Parar de compartilhar com ${r.nome}?`,
      description: "A pessoa deixa de ver sua agenda na hora. Você pode liberar de novo quando quiser.",
      confirmLabel: "Parar de compartilhar",
      tone: "danger",
    });
    if (ok) await run(r.id, () => stopSharing(r.id));
  }

  async function remove(r: Share) {
    if (r.status === "approved") {
      const ok = await confirmAction({
        title: `Deixar de ver a agenda de ${r.nome}?`,
        description: "Para ver de novo, você vai precisar fazer outro pedido.",
        confirmLabel: "Deixar de ver",
        tone: "danger",
      });
      if (!ok) return;
    }
    await run(r.id, async () => {
      const { error } = await supabase.from("activity_share_requests").delete().eq("id", r.id);
      if (error) {
        toast.error("Não foi possível remover o pedido. Tente de novo.");
        return;
      }
      toast.success("Pedido removido");
      emitSharesChanged();
    });
  }

  const waiting = incoming.filter((r) => r.status === "pending");
  const answered = incoming.filter((r) => r.status !== "pending");

  return (
    <AppShell crumbs={[{ label: "Principal", to: "/inicio" }, "Compartilhamentos"]} maxWidth="max-w-3xl">
      <PageHeader
        title="Compartilhamentos"
        description="Peça para ver a agenda de um colega e escolha quem pode ver a sua. Quem vê não altera nada."
      />

      {waiting.length > 0 ? (
        <Card title={`Esperando sua resposta (${waiting.length})`} bodyClassName="p-0" className="border-amber-500/50">
          <ul className="divide-y divide-border">
            {waiting.map((r) => (
              <PersonRow key={r.id} share={r} detail="Quer ver sua agenda">
                <ActionButton
                  variant="primary"
                  disabled={busy !== null}
                  onClick={() => void run(r.id, () => respondShare(r.id, true))}
                  icon={<Check aria-hidden />}
                >
                  Liberar
                </ActionButton>
                <ActionButton
                  disabled={busy !== null}
                  onClick={() => void run(r.id, () => respondShare(r.id, false))}
                  icon={<X aria-hidden />}
                >
                  Recusar
                </ActionButton>
              </PersonRow>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card title="Pedir para ver uma agenda">
        <form onSubmit={(e) => void onSubmit(e)} noValidate>
          <label htmlFor="share-email" className="mb-1.5 block text-[13px] font-medium">
            E-mail do colega
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="share-email"
              type="email"
              inputMode="email"
              autoComplete="off"
              placeholder="colega@empresa.com.br"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setFormError("");
              }}
              aria-invalid={Boolean(formError)}
              aria-describedby={formError ? "share-email-error" : undefined}
              className={`${inputClass} sm:flex-1`}
            />
            <ActionButton
              type="submit"
              variant="primary"
              disabled={busy !== null}
              className="sm:h-9"
              icon={busy === "novo" ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            >
              {busy === "novo" ? "Enviando…" : "Enviar pedido"}
            </ActionButton>
          </div>
          {formError ? (
            <p id="share-email-error" role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
              {formError}
            </p>
          ) : null}
        </form>
      </Card>

      {failed ? <LoadError message="Não foi possível carregar os compartilhamentos." onRetry={load} /> : null}

      {loading ? (
        <SkeletonRows rows={4} />
      ) : !loaded ? null : (
        <>
          <Card title="Agendas que você pediu para ver" bodyClassName="p-0">
            {outgoing.length === 0 ? (
              <EmptyState icon={<Share2 />} title="Nenhum pedido ainda" description="Os pedidos que você fizer aparecem aqui." />
            ) : (
              <ul className="divide-y divide-border">
                {outgoing.map((r) => (
                  <PersonRow key={r.id} share={r} status={r.status}>
                    {r.status === "approved" ? (
                      <Link to={`/user/${r.target_id}`} className="text-[13px] font-medium text-primary hover:underline">
                        Ver agenda
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void remove(r)}
                      aria-label={`Remover o pedido feito para ${r.nome}`}
                      className="text-[13px] text-muted-foreground hover:text-foreground hover:underline disabled:opacity-50"
                    >
                      Remover
                    </button>
                  </PersonRow>
                ))}
              </ul>
            )}
          </Card>

          {answered.length > 0 ? (
            <Card title="Quem pediu para ver a sua agenda" bodyClassName="p-0">
              <ul className="divide-y divide-border">
                {answered.map((r) => (
                  <PersonRow key={r.id} share={r} status={r.status}>
                    {r.status === "approved" ? (
                      <ActionButton disabled={busy !== null} onClick={() => void stop(r)}>
                        Parar de compartilhar
                      </ActionButton>
                    ) : (
                      <ActionButton disabled={busy !== null} onClick={() => void run(r.id, () => respondShare(r.id, true))}>
                        Liberar agora
                      </ActionButton>
                    )}
                  </PersonRow>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      )}
    </AppShell>
  );
}

function PersonRow({
  share,
  status,
  detail,
  children,
}: {
  share: Share;
  status?: Row["status"];
  detail?: string;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {share.nome}
          {status ? (
            <span className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS[status].className}`}>{STATUS[status].label}</span>
          ) : null}
        </p>
        <p className="break-all text-xs text-muted-foreground">{detail ? `${detail} · ${share.email}` : share.email}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">{children}</div>
    </li>
  );
}
