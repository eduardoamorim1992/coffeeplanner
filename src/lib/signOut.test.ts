import { beforeEach, describe, expect, it, vi } from "vitest";

const signOut = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut } } }));
const toast = vi.hoisted(() => ({ error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

import { signOutHere } from "./signOut";

beforeEach(() => {
  signOut.mockReset();
  toast.error.mockReset();
});

describe("sair da conta", () => {
  it("vale só para o aparelho em uso", async () => {
    signOut.mockResolvedValue({ error: null });
    expect(await signOutHere()).toBe(true);
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("sem internet, avisa que a pessoa não saiu", async () => {
    signOut.mockResolvedValue({ error: new Error("Failed to fetch") });
    expect(await signOutHere()).toBe(false);
    expect(toast.error).toHaveBeenCalledWith("Não foi possível sair", { description: "Confira a internet e tente de novo." });
  });
});
