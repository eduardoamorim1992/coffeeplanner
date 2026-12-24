import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ resend: vi.fn() }));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { resend: h.resend } } }));

import { ResendConfirmation } from "./ResendConfirmation";

beforeEach(() => {
  vi.useFakeTimers();
  h.resend.mockReset().mockResolvedValue({ error: null });
});
afterEach(() => {
  vi.useRealTimers();
});

const tick = async (seconds: number) => {
  for (let i = 0; i < seconds; i++) await act(async () => void vi.advanceTimersByTime(1000));
};

describe("reenviar o e-mail de confirmação", () => {
  it("logo depois do cadastro, espera um minuto antes de liberar", async () => {
    render(<ResendConfirmation email="pessoa@exemplo.com" justSent />);
    expect(screen.getByRole("button")).toBeDisabled();
    expect(screen.getByRole("button")).toHaveTextContent("Reenviar e-mail em 60 s");
    await tick(60);
    expect(screen.getByRole("button", { name: "Reenviar e-mail de confirmação" })).toBeEnabled();
  });

  it("manda o link que abre o sistema e volta a esperar", async () => {
    render(<ResendConfirmation email="pessoa@exemplo.com" />);
    await act(async () => void fireEvent.click(screen.getByRole("button")));
    expect(h.resend).toHaveBeenCalledWith({
      type: "signup",
      email: "pessoa@exemplo.com",
      options: { emailRedirectTo: `${window.location.origin}/app` },
    });
    expect(screen.getByRole("status")).toHaveTextContent("E-mail enviado de novo");
    expect(screen.getByRole("button")).toBeDisabled();
  });

  it("se o servidor recusa, explica e deixa tentar de novo", async () => {
    h.resend.mockResolvedValue({ error: { code: "over_email_send_rate_limit", message: "email rate limit exceeded" } });
    render(<ResendConfirmation email="pessoa@exemplo.com" />);
    await act(async () => void fireEvent.click(screen.getByRole("button")));
    expect(screen.getByRole("alert")).toHaveTextContent(/muitas tentativas/i);
    expect(screen.getByRole("button")).toBeEnabled();
  });
});
