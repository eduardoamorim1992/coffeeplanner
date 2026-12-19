import { describe, expect, it } from "vitest";
import { buildLeadEmailHtml, parseLead } from "../../api/_lib/leads";

const valid = {
  nome: "  Ana Souza ",
  empresa: "Acme Ltda",
  email: " ANA@ACME.COM.BR ",
  telefone: "(11) 98765-4321",
  tamanho_equipe: "11-50",
  plano: "Equipe",
  mensagem: "Queremos organizar a rotina do time comercial.",
  consentimento: true,
};

describe("parseLead", () => {
  it("normaliza um envio válido", () => {
    const r = parseLead(valid);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.lead.nome).toBe("Ana Souza");
      expect(r.lead.email).toBe("ana@acme.com.br");
      expect(r.lead.cargo).toBeNull();
    }
  });

  it("exige consentimento", () => {
    expect(parseLead({ ...valid, consentimento: false })).toEqual({
      ok: false,
      error: "É preciso autorizar o contato para enviar.",
    });
  });

  it.each([
    [{ nome: "A" }, "Informe seu nome."],
    [{ empresa: "" }, "Informe o nome da empresa."],
    [{ email: "ana@" }, "Informe um e-mail válido."],
    [{ telefone: "1234" }, "Telefone incompleto (inclua o DDD)."],
    [{ plano: "Platinum" }, "Plano inválido."],
    [{ tamanho_equipe: "999" }, "Tamanho de equipe inválido."],
  ])("rejeita %o", (patch, error) => {
    expect(parseLead({ ...valid, ...patch })).toEqual({ ok: false, error });
  });

  it("limita o tamanho da mensagem", () => {
    const r = parseLead({ ...valid, mensagem: "x".repeat(5000) });
    expect(r.ok && r.lead.mensagem?.length).toBe(2000);
  });
});

describe("buildLeadEmailHtml", () => {
  it("escapa HTML enviado pelo visitante", () => {
    const r = parseLead({ ...valid, empresa: '<script>alert("x")</script>' });
    if (!r.ok) throw new Error("deveria ser válido");
    const html = buildLeadEmailHtml(r.lead);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
