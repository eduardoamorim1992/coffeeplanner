import { linkColor, linkHost, type SavedLink } from "@/lib/links";
import { linkColorHex, linkIconOption } from "@/lib/linkIcons";

type AvatarLink = Pick<SavedLink, "titulo" | "url"> & Partial<Pick<SavedLink, "icone" | "cor">>;

/**
 * Quadradinho do link: o ícone e a cor escolhidos ou, sem escolha, a inicial
 * na cor do site (sem buscar ícones em sites de terceiros).
 */
export function LinkAvatar({ link, size = "md" }: { link: AvatarLink; size?: "sm" | "md" }) {
  const Icon = linkIconOption(link.icone)?.Icon;
  const letra = (link.titulo || linkHost(link.url)).trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden
      data-icone={Icon ? link.icone ?? undefined : undefined}
      className={`flex shrink-0 items-center justify-center rounded-md font-semibold text-white ${
        size === "sm" ? "h-6 w-6 text-[11px]" : "h-9 w-9 text-sm"
      }`}
      style={{ backgroundColor: linkColorHex(link.cor) ?? linkColor(link.url) }}
    >
      {Icon ? <Icon className={size === "sm" ? "h-3.5 w-3.5" : "h-[18px] w-[18px]"} /> : letra}
    </span>
  );
}
