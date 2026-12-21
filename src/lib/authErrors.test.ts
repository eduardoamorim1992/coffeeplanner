import { describe, expect, it } from "vitest";
import { loginErrorMessage, resetErrorMessage } from "./authErrors";

describe("loginErrorMessage", () => {
  it("senha ou e-mail errados", () => {
    expect(loginErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(
      "E-mail ou senha incorretos."
    );
    expect(loginErrorMessage({ message: "Invalid login credentials" })).toBe("E-mail ou senha incorretos.");
  });

  it("e-mail ainda não confirmado", () => {
    expect(loginErrorMessage({ code: "email_not_confirmed", message: "Email not confirmed" })).toMatch(
      /ainda não foi confirmado/
    );
  });

  it("muitas tentativas e falta de conexão", () => {
    expect(loginErrorMessage({ code: "over_request_rate_limit", message: "Request rate limit reached" })).toMatch(
      /muitas tentativas/i
    );
    expect(loginErrorMessage({ message: "Failed to fetch" })).toMatch(/sem conexão/i);
  });

  it("nunca mostra o texto em inglês", () => {
    expect(loginErrorMessage({ message: "Something unexpected happened" })).toBe(
      "Não foi possível entrar. Tente novamente."
    );
    expect(loginErrorMessage(null)).toBe("Não foi possível entrar. Tente novamente.");
  });
});

describe("resetErrorMessage", () => {
  it("espera entre um pedido e outro", () => {
    expect(
      resetErrorMessage({ message: "For security purposes, you can only request this after 42 seconds." })
    ).toMatch(/muitas tentativas/i);
    expect(resetErrorMessage({ message: "Error sending recovery email" })).toBe(
      "Não foi possível enviar o link agora. Tente novamente."
    );
  });
});
