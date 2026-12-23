import { supabase } from "@/lib/supabase";

/** Link salvo pela pessoa (tabela user_links, visível só para ela). */
export type SavedLink = {
  id: string;
  titulo: string;
  url: string;
  created_at: string;
  /** Chave do ícone escolhido (lib/linkIcons). Vazio: inicial do site. */
  icone?: string | null;
  /** Chave da cor escolhida. Vazio: cor automática pelo site. */
  cor?: string | null;
};

/** Ícone e cor para gravar (chaves já conferidas em lib/linkIcons). */
export type LinkVisualInput = { icone: string | null; cor: string | null };

/**
 * Aceita "empresa.com.br/sistema" ou o endereço completo e devolve a URL
 * normalizada (sempre http ou https). null se não for um endereço válido.
 */
export function normalizeUrl(input: string): string | null {
  const raw = String(input || "").trim();
  if (!raw || /\s/.test(raw)) return null;
  // "empresa.com.br:8080/x" não tem esquema; "javascript:…" tem (e é recusado abaixo).
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) || /^(javascript|data|vbscript|mailto|file|about|blob):/i.test(raw);
  const withScheme = hasScheme ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const host = url.hostname;
  if (!host || (!host.includes(".") && host !== "localhost")) return null;
  if (url.href.length > 2000) return null;
  return url.href;
}

/** Nome curto do site: "drive.google.com" → "drive.google.com", sem o "www.". */
export function linkHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

/** Título informado ou, se vazio, o nome do site. */
export function linkTitle(titulo: string, url: string): string {
  const t = titulo.trim().slice(0, 120);
  return t || linkHost(url).slice(0, 120);
}

type DbError = { code?: string; message?: string } | null;

function linksError(error: DbError): Error {
  const semColunaDeIcone =
    error?.code === "42703" ||
    error?.code === "PGRST204" ||
    /column .* does not exist|could not find the '.*' column/i.test(error?.message || "");
  if (semColunaDeIcone) {
    return new Error("A escolha de ícone ainda está sendo ativada. Salve sem ícone ou tente mais tarde.");
  }
  const missing =
    error?.code === "42P01" ||
    error?.code === "PGRST205" ||
    /relation .* does not exist|could not find the table/i.test(error?.message || "");
  return new Error(
    missing
      ? "Os links ainda estão sendo ativados no sistema. Tente de novo mais tarde."
      : "Não foi possível acessar seus links. Tente de novo."
  );
}

// "*": traz ícone e cor quando o banco já tem essas colunas, sem quebrar antes disso.
export async function fetchLinks(): Promise<SavedLink[]> {
  const { data, error } = await supabase
    .from("user_links")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw linksError(error);
  return (data as SavedLink[] | null) ?? [];
}

export async function addLink(titulo: string, url: string, visual?: LinkVisualInput): Promise<SavedLink> {
  const row: Record<string, string> = { titulo: linkTitle(titulo, url), url };
  // Ícone e cor só vão quando escolhidos.
  if (visual?.icone) row.icone = visual.icone;
  if (visual?.cor) row.cor = visual.cor;
  const { data, error } = await supabase.from("user_links").insert(row).select("*").single();
  if (error || !data) throw linksError(error);
  notifyLinksChanged();
  return data as SavedLink;
}

export async function updateLink(id: string, titulo: string, url: string, visual?: LinkVisualInput): Promise<void> {
  const changes: Record<string, string | null> = { titulo: linkTitle(titulo, url), url };
  if (visual) {
    changes.icone = visual.icone;
    changes.cor = visual.cor;
  }
  const { error } = await supabase.from("user_links").update(changes).eq("id", id);
  if (error) throw linksError(error);
  notifyLinksChanged();
}

export async function deleteLink(id: string): Promise<void> {
  const { error } = await supabase.from("user_links").delete().eq("id", id);
  if (error) throw linksError(error);
  notifyLinksChanged();
}

/* Avisa outras partes da tela (ex.: cartão no Início) que a lista mudou. */
const EVENT = "coffe:links-changed";

export function notifyLinksChanged(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function onLinksChanged(cb: () => void): () => void {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/** Cor estável por site, para o quadradinho com a inicial. */
export function linkColor(url: string): string {
  const host = linkHost(url);
  let h = 0;
  for (let i = 0; i < host.length; i++) h = (h * 31 + host.charCodeAt(i)) >>> 0;
  return `hsl(${h % 360} 55% 45%)`;
}
