import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/test/fakeDb";

// Sempre o mesmo banco, mesmo quando o módulo é aberto de novo.
vi.mock("@/lib/supabase", () => ({
  get supabase() {
    return db;
  },
}));

const ana = { id: "ana", nome: "Ana", email: "ana@loja.com" };
const bia = { id: "bia", nome: "Bia", email: "bia@loja.com" };

/** O módulo começa do zero, como numa página recém-aberta. */
async function open() {
  vi.resetModules();
  const store = await import("./store");
  const now = () => {
    const { result, unmount } = renderHook(() => store.useVillage());
    unmount();
    return result.current;
  };
  return { ...store, now };
}
const signIn = (who: typeof ana) => {
  db.session = { access_token: "t", user: { id: who.id, email: who.email } };
};

beforeEach(() => {
  localStorage.clear();
  db.reset();
  db.tables = { users: [ana, bia], vila: [{ user_id: "ana", pontos: 19, dia: "2026-12-31", no_dia: 4, ligada: true }] };
  signIn(ana);
});
afterEach(() => vi.useRealTimers());

describe("vila da pessoa", () => {
  it("quem ainda não concluiu nada tem uma vila no começo", async () => {
    signIn(bia);
    const s = await open();
    expect(s.now()).toBeUndefined();
    await s.loadVillage();
    expect(s.now()).toMatchObject({ userId: "bia", points: 0, on: true });
  });

  it("na próxima visita aparece na hora, antes de o banco responder", async () => {
    await (await open()).loadVillage();
    const s = await open();
    expect(s.now()).toMatchObject({ userId: "ana", points: 19 });
  });

  it("sair da conta apaga o que estava guardado", async () => {
    const s = await open();
    await s.loadVillage();
    s.forgetVillage();
    expect(s.now()).toBeUndefined();
    expect((await open()).now()).toBeUndefined();
  });

  it("a vila guardada de outra pessoa dá lugar à de quem entrou", async () => {
    const first = await open();
    await first.loadVillage();
    first.markSeen(3);
    signIn(bia);
    const s = await open();
    await s.loadVillage();
    expect(s.now()).toMatchObject({ userId: "bia", points: 0 });
    expect(s.seenStage()).toBe(0);
  });

  it("conta as de hoje no horário de Brasília", async () => {
    const s = await open();
    await s.loadVillage();
    const v = s.now();
    expect(s.countedToday(v, new Date("2027-01-01T02:59:00Z"))).toBe(4);
    expect(s.countedToday(v, new Date("2027-01-01T03:00:00Z"))).toBe(0);
  });
});

describe("quando não dá para carregar", () => {
  it("com o banco ainda sem a vila, ela não aparece", async () => {
    db.missing.add("vila");
    const s = await open();
    await s.loadVillage();
    expect(s.now()).toBeNull();
    expect(s.hasVillage(s.now())).toBe(false);
  });

  it("sem conexão, continua a que já estava na tela", async () => {
    const s = await open();
    await s.loadVillage();
    db.offline = true;
    await s.loadVillage();
    expect(s.now()).toMatchObject({ points: 19 });
  });
});

describe("quando algo abre", () => {
  it("o que abre antes de a pessoa olhar a vila ainda vai crescer na frente dela", async () => {
    const s = await open();
    await s.loadVillage();
    expect(s.seenStage()).toBe(3);
    db.tables.vila[0].pontos = 20;
    await s.loadVillage();
    expect(s.seenStage()).toBe(3);
    s.markSeen(4);
    await s.loadVillage();
    expect(s.seenStage()).toBe(4);
  });

  it("avisa só do que abriu com o sistema aberto, uma vez", async () => {
    const s = await open();
    const news = vi.fn();
    s.onVillageGrowth(news);
    await s.loadVillage();
    expect(news).not.toHaveBeenCalled();

    db.tables.vila[0].pontos = 20;
    await s.loadVillage();
    await s.loadVillage();
    expect(news.mock.calls).toEqual([[3, 4]]);
  });

  it("escondida, não avisa", async () => {
    const s = await open();
    const news = vi.fn();
    s.onVillageGrowth(news);
    db.tables.vila[0].ligada = false;
    await s.loadVillage();
    db.tables.vila[0].pontos = 20;
    await s.loadVillage();
    expect(news).not.toHaveBeenCalled();
  });
});

describe("mostrar e esconder", () => {
  it("muda na hora e guarda no banco", async () => {
    const asked = vi.fn();
    db.rpcs.vila_mostrar = asked;
    const s = await open();
    await s.loadVillage();
    const { result } = renderHook(() => s.useVillage());
    let saving: Promise<void>;
    act(() => {
      saving = s.showVillage(false);
    });
    expect(result.current).toMatchObject({ on: false, points: 19 });
    await act(() => saving);
    expect(asked).toHaveBeenCalledWith({ p_ligada: false });
    expect(result.current).toMatchObject({ on: false });
  });

  it("sem conexão, volta ao que era e avisa", async () => {
    const s = await open();
    await s.loadVillage();
    db.offline = true;
    await expect(s.showVillage(false)).rejects.toThrow("Não foi possível mudar a vila. Tente de novo.");
    expect(s.now()).toMatchObject({ on: true });
  });
});
