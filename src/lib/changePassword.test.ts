import { beforeEach, describe, expect, it, vi } from "vitest";

const updateUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { updateUser } } }));
const forgetOtherDevices = vi.hoisted(() => vi.fn());
vi.mock("@/lib/notificationPush", () => ({ forgetOtherDevices }));

import { changePassword } from "./changePassword";

beforeEach(() => {
  updateUser.mockReset().mockResolvedValue({ error: null });
  forgetOtherDevices.mockReset().mockResolvedValue(2);
});

describe("trocar a senha", () => {
  it("grava a senha, deixa de ser temporária e tira os outros aparelhos dos avisos", async () => {
    expect(await changePassword("NovaSenha1")).toEqual({ error: null, others: 2 });
    expect(updateUser).toHaveBeenCalledWith({ password: "NovaSenha1", data: { senha_temporaria: false } });
  });

  it("senha recusada: nenhum aparelho sai", async () => {
    const error = { code: "same_password" };
    updateUser.mockResolvedValue({ error });
    expect(await changePassword("NovaSenha1")).toEqual({ error, others: null });
    expect(forgetOtherDevices).not.toHaveBeenCalled();
  });

  it("não deu para tirar os aparelhos: a senha mudou, e quem chamou fica sabendo", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    forgetOtherDevices.mockRejectedValue(new Error("Failed to fetch"));
    expect(await changePassword("NovaSenha1")).toEqual({ error: null, others: null });
  });
});
