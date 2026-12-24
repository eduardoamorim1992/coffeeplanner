/** Mensagem pronta para mandar ao colaborador. */
export function mensagemDeAcesso(c: { nome: string; email: string; senha: string }, origin: string): string {
  const primeiro = c.nome.trim().split(/\s+/)[0] || "";
  return (
    `Oi${primeiro ? `, ${primeiro}` : ""}! Criei seu acesso ao Coffe Planner.\n` +
    `Entre em ${origin.replace(/\/+$/, "")}/login\n` +
    `E-mail: ${c.email}\n` +
    `Senha temporária: ${c.senha}\n` +
    `No primeiro acesso você cria a sua senha. Ao entrar, monte sua rotina da semana.`
  );
}
