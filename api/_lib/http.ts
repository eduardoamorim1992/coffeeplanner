/**
 * Tipos mínimos de request/response das funções serverless da Vercel
 * (compatíveis com @vercel/node, sem precisar instalar o pacote).
 */
export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query: Record<string, string | string[] | undefined>;
  // Corpo JSON já interpretado pela Vercel; validado em cada endpoint.
  body?: Record<string, unknown> | null;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
  send(body: unknown): ApiResponse;
  setHeader(name: string, value: string | number | readonly string[]): ApiResponse;
  end(chunk?: unknown): ApiResponse;
  statusCode: number;
}

/** Primeiro valor de um parâmetro de query (que pode vir repetido). */
export function queryParam(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v) ?? "";
}

export function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}
