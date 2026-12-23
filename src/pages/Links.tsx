import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ChevronDown, ExternalLink, Link2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, EmptyState } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ActionButton } from "@/components/ui/ActionButton";
import { Field, Modal, inputClass } from "@/components/ui/Modal";
import { confirmAction } from "@/lib/uiStore";
import { LinkAvatar } from "@/components/LinkAvatar";
import { LinkIconPicker } from "@/components/LinkIconPicker";
import { cleanLinkVisual, type LinkVisual } from "@/lib/linkIcons";
import {
  addLink,
  deleteLink,
  fetchLinks,
  linkHost,
  normalizeUrl,
  onLinksChanged,
  updateLink,
  type SavedLink,
} from "@/lib/links";

export default function Links() {
  const [links, setLinks] = useState<SavedLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [titulo, setTitulo] = useState("");
  const [url, setUrl] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<SavedLink | null>(null);
  const [visual, setVisual] = useState<LinkVisual>({ icone: null, cor: null });
  const [pickerOpen, setPickerOpen] = useState(false);
  const previewUrl = normalizeUrl(url) ?? "";
  const preview = { titulo: titulo.trim() || (previewUrl ? linkHost(previewUrl) : ""), url: previewUrl };

  const load = useCallback(async () => {
    try {
      setLinks(await fetchLinks());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível carregar seus links.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    return onLinksChanged(() => void load());
  }, [load]);

  const visible = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return links;
    return links.filter((l) => l.titulo.toLowerCase().includes(term) || l.url.toLowerCase().includes(term));
  }, [links, q]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const href = normalizeUrl(url);
    if (!href) {
      setFormError("Digite um endereço válido, como empresa.com.br ou https://…");
      return;
    }
    setSaving(true);
    try {
      await addLink(titulo, href, cleanLinkVisual(visual));
      setTitulo("");
      setUrl("");
      setVisual({ icone: null, cor: null });
      setPickerOpen(false);
      toast.success("Link salvo");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Não foi possível salvar o link.");
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(link: SavedLink) {
    const ok = await confirmAction({
      title: "Excluir este link?",
      description: `"${link.titulo}" sai da sua lista. O site em si não é afetado.`,
      confirmLabel: "Excluir",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteLink(link.id);
      toast.success("Link excluído");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível excluir.");
    }
  }

  return (
    <AppShell crumbs={[{ label: "Principal", to: "/inicio" }, "Links"]}>
      <PageHeader
        title="Links"
        description="Atalhos para os sistemas e sites que você usa no dia a dia. Clique para abrir numa aba nova do navegador."
      />

      <Card title="Novo link">
        <form onSubmit={onAdd} className="grid gap-3 md:grid-cols-[1fr_1.4fr_auto] md:items-start" noValidate>
          <Field label="Nome" htmlFor="lk-titulo" hint="Opcional: se ficar vazio, usamos o nome do site.">
            <input
              id="lk-titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={120}
              placeholder="Ex.: Portal de compras"
              className={inputClass}
            />
          </Field>
          <Field label="Endereço" htmlFor="lk-url">
            <input
              id="lk-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              inputMode="url"
              autoComplete="url"
              placeholder="empresa.com.br/sistema"
              className={inputClass}
            />
          </Field>
          <div>
            {/* Mesmo espaço do rótulo dos campos: o botão fica na linha deles. */}
            <span aria-hidden className="mb-1.5 hidden text-[13px] font-medium md:block">
              &nbsp;
            </span>
            <ActionButton type="submit" variant="primary" icon={<Plus aria-hidden />} disabled={saving} className="w-full sm:h-9 md:w-auto">
              {saving ? "Salvando…" : "Salvar link"}
            </ActionButton>
          </div>
          <div className="md:col-span-3">
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              aria-expanded={pickerOpen}
              aria-controls="lk-novo-icone"
              className="inline-flex items-center gap-2 rounded-md border border-border px-2.5 py-1.5 text-sm text-foreground transition-colors hover:bg-muted"
            >
              <LinkAvatar link={{ ...preview, ...visual }} size="sm" />
              {visual.icone || visual.cor ? "Trocar ícone e cor" : "Escolher ícone e cor"}
              <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${pickerOpen ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {pickerOpen ? (
              <div id="lk-novo-icone" className="mt-3 max-w-2xl">
                <LinkIconPicker value={visual} onChange={setVisual} preview={preview} />
              </div>
            ) : null}
          </div>
          {formError ? (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400 md:col-span-3">
              {formError}
            </p>
          ) : null}
        </form>
      </Card>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}{" "}
          <button type="button" onClick={() => void load()} className="font-medium underline underline-offset-2">
            Tentar de novo
          </button>
        </div>
      ) : null}

      <Card
        title={`Meus links${links.length ? ` (${links.length})` : ""}`}
        actions={
          links.length > 6 ? (
            <div className="relative w-44 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filtrar links"
                aria-label="Filtrar links"
                className={`${inputClass} h-8 pl-8 text-[13px]`}
              />
            </div>
          ) : null
        }
      >
        {loading ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[60px]" />
            ))}
          </div>
        ) : links.length === 0 ? (
          <EmptyState
            icon={<Link2 />}
            title="Nenhum link salvo"
            description="Guarde aqui o endereço do ERP, do portal de compras, das planilhas da equipe… e abra tudo com um clique."
          />
        ) : visible.length === 0 ? (
          <EmptyState icon={<Search />} title="Nada encontrado" description="Ajuste o filtro." />
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((link) => (
              <li key={link.id} className="group relative">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={link.url}
                  className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-2.5 pr-20 transition-colors hover:border-primary/40 hover:bg-muted/40"
                >
                  <LinkAvatar link={link} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{link.titulo}</span>
                    <span className="block truncate text-xs text-muted-foreground">{linkHost(link.url)}</span>
                  </span>
                  <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" aria-hidden />
                </a>
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 gap-0.5 opacity-100 transition sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={() => setEditing(link)}
                    className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Editar ${link.titulo}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(link)}
                    className="rounded p-1.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400"
                    aria-label={`Excluir ${link.titulo}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <EditLinkModal link={editing} onClose={() => setEditing(null)} />
    </AppShell>
  );
}

function EditLinkModal({ link, onClose }: { link: SavedLink | null; onClose: () => void }) {
  const [titulo, setTitulo] = useState("");
  const [url, setUrl] = useState("");
  const [visual, setVisual] = useState<LinkVisual>({ icone: null, cor: null });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (link) {
      setTitulo(link.titulo);
      setUrl(link.url);
      setVisual(cleanLinkVisual(link));
      setError("");
    }
  }, [link]);

  async function onSave(e?: FormEvent) {
    e?.preventDefault();
    if (!link) return;
    const href = normalizeUrl(url);
    if (!href) {
      setError("Digite um endereço válido.");
      return;
    }
    setSaving(true);
    try {
      await updateLink(link.id, titulo, href, cleanLinkVisual(visual));
      toast.success("Link atualizado");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={Boolean(link)}
      onClose={onClose}
      title="Editar link"
      footer={
        <>
          <ActionButton onClick={onClose}>Cancelar</ActionButton>
          <ActionButton variant="primary" onClick={() => void onSave()} disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </ActionButton>
        </>
      }
    >
      <form onSubmit={onSave} className="space-y-3" noValidate>
        <Field label="Nome" htmlFor="lk-edit-titulo">
          <input id="lk-edit-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} className={inputClass} />
        </Field>
        <Field label="Endereço" htmlFor="lk-edit-url">
          <input id="lk-edit-url" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" className={inputClass} />
        </Field>
        <LinkIconPicker
          value={visual}
          onChange={setVisual}
          preview={{ titulo: titulo.trim(), url: normalizeUrl(url) ?? link?.url ?? "" }}
        />
        {error ? (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
