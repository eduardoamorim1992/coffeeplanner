import { describe, expect, it } from "vitest";
import {
  isEmailNotConfirmed,
  loginErrorMessage,
  newPasswordErrorMessage,
  resendErrorMessage,
  resetErrorMessage,
} from "./authErrors";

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

describe("reenviar a confirmação", () => {
  it("só aparece quando falta confirmar o e-mail", () => {
    expect(isEmailNotConfirmed({ code: "email_not_confirmed" })).toBe(true);
    expect(isEmailNotConfirmed({ message: "Email not confirmed" })).toBe(true);
    expect(isEmailNotConfirmed({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(false);
  });

  it("explica o erro em português", () => {
    expect(resendErrorMessage({ code: "over_email_send_rate_limit" })).toMatch(/muitas tentativas/i);
    expect(resendErrorMessage({ message: "Error sending confirmation email" })).toBe(
      "Não foi possível reenviar o e-mail agora. Tente novamente."
    );
  });
});

describe("newPasswordErrorMessage", () => {
  it("senha repetida, fraca ou erro inesperado", () => {
    expect(
      newPasswordErrorMessage({ code: "same_password", message: "New password should be different from the old password." })
    ).toBe("A nova senha precisa ser diferente da atual.");
    expect(newPasswordErrorMessage({ message: "Password should be at least 8 characters" })).toMatch(/mais forte/);
    expect(newPasswordErrorMessage({ message: "Unexpected failure" })).toBe(
      "Não foi possível salvar a senha. Tente novamente."
    );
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
