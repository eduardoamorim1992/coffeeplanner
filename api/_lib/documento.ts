/**
 * CPF e CNPJ (inclusive o CNPJ com letras, em uso desde julho de 2026).
 * Arquivo sem dependências: usado pelo servidor e pelas telas.
 */

/** Só dígitos e letras maiúsculas (tira pontos, barras, traços e espaços). */
export function limparDocumento(valor: string): string {
  return String(valor || "")
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "");
}

export function cpfValido(valor: string): boolean {
  const d = limparDocumento(valor);
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const digito = (tamanho: number) => {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += Number(d[i]) * (tamanho + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

/** Valor de cada caractere no cálculo do CNPJ: código ASCII menos 48 (0–9 e A=17…). */
function valorCnpj(c: string): number {
  return c.charCodeAt(0) - 48;
}

export function cnpjValido(valor: string): boolean {
  const d = limparDocumento(valor);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const digito = (tamanho: 12 | 13) => {
    const pesos = tamanho === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((acc, peso, i) => acc + valorCnpj(d[i]) * peso, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(12) === Number(d[12]) && digito(13) === Number(d[13]);
}

export function documentoValido(valor: string): boolean {
  const d = limparDocumento(valor);
  if (d.length === 11) return cpfValido(d);
  if (d.length === 14) return cnpjValido(d);
  return false;
}

/** Máscara enquanto a pessoa digita: 000.000.000-00 ou 00.000.000/0000-00. */
export function formatarDocumento(valor: string): string {
  const d = limparDocumento(valor).slice(0, 14);
  if (d.length <= 11 && /^\d*$/.test(d)) {
    return d
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  }
  return d
    .replace(/^(\w{2})(\w)/, "$1.$2")
    .replace(/^(\w{2})\.(\w{3})(\w)/, "$1.$2.$3")
    .replace(/^(\w{2})\.(\w{3})\.(\w{3})(\w)/, "$1.$2.$3/$4")
    .replace(/\/(\w{4})(\d{1,2})$/, "/$1-$2");
}
