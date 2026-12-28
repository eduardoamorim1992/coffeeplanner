import type { ApiRequest } from "./http.js";

/** Cookie que prende o pedido de conexão com o Outlook ao navegador que o fez. */
const NOME = "cp_outlook";
const VALIDADE_S = 600;

function cabecalho(req: ApiRequest, nome: string): string {
  const v = req.headers?.[nome];
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

/**
 * O pedido pode sair de www.site e a volta da Microsoft cair em site (ou o
 * contrário): nesse caso o cookie vale para o domínio todo.
 */
function dominio(req: ApiRequest): string {
  let volta = "";
  try {
    volta = new URL(process.env.MS_REDIRECT_URI || "").hostname;
  } catch {
    return "";
  }
  const aqui = cabecalho(req, "host").split(":")[0].toLowerCase();
  const base = volta.replace(/^www\./, "");
  return base.includes(".") && aqui.replace(/^www\./, "") === base ? `; Domain=${base}` : "";
}

/** Set-Cookie com o código do pedido; null apaga. */
export function connectCookie(nonce: string | null, req: ApiRequest): string {
  const seguro = (process.env.MS_REDIRECT_URI || "").startsWith("http://") ? "" : "; Secure";
  return `${NOME}=${nonce ?? ""}; Path=/api/outlook; Max-Age=${nonce ? VALIDADE_S : 0}; HttpOnly; SameSite=Lax${seguro}${dominio(req)}`;
}

export function readConnectCookie(req: ApiRequest): string {
  for (const parte of cabecalho(req, "cookie").split(";")) {
    const [nome, ...valor] = parte.trim().split("=");
    if (nome === NOME) return valor.join("=");
  }
  return "";
}
