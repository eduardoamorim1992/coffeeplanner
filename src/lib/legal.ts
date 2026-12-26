/**
 * Dados dos Termos de uso e da Política de privacidade. Para atualizar os
 * documentos, mude aqui (e a data). Campo vazio não aparece nas páginas.
 */
export type DadosLegais = {
  /** Razão social (ou nome completo) de quem responde pelo Coffe Planner. */
  responsavel: string;
  /** CNPJ ou CPF do responsável. */
  documento: string;
  /** Endereço do responsável (o Decreto 7.962/2013 pede, para venda pela internet). */
  endereco: string;
  /** E-mail para dúvidas e pedidos sobre dados pessoais. Vazio = formulário de contato. */
  email: string;
  /** Data mostrada no topo dos documentos. */
  atualizadoEm: string;
  /** Versão aceita no cadastro (fica guardada na conta de quem se cadastra). */
  versao: string;
};

export const LEGAL: DadosLegais = {
  responsavel: "",
  documento: "",
  endereco: "",
  email: "",
  atualizadoEm: "26 de dezembro de 2026",
  versao: "2026-12-26",
};

/** "Razão Social · CNPJ … · Endereço", ou null enquanto nada foi preenchido. */
export function identificacaoLegal(
  dados: Pick<DadosLegais, "responsavel" | "documento" | "endereco"> = LEGAL
): string | null {
  const partes = [dados.responsavel, dados.documento, dados.endereco].map((p) => p.trim()).filter(Boolean);
  return partes.length ? partes.join(" · ") : null;
}
