import { describe, expect, it } from "vitest";
import { filterLoginsToMembers } from "../../api/_lib/orgScope";

const logins = [
  { authId: "a1", email: "ana@empresa.com", lastSignInAt: "2026-12-01" },
  { authId: "b2", email: "bruno@outra.com", lastSignInAt: "2026-12-02" },
  { authId: "c3", email: "Carla@Empresa.com", lastSignInAt: null },
  { authId: "d4", email: null, lastSignInAt: null },
];

describe("filterLoginsToMembers", () => {
  it("mantém só os logins das pessoas da empresa", () => {
    const out = filterLoginsToMembers(logins, [{ id: "a1", auth_id: null, email: "ana@empresa.com" }]);
    expect(out.map((l) => l.authId)).toEqual(["a1"]);
  });

  it("casa por auth_id quando o id da linha é outro", () => {
    const out = filterLoginsToMembers(logins, [{ id: "linha-antiga", auth_id: "b2", email: null }]);
    expect(out.map((l) => l.authId)).toEqual(["b2"]);
  });

  it("casa pelo e-mail sem diferenciar maiúsculas (linhas antigas)", () => {
    const out = filterLoginsToMembers(logins, [{ id: "x", auth_id: null, email: " carla@empresa.com " }]);
    expect(out.map((l) => l.authId)).toEqual(["c3"]);
  });

  it("empresa sem pessoas não vê ninguém", () => {
    expect(filterLoginsToMembers(logins, [])).toEqual([]);
  });

  it("login sem e-mail só entra pelo id", () => {
    expect(filterLoginsToMembers(logins, [{ id: "d4" }]).map((l) => l.authId)).toEqual(["d4"]);
    expect(filterLoginsToMembers(logins, [{ id: "zz", email: "" }])).toEqual([]);
  });
});
