import { expect, it } from "vitest";
import { teamOf } from "./teamDirectory";

const p = (id: string, pending = false) => ({ id, nome: id, role: "", pending });
const base = { me: p("eu"), people: [p("eu"), p("ana"), p("compartilhou"), p("nova", true)], monitoredIds: ["ana"] };

it("equipe do gestor: ele e quem responde a ele, sem quem só compartilhou", () => {
  expect(teamOf({ ...base, isAdmin: false, isManager: true }).map((x) => x.id)).toEqual(["eu", "ana"]);
});

it("equipe do admin: a empresa toda, menos quem aguarda aprovação", () => {
  expect(teamOf({ ...base, isAdmin: true, isManager: false }).map((x) => x.id)).toEqual(["eu", "ana", "compartilhou"]);
});
