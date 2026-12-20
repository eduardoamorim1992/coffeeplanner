import crypto from "node:crypto";

// Sem caracteres que confundem ao ditar ou copiar à mão (0/O, 1/l/I).
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/**
 * Senha temporária de 14 caracteres em três blocos (ex.: "Kp7m-Qx4R-9wTe"),
 * sempre com maiúscula, minúscula e número. A pessoa troca no primeiro acesso.
 */
export function gerarSenhaTemporaria(): string {
  for (;;) {
    const blocos = [0, 1, 2].map(() =>
      Array.from({ length: 4 }, () => ALFABETO[crypto.randomInt(ALFABETO.length)]).join("")
    );
    const senha = blocos.join("-");
    if (/[A-Z]/.test(senha) && /[a-z]/.test(senha) && /\d/.test(senha)) return senha;
  }
}
