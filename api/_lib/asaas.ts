/**
 * Cliente mínimo da API do Asaas (https://docs.asaas.com).
 * A chave fica em ASAAS_API_KEY (variável de ambiente da Vercel, nunca no código).
 * Chave de teste ($aact_hmlg_...) usa o sandbox; as demais, produção.
 */

const USER_AGENT = "CoffePlanner/1.0 (coffeplanner.online)";

export class AsaasError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "AsaasError";
    this.status = status;
  }
}

export function asaasConfigurado(): boolean {
  return Boolean(process.env.ASAAS_API_KEY?.trim());
}

export function asaasBaseUrl(chave: string): string {
  const custom = process.env.ASAAS_API_URL?.trim();
  if (custom) return custom.replace(/\/+$/, "");
  return chave.includes("_hmlg_") ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
}

type Metodo = "GET" | "POST" | "PUT" | "DELETE";

export async function asaas<T = Record<string, unknown>>(metodo: Metodo, caminho: string, corpo?: unknown): Promise<T> {
  const chave = process.env.ASAAS_API_KEY?.trim();
  if (!chave) throw new AsaasError("A cobrança ainda não foi configurada.", 503);

  const res = await fetch(`${asaasBaseUrl(chave)}${caminho}`, {
    method: metodo,
    headers: {
      access_token: chave,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(15_000),
  });

  const texto = await res.text();
  let dados: unknown = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {
    dados = null;
  }

  if (!res.ok) {
    const erros = (dados as { errors?: Array<{ description?: string }> } | null)?.errors;
    throw new AsaasError(erros?.[0]?.description || `O Asaas respondeu com erro ${res.status}.`, res.status);
  }
  return dados as T;
}

/** Atualiza um registro. A documentação do Asaas mostra ora PUT, ora POST: tenta os dois. */
export async function asaasAtualizar<T = Record<string, unknown>>(caminho: string, corpo: unknown): Promise<T> {
  try {
    return await asaas<T>("PUT", caminho, corpo);
  } catch (e) {
    if (e instanceof AsaasError && (e.status === 404 || e.status === 405)) {
      return asaas<T>("POST", caminho, corpo);
    }
    throw e;
  }
}

export type AsaasPagamento = {
  id: string;
  status: string;
  dueDate: string;
  value?: number;
  invoiceUrl?: string | null;
  subscription?: string | null;
  customer?: string | null;
  externalReference?: string | null;
  deleted?: boolean;
};

export type AsaasAssinatura = {
  id: string;
  status?: string;
  deleted?: boolean;
  value?: number;
  customer?: string | null;
  externalReference?: string | null;
};

type AsaasLista<T> = { data?: T[]; hasMore?: boolean };

/** Todas as cobranças geradas por uma assinatura. */
export function listarPagamentosDaAssinatura(assinaturaId: string): Promise<AsaasPagamento[]> {
  return listarPagamentos(`subscription=${encodeURIComponent(assinaturaId)}`);
}

/** Mensalidades de todas as assinaturas que o cliente já teve (cobranças avulsas ficam de fora). */
export async function listarMensalidadesDoCliente(clienteId: string): Promise<AsaasPagamento[]> {
  const todas = await listarPagamentos(`customer=${encodeURIComponent(clienteId)}`);
  return todas.filter((p) => p.subscription);
}

/** Até 500 cobranças, mais que suficiente para mensal. */
async function listarPagamentos(filtro: string): Promise<AsaasPagamento[]> {
  const todos: AsaasPagamento[] = [];
  for (let pagina = 0; pagina < 5; pagina++) {
    const lista = await asaas<AsaasLista<AsaasPagamento>>(
      "GET",
      `/payments?${filtro}&limit=100&offset=${pagina * 100}`
    );
    todos.push(...(lista?.data ?? []));
    if (!lista?.hasMore) break;
  }
  return todos.filter((p) => !p.deleted);
}
