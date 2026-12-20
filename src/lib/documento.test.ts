import { describe, expect, it } from "vitest";
import { cnpjValido, cpfValido, documentoValido, formatarDocumento, limparDocumento } from "../../api/_lib/documento";

describe("CPF", () => {
  it("aceita CPF válido com ou sem máscara", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
  });

  it("recusa dígito errado, sequência repetida e tamanho errado", () => {
    expect(cpfValido("529.982.247-26")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("5299822472")).toBe(false);
  });
});

describe("CNPJ", () => {
  it("aceita CNPJ numérico", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
  });

  it("aceita o CNPJ com letras (exemplo da Receita)", () => {
    expect(cnpjValido("12.ABC.345/01DE-35")).toBe(true);
    expect(cnpjValido("12abc34501de35")).toBe(true);
  });

  it("recusa dígito errado e sequência repetida", () => {
    expect(cnpjValido("11.222.333/0001-82")).toBe(false);
    expect(cnpjValido("00.000.000/0000-00")).toBe(false);
  });
});

describe("documento", () => {
  it("escolhe CPF ou CNPJ pelo tamanho", () => {
    expect(documentoValido("529.982.247-25")).toBe(true);
    expect(documentoValido("11.222.333/0001-81")).toBe(true);
    expect(documentoValido("123")).toBe(false);
  });

  it("limpa a máscara", () => {
    expect(limparDocumento("12.abc.345/01de-35")).toBe("12ABC34501DE35");
  });

  it("aplica a máscara enquanto digita", () => {
    expect(formatarDocumento("52998224725")).toBe("529.982.247-25");
    expect(formatarDocumento("5299")).toBe("529.9");
    expect(formatarDocumento("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatarDocumento("12ABC34501DE35")).toBe("12.ABC.345/01DE-35");
  });
});
