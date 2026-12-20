import { describe, expect, it } from "vitest";
import { papeisQuePodeCriar, podeCadastrar, podeCriarPapel } from "../../api/_lib/roles";

describe("quem pode cadastrar quem", () => {
  it("administrador cadastra qualquer cargo", () => {
    expect(papeisQuePodeCriar("admin")).toEqual([
      "admin",
      "diretor",
      "gerente",
      "supervisor",
      "coordenador",
      "analista",
      "assistente",
    ]);
  });

  it("gestor cadastra só cargos abaixo do dele", () => {
    expect(papeisQuePodeCriar("gerente")).toEqual(["supervisor", "coordenador", "analista", "assistente"]);
    expect(papeisQuePodeCriar("Coordenador ")).toEqual(["analista", "assistente"]);
    expect(podeCriarPapel("coordenador", "gerente")).toBe(false);
    expect(podeCriarPapel("coordenador", "Assistente")).toBe(true);
  });

  it("analista e assistente não cadastram", () => {
    expect(papeisQuePodeCriar("analista")).toEqual([]);
    expect(podeCadastrar("assistente")).toBe(false);
    expect(podeCadastrar(null)).toBe(false);
    expect(podeCadastrar("diretor")).toBe(true);
  });
});
