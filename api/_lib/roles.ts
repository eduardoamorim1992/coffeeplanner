/**
 * Cargos e quem pode cadastrar quem. Arquivo sem dependências: usado pelo
 * servidor (api/create-user) e pelas telas.
 */

/** Do maior para o menor nível. */
export const ROLE_ORDER = [
  "admin",
  "diretor",
  "gerente",
  "supervisor",
  "coordenador",
  "analista",
  "assistente",
] as const;

export const GESTOR_ROLES = ["diretor", "gerente", "supervisor", "coordenador"] as const;

function normalizar(role: string | null | undefined): string {
  return String(role || "").toLowerCase().trim();
}

/**
 * Cargos que uma pessoa pode dar a quem ela cadastra:
 * - administrador: qualquer cargo;
 * - gestor: só cargos abaixo do dele;
 * - demais: nenhum.
 */
export function papeisQuePodeCriar(roleDeQuemCadastra: string | null | undefined): string[] {
  const r = normalizar(roleDeQuemCadastra);
  if (r === "admin") return [...ROLE_ORDER];
  if (!(GESTOR_ROLES as readonly string[]).includes(r)) return [];
  const idx = (ROLE_ORDER as readonly string[]).indexOf(r);
  return ROLE_ORDER.slice(idx + 1) as unknown as string[];
}

export function podeCriarPapel(roleDeQuemCadastra: string | null | undefined, novoRole: string): boolean {
  return papeisQuePodeCriar(roleDeQuemCadastra).includes(normalizar(novoRole));
}

/** Administrador ou gestor: pode cadastrar colaboradores. */
export function podeCadastrar(role: string | null | undefined): boolean {
  return papeisQuePodeCriar(role).length > 0;
}
