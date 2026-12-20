import { linkColor, linkHost, type SavedLink } from "@/lib/links";

/** Quadradinho com a inicial do site (sem buscar ícones em sites de terceiros). */
export function LinkAvatar({ link, size = "md" }: { link: Pick<SavedLink, "titulo" | "url">; size?: "sm" | "md" }) {
  const letra = (link.titulo || linkHost(link.url)).trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-md font-semibold text-white ${
        size === "sm" ? "h-6 w-6 text-[11px]" : "h-9 w-9 text-sm"
      }`}
      style={{ backgroundColor: linkColor(link.url) }}
    >
      {letra}
    </span>
  );
}
