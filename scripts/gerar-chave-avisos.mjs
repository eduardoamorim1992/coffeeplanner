/**
 * Cria a chave dos avisos com o sistema fechado (VAPID) e põe na área de
 * transferência, para colar na Vercel. Ela não aparece na tela nem é gravada.
 *
 *   node scripts/gerar-chave-avisos.mjs
 *
 * Na Vercel: Settings → Environment Variables, nome VAPID_PRIVATE_KEY. Rode uma
 * vez só: com outra chave, cada aparelho precisa abrir o sistema de novo para
 * voltar a receber.
 */
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";

const pair = crypto.createECDH("prime256v1");
pair.generateKeys();
// A chave tem 32 bytes; quando começa com zero, o Node devolve menos.
const key = Buffer.concat([Buffer.alloc(32), pair.getPrivateKey()]).subarray(-32).toString("base64url");

const tools = {
  win32: [["clip"]],
  darwin: [["pbcopy"]],
  linux: [["wl-copy"], ["xclip", "-selection", "clipboard"]],
}[process.platform] ?? [];
const copied = tools.some(([cmd, ...args]) => spawnSync(cmd, args, { input: key }).status === 0);

if (!copied) {
  console.error("Não consegui usar a área de transferência deste computador. Nenhuma chave foi criada.");
  process.exit(1);
}
console.log(`Chave criada e copiada. Ela não aparece aqui de propósito.

Agora, na Vercel, abra o projeto e vá em Settings → Environment Variables:
  1. No nome, escreva VAPID_PRIVATE_KEY
  2. No valor, cole (Ctrl+V)
  3. Clique em Save

Só cole ali e não envie para ninguém: trate como uma senha.`);
