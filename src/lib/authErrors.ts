/**
 * Mensagens em português para os erros do login do Supabase. O Supabase manda
 * o motivo em inglês (e um código): aqui viram textos que a pessoa entende.
 */
type AuthErrorLike = { message?: string | null; code?: string | null } | null | undefined;

function partes(error: AuthErrorLike) {
  return { code: String(error?.code ?? ""), m: String(error?.message ?? "").toLowerCase() };
}

function erroComum(code: string, m: string): string | null {
  if (code.includes("rate_limit") || m.includes("rate limit") || m.includes("too many") || m.includes("security purposes")) {
    return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  }
  if (m.includes("failed to fetch") || m.includes("network")) {
    return "Sem conexão com o servidor. Confira a internet e tente de novo.";
  }
  return null;
}

/** Erro ao entrar com e-mail e senha. */
export function loginErrorMessage(error: AuthErrorLike): string {
  const { code, m } = partes(error);
  if (code === "invalid_credentials" || m.includes("invalid login")) return "E-mail ou senha incorretos.";
  if (code === "email_not_confirmed" || m.includes("not confirmed")) {
    return "Seu e-mail ainda não foi confirmado. Abra o link que enviamos para ele (confira também o spam).";
  }
  if (code === "user_banned" || m.includes("banned")) {
    return "Este acesso está bloqueado. Fale com o administrador da sua empresa.";
  }
  return erroComum(code, m) ?? "Não foi possível entrar. Tente novamente.";
}

/** Erro ao pedir o link de nova senha. */
export function resetErrorMessage(error: AuthErrorLike): string {
  const { code, m } = partes(error);
  return erroComum(code, m) ?? "Não foi possível enviar o link agora. Tente novamente.";
}
