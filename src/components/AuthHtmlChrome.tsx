import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { useLook } from "@/hooks/useLook";
import { useTheme } from "@/hooks/useTheme";

/** Mesma base do tema escuro — evita flash branco no html/body nas rotas públicas de auth */
const AUTH_HTML_BG = "hsl(220, 20%, 7%)";
/** A mesma do index.html. */
const BRAND_BAR = "#b91c1c";

function isAuthPublicPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname === "/contato" ||
    pathname === "/login" ||
    pathname === "/cadastro" ||
    pathname === "/cadastro/obrigado" ||
    pathname === "/aguardando-aprovacao" ||
    pathname === "/definir-senha" ||
    pathname === "/termos" ||
    pathname === "/privacidade"
  );
}

/**
 * Ajusta fundo e color-scheme do <html> nas telas de login/cadastro/recuperação
 * para combinar com o fundo escuro fixo (SPA + tema claro no resto do app).
 */
export function AuthHtmlChrome() {
  const { pathname } = useLocation();
  const { look } = useLook();
  const { theme } = useTheme();
  const isPublic = isAuthPublicPath(pathname);

  useLayoutEffect(() => {
    const el = document.documentElement;
    const body = document.body;
    if (isPublic) {
      el.style.backgroundColor = AUTH_HTML_BG;
      el.style.colorScheme = "dark";
      body.style.backgroundColor = AUTH_HTML_BG;
      body.style.colorScheme = "dark";
    } else {
      el.style.backgroundColor = "";
      el.style.colorScheme = "";
      body.style.backgroundColor = "";
      body.style.colorScheme = "";
    }
  }, [isPublic]);

  // Barra do navegador no celular: cor da marca nas telas de entrada e no Clássico; a do fundo nos outros temas.
  useLayoutEffect(() => {
    const background = getComputedStyle(document.documentElement).getPropertyValue("--background");
    const bar = isPublic || look === "classic" ? BRAND_BAR : `hsl(${background})`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bar);
  }, [isPublic, look, theme]);

  return null;
}
