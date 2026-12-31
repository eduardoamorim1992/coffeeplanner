import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

vi.mock("../../api/_lib/supabaseAdmin", async () => ({ getSupabaseAdmin: () => db }));
vi.mock("../../api/_lib/supabaseAdmin.js", async () => ({ getSupabaseAdmin: () => db }));

import { runTrialEmails, trialEmail, trialStage } from "../../api/_lib/trialEmails";

const NOW = new Date("2026-12-31T12:00:00Z");
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const facts = { nome: "Marina <b>Costa", pessoas: 4, concluidas: 12, diasRestantes: 3 };
const RUN = "11111111-1111-4111-8111-111111111111";
const org = (id: string, end: number, extra = {}) => ({
  id, plano: "teste", status: "ativa", created_at: inDays(end - 14), trial_ends_at: inDays(end), asaas_subscription_id: null, ...extra,
});
const admin = (o: string, extra = {}) => ({
  id: `u-${o}`, auth_id: `a-${o}`, nome: "Marina Costa", email: `${o}@x.test`, role: "admin", aprovado: true, organization_id: o, created_at: inDays(-20), ...extra,
});

let mails: { to: string[]; subject: string }[];
let fail = false;
const run = async () => {
  db.tables.notification_runs = [{ id: RUN, completo: false, pessoas: [], created_at: new Date().toISOString(), started_at: null }];
  return runTrialEmails(RUN, NOW, 0);
};

beforeEach(() => {
  db.reset();
  mails = [];
  fail = false;
  vi.stubEnv("RESEND_API_KEY", "teste");
  vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
    if (!fail) mails.push(JSON.parse(init.body));
    return new Response("{}", { status: fail ? 500 : 200 });
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("qual e-mail sai em cada dia do teste", () => {
  it("começo, meio e fim, com dias de silêncio entre eles", () => {
    const at = (left: number) => trialStage({ created_at: inDays(left - 14), trial_ends_at: inDays(left) }, NOW);
    expect([14, 13, 11, 10, 8, 7, 5, 4, 3, 0, -1].map(at)).toEqual([
      "inicio", "inicio", "inicio", null, null, "meio", "meio", null, "fim", "fim", null,
    ]);
  });
});

describe("o que o e-mail diz", () => {
  it("no fim, o preço certo para a equipe e o caminho para assinar", () => {
    const m = trialEmail("fim", facts);
    expect(m.subject).toBe("Seu teste do Coffe Planner termina em 3 dias");
    expect(m.html).toContain("R$ 50,00 por mês para 4 pessoas");
    expect(m.html).toContain("/configuracoes?aba=plano");
    expect(trialEmail("fim", { ...facts, diasRestantes: 0 }).subject).toContain("termina hoje");
    expect(trialEmail("fim", { ...facts, pessoas: 1 }).html).toContain("R$ 30,00 por mês, com Pix");
  });
  it("no meio, convida quem está sozinho e mostra a equipe a quem já tem", () => {
    expect(trialEmail("meio", { ...facts, pessoas: 1 }).subject).toBe("Falta chamar a sua equipe");
    expect(trialEmail("meio", facts).html).toContain("Vocês já são 4 pessoas. Até agora, 12 atividades foram concluídas.");
  });
  it("o nome não vira código no e-mail", () => {
    expect(trialEmail("inicio", { ...facts, nome: "<img>" }).html).toContain("Olá, &lt;img&gt;!");
  });
});

describe("envio", () => {
  it("um e-mail por etapa, só para quem está em teste sem assinatura e confirmou o e-mail", async () => {
    db.tables.organizations = [
      org("fim", 2), org("meio", 6), org("calma", 9), org("assinou", 2, { asaas_subscription_id: "sub" }),
      org("cliente", 2, { plano: "cliente" }), org("suspensa", 2, { status: "suspensa" }), org("semconf", 2),
    ];
    db.tables.users = ["fim", "meio", "calma", "assinou", "cliente", "suspensa"].map((o) => admin(o));
    db.tables.users.push(admin("semconf", { auth_id: "sem-confirmar" }));
    db.tables.atividades = [];
    expect((await run()).status).toBe(204);
    expect(mails.map((m) => m.to[0]).sort()).toEqual(["fim@x.test", "meio@x.test"]);
    expect(db.tables.trial_emails).toHaveLength(2);
    await run();
    expect(mails).toHaveLength(2);
  });

  it("se o envio falha, tenta de novo na chamada seguinte", async () => {
    db.tables.organizations = [org("fim", 2)];
    db.tables.users = [admin("fim")];
    db.tables.atividades = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
    fail = true;
    await run();
    expect(db.tables.trial_emails).toEqual([]);
    expect(db.tables.notification_runs[0].resultado).toContain("1 falhas");
    fail = false;
    await run();
    expect(mails).toHaveLength(1);
  });

  it("sem a senha de uso único, nada sai", async () => {
    db.tables.organizations = [org("fim", 2)];
    expect((await runTrialEmails("x", NOW, 0)).status).toBe(403);
    await run();
    expect((await runTrialEmails(RUN, NOW, 0)).status).toBe(403);
  });
});
