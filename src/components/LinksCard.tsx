import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { LinkAvatar } from "@/components/LinkAvatar";
import { fetchLinks, linkHost, onLinksChanged, type SavedLink } from "@/lib/links";

const MAX = 6;

/** Cartão "Links" do Início: os atalhos mais recentes, abrindo numa aba nova. */
export function LinksCard() {
  const [links, setLinks] = useState<SavedLink[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetchLinks()
        .then((l) => {
          if (!alive) return;
          setLinks(l);
          setUnavailable(false);
        })
        .catch(() => {
          if (alive) setUnavailable(true);
        });
    void load();
    const off = onLinksChanged(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, []);

  // Banco ainda sem a tabela de links: o cartão simplesmente não aparece.
  if (unavailable) return null;

  return (
    <Card
      title="Links"
      bodyClassName="p-2"
      actions={
        <Link to="/links" className="text-xs font-medium text-primary hover:underline">
          {links && links.length > 0 ? "Gerenciar" : "Adicionar"}
        </Link>
      }
    >
      {links === null ? (
        <SkeletonRows rows={3} className="p-2" />
      ) : links.length === 0 ? (
        <Link
          to="/links"
          className="flex items-center gap-2 rounded-md px-2 py-2.5 text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground"
        >
          <Plus className="h-4 w-4" aria-hidden />
          Salve os sistemas e sites que você abre todo dia.
        </Link>
      ) : (
        <ul>
          {links.slice(0, MAX).map((l) => (
            <li key={l.id}>
              <a
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                title={l.url}
                className="group flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted/50"
              >
                <LinkAvatar link={l} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{l.titulo}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{linkHost(l.url)}</span>
                </span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" aria-hidden />
              </a>
            </li>
          ))}
          {links.length > MAX ? (
            <li>
              <Link to="/links" className="block px-2 py-1.5 text-xs text-muted-foreground hover:text-foreground">
                Ver todos os {links.length} links
              </Link>
            </li>
          ) : null}
        </ul>
      )}
    </Card>
  );
}
