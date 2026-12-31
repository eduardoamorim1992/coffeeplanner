import { describe, expect, it } from "vitest";
import { assignableTeam, canDeleteTask, describeAssignees, lockedFrom, teamOf } from "./teamDirectory";

const p = (id: string, pending = false) => ({ id, nome: id, role: "", pending });
const base = { me: p("eu"), people: [p("eu"), p("ana"), p("compartilhou"), p("nova", true)], monitoredIds: ["ana"] };
const manager = { ...base, isAdmin: false, isManager: true };
const admin = { ...base, isAdmin: true, isManager: false };
const person = { ...base, monitoredIds: [], isAdmin: false, isManager: false };

it("equipe do gestor: ele e quem responde a ele, sem quem só compartilhou", () => {
  expect(teamOf(manager).map((x) => x.id)).toEqual(["eu", "ana"]);
});

it("equipe do admin: a empresa toda, menos quem aguarda aprovação", () => {
  expect(teamOf(admin).map((x) => x.id)).toEqual(["eu", "ana", "compartilhou"]);
});

describe("para quem dá para criar", () => {
  it("o gestor, para quem responde a ele", () => {
    expect(assignableTeam({ ...manager, monitoredIds: ["ana", "eu", "nova"] }).map((x) => x.id)).toEqual(["ana"]);
  });

  it("o admin, só para quem ele acompanha; o colaborador, só para si", () => {
    expect(assignableTeam(admin).map((x) => x.id)).toEqual(["ana"]);
    expect(assignableTeam({ ...admin, monitoredIds: [] })).toEqual([]);
    expect(assignableTeam(person)).toEqual([]);
  });

  it("com o banco ainda sem a atualização, ninguém: a função nem aparece", () => {
    expect(assignableTeam({ ...manager, lockedIds: lockedFrom({ data: null, error: { code: "PGRST202" } }) })).toEqual([]);
    expect(assignableTeam({ ...manager, lockedIds: lockedFrom({ data: [], error: null }) })).toHaveLength(1);
    // Sem internet não é falta de atualização.
    expect(lockedFrom({ data: null, error: { code: "" } })).toEqual([]);
    expect(lockedFrom({ data: ["ana"], error: null })).toEqual(["ana"]);
  });

  it("diz para onde a atividade vai", () => {
    const [ana, bia, caio] = ["Ana", "Bia", "Caio"].map((nome) => p(nome));
    expect(describeAssignees(true, [])).toBe("na sua agenda");
    expect(describeAssignees(false, [ana])).toBe("na agenda de Ana");
    expect(describeAssignees(true, [ana, bia])).toBe("na sua agenda e na de Ana e Bia");
    expect(describeAssignees(false, [ana, bia, caio])).toBe("na agenda de 3 pessoas");
  });
});

describe("quem exclui o que o gestor criou", () => {
  const given = { user_id: "ana", criado_por: "gestor" };

  it("quem criou exclui; quem recebeu e o admin que não acompanha a pessoa, não", () => {
    expect(canDeleteTask(given, { ...manager, me: p("gestor"), lockedIds: [] })).toBe(true);
    expect(canDeleteTask(given, { ...person, me: p("ana"), lockedIds: ["ana"] })).toBe(false);
    expect(canDeleteTask(given, { ...admin, lockedIds: ["ana"] })).toBe(false);
  });

  it("a pessoa ficou sem gestor: volta a excluir", () => {
    expect(canDeleteTask(given, { ...person, me: p("ana"), lockedIds: [] })).toBe(true);
  });

  it("o que a própria pessoa criou, e o que não tem autor, continua como sempre", () => {
    const dir = { ...person, me: p("ana"), lockedIds: ["ana"] };
    expect(canDeleteTask({ user_id: "ana", criado_por: "ana" }, dir)).toBe(true);
    expect(canDeleteTask({ user_id: "ana", criado_por: null }, dir)).toBe(true);
    expect(canDeleteTask({}, dir)).toBe(true);
  });
});
