import { useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Plus, RotateCcw, Target, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, inputClass } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { confirmAction } from "@/lib/uiStore";
import { supabase } from "@/lib/supabase";

interface OKRItem {
  id: string;
  objective: string;
  keyResults: string[];
  createdAt: string;
  completed: boolean;
  /** YYYY-MM-DD ou null */
  targetDate: string | null;
}

function formatTargetDateBR(iso: string | null): string | null {
  if (!iso || typeof iso !== "string") return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function isTargetOverdue(iso: string | null, completed: boolean): boolean {
  if (!iso || completed) return false;
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return target < today;
}

type OKRPanelProps = {
  /** ID do usuário da página (rota /user/:userId). Se omitido, usa o usuário logado. */
  viewedUserId?: string;
  /** Nome para texto de “visualização” quando não pode editar */
  viewedUserName?: string;
};

type OkrRow = {
  id: string;
  objective: string | null;
  key_results: unknown;
  created_at: string | null;
  completed: boolean | null;
  target_date: string | null;
};

export function OKRPanel({ viewedUserId, viewedUserName }: OKRPanelProps = {}) {
  const [objective, setObjective] = useState("");
  const [targetDateInput, setTargetDateInput] = useState("");
  const [keyResults, setKeyResults] = useState<string[]>([""]);
  const [okrs, setOkrs] = useState<OKRItem[]>([]);
  /** Dono dos OKRs na UI — sempre o id da tabela `users` (igual à rota /user/:id) */
  const [okrOwnerProfileId, setOkrOwnerProfileId] = useState<string | null>(
    null
  );
  /** Perfil do visitante (users.id), não confundir com auth.uid() se divergirem */
  const [viewerProfileId, setViewerProfileId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toggleBusyId, setToggleBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const canEdit =
    Boolean(viewerProfileId) &&
    Boolean(okrOwnerProfileId) &&
    viewerProfileId === okrOwnerProfileId;

  useEffect(() => {
    loadOKRs();
  }, [viewedUserId]);

  async function loadOKRs() {
    setLoading(true);
    setMessage("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user?.id) {
      setMessage("Não foi possível identificar o usuário logado.");
      setLoading(false);
      return;
    }

    let myProfileId = user.id;
    if (user.email) {
      const { data: myRow } = await supabase
        .from("users")
        .select("id")
        .eq("email", user.email)
        .maybeSingle();
      if (myRow?.id) myProfileId = myRow.id;
    }
    setViewerProfileId(myProfileId);

    const ownerProfileId = viewedUserId?.trim() || myProfileId;
    setOkrOwnerProfileId(ownerProfileId);

    const userIdCandidates = Array.from(
      new Set(
        ownerProfileId === myProfileId
          ? [ownerProfileId, user.id]
          : [ownerProfileId]
      )
    );

    const { data, error } = await supabase
      .from("okrs")
      .select("id, objective, key_results, created_at, completed, target_date")
      .in("user_id", userIdCandidates)
      .order("created_at", { ascending: false });

    if (error) {
      setMessage("Erro ao carregar OKRs. Verifique se a tabela okrs existe no Supabase.");
      setLoading(false);
      return;
    }

    const mapped: OKRItem[] = ((data || []) as OkrRow[]).map((item) => ({
      id: item.id,
      objective: item.objective || "",
      keyResults: Array.isArray(item.key_results) ? item.key_results : [],
      createdAt: item.created_at || "",
      completed: Boolean(item.completed),
      targetDate:
        item.target_date != null && item.target_date !== ""
          ? String(item.target_date).slice(0, 10)
          : null,
    }));

    setOkrs(mapped);
    setLoading(false);
  }

  function updateKeyResult(index: number, value: string) {
    setKeyResults((prev) => prev.map((kr, i) => (i === index ? value : kr)));
  }

  function addKeyResultField() {
    setKeyResults((prev) => [...prev, ""]);
  }

  function removeKeyResultField(index: number) {
    setKeyResults((prev) => prev.filter((_, i) => i !== index));
  }

  async function saveOKR() {
    setMessage("");

    const cleanObjective = objective.trim();
    const cleanKeyResults = keyResults.map((k) => k.trim()).filter(Boolean);

    if (!cleanObjective || cleanKeyResults.length === 0) {
      toast.error("Preencha o objetivo e pelo menos 1 resultado-chave.");
      return;
    }

    if (!okrOwnerProfileId || !canEdit) {
      setMessage("Usuário não identificado para salvar OKR.");
      return;
    }

    setSaving(true);

    const targetDate =
      targetDateInput.trim() !== "" ? targetDateInput.trim() : null;

    const { data, error } = await supabase
      .from("okrs")
      .insert({
        user_id: okrOwnerProfileId,
        objective: cleanObjective,
        key_results: cleanKeyResults,
        completed: false,
        target_date: targetDate,
      })
      .select("id, objective, key_results, created_at, completed, target_date")
      .single();

    if (error || !data) {
      setMessage("Erro ao salvar OKR no Supabase.");
      setSaving(false);
      return;
    }

    const row = data as {
      id: string;
      objective?: string;
      key_results?: string[];
      created_at?: string;
      completed?: boolean;
      target_date?: string | null;
    };

    const item: OKRItem = {
      id: row.id,
      objective: row.objective || "",
      keyResults: Array.isArray(row.key_results) ? row.key_results : [],
      createdAt: row.created_at || "",
      completed: Boolean(row.completed),
      targetDate:
        row.target_date != null && row.target_date !== ""
          ? String(row.target_date).slice(0, 10)
          : null,
    };

    setOkrs((prev) => [item, ...prev]);
    setObjective("");
    setTargetDateInput("");
    setKeyResults([""]);
    setSaving(false);
    toast.success("Objetivo salvo");
  }

  async function removeOKR(id: string, objectiveText?: string) {
    setMessage("");
    const ok = await confirmAction({
      title: "Excluir objetivo?",
      description: objectiveText
        ? `"${objectiveText}" e os resultados-chave dele serão removidos. Não dá para desfazer.`
        : "O objetivo e os resultados-chave serão removidos. Não dá para desfazer.",
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;

    const { error } = await supabase
      .from("okrs")
      .delete()
      .eq("id", id);

    if (error) {
      setMessage("Erro ao excluir OKR.");
      return;
    }

    setOkrs((prev) => prev.filter((okr) => okr.id !== id));
    toast.success("Objetivo excluído");
  }

  async function setOKRCompleted(id: string, completed: boolean) {
    setMessage("");
    setToggleBusyId(id);

    const { error } = await supabase
      .from("okrs")
      .update({ completed })
      .eq("id", id);

    if (error) {
      setMessage(
        "Erro ao atualizar status do OKR. Verifique se a coluna completed existe no Supabase."
      );
      setToggleBusyId(null);
      return;
    }

    setOkrs((prev) =>
      prev.map((o) => (o.id === id ? { ...o, completed } : o))
    );
    setToggleBusyId(null);
    toast.success(completed ? "Objetivo concluído" : "Objetivo reaberto");
  }

  return (
    <div className="space-y-3 md:space-y-4">
      {message ? (
        <div className="rounded border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-800 sm:px-3 sm:py-2 sm:text-sm dark:border-red-700 dark:bg-red-950/40 dark:text-red-300">
          {message}
        </div>
      ) : null}

      {!loading &&
      viewerProfileId &&
      okrOwnerProfileId &&
      viewerProfileId !== okrOwnerProfileId ? (
        <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground sm:text-sm">
          Visualização dos OKRs
          {viewedUserName ? (
            <>
              {" "}
              de <span className="font-medium text-foreground">{viewedUserName}</span>
            </>
          ) : null}
          . Apenas o próprio usuário pode criar ou alterar OKRs aqui.
        </div>
      ) : null}

      {canEdit ? (
        <div className="rounded-lg border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Target className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <h3 className="text-sm font-semibold">Novo objetivo</h3>
            <span className="ml-auto hidden text-xs text-muted-foreground sm:inline">
              Objetivo + resultados-chave mensuráveis
            </span>
          </div>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
              <Field label="Objetivo" htmlFor="okr-objective">
                <input
                  id="okr-objective"
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder="Ex.: aumentar a eficiência operacional"
                  className={inputClass}
                />
              </Field>
              <Field label="Prazo (opcional)" htmlFor="okr-target">
                <input
                  id="okr-target"
                  type="date"
                  value={targetDateInput}
                  onChange={(e) => setTargetDateInput(e.target.value)}
                  className={`${inputClass} [color-scheme:light] dark:[color-scheme:dark]`}
                />
              </Field>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-muted-foreground">Resultados-chave</span>
              {keyResults.map((kr, index) => (
                <div key={index} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{index + 1}.</span>
                  <input
                    value={kr}
                    onChange={(e) => updateKeyResult(index, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && kr.trim()) {
                        e.preventDefault();
                        addKeyResultField();
                      }
                    }}
                    placeholder={index === 0 ? "Ex.: reduzir o retrabalho para menos de 5%" : `Resultado-chave ${index + 1}`}
                    aria-label={`Resultado-chave ${index + 1}`}
                    className={`${inputClass} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={() => removeKeyResultField(index)}
                    disabled={keyResults.length === 1}
                    aria-label={`Remover resultado-chave ${index + 1}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
                  >
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={addKeyResultField}
                className="ml-7 inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium text-primary hover:bg-primary/10"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden />
                Adicionar resultado-chave
              </button>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
            <ActionButton variant="primary" onClick={() => void saveOKR()} disabled={saving}>
              {saving ? "Salvando…" : "Salvar objetivo"}
            </ActionButton>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 pb-2 lg:grid-cols-2 md:pb-0">
        {loading ? (
          <>
            <Skeleton className="h-36" />
            <Skeleton className="hidden h-36 lg:block" />
          </>
        ) : null}

        {!loading && okrs.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border px-4 py-10 text-center lg:col-span-2">
            <Target className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden />
            <p className="mt-2 text-sm font-medium">Nenhum objetivo cadastrado{viewedUserName && !canEdit ? ` para ${viewedUserName}` : ""}</p>
            {canEdit ? (
              <p className="mt-1 text-xs text-muted-foreground">Defina um objetivo e de 2 a 5 resultados-chave para acompanhar.</p>
            ) : null}
          </div>
        ) : null}

        {okrs.map((okr) => {
          const overdue = isTargetOverdue(okr.targetDate, okr.completed);
          return (
            <div
              key={okr.id}
              className={`flex flex-col rounded-lg border bg-card transition-colors ${
                okr.completed ? "border-emerald-500/40" : overdue ? "border-amber-500/40" : "border-border"
              }`}
            >
              <div className="flex items-start gap-3 px-4 pt-4">
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    {okr.completed ? (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" aria-hidden /> Concluído
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        Em andamento
                      </span>
                    )}
                    {okr.targetDate ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          overdue ? "bg-amber-500/10 text-amber-700 dark:text-amber-400" : "text-muted-foreground"
                        }`}
                      >
                        <CalendarDays className="h-3 w-3" aria-hidden />
                        {overdue ? "Venceu em " : "Até "}
                        <span className="tabular-nums">{formatTargetDateBR(okr.targetDate)}</span>
                      </span>
                    ) : null}
                  </div>
                  <h4 className={`text-sm font-semibold leading-snug ${okr.completed ? "text-muted-foreground" : ""}`}>{okr.objective}</h4>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => void removeOKR(okr.id, okr.objective)}
                    aria-label={`Excluir o objetivo "${okr.objective}"`}
                    title="Excluir objetivo"
                    className="-mr-1.5 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                ) : null}
              </div>

              <ul className="flex-1 space-y-1.5 px-4 py-3 text-[13px]">
                {okr.keyResults.map((kr, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <span className="mt-0.5 font-mono text-[11px] text-muted-foreground">{index + 1}.</span>
                    <span className={okr.completed ? "text-muted-foreground" : ""}>{kr}</span>
                  </li>
                ))}
              </ul>

              <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-2.5">
                <span className="text-xs text-muted-foreground">
                  {okr.keyResults.length} resultado{okr.keyResults.length === 1 ? "" : "s"}-chave
                  {okr.createdAt ? ` · criado em ${new Date(okr.createdAt).toLocaleDateString("pt-BR")}` : ""}
                </span>
                {canEdit ? (
                  <ActionButton
                    onClick={() => void setOKRCompleted(okr.id, !okr.completed)}
                    disabled={toggleBusyId === okr.id}
                    icon={okr.completed ? <RotateCcw aria-hidden /> : <CheckCircle2 aria-hidden />}
                  >
                    {toggleBusyId === okr.id ? "Salvando…" : okr.completed ? "Reabrir" : "Concluir"}
                  </ActionButton>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
