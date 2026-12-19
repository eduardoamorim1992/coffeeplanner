/** Regras compartilhadas do formulário de contato comercial (servidor e testes). */

export const TEAM_SIZES = ["1-10", "11-50", "51-200", "201-500", "500+"] as const;
export const PLANS = ["Essencial", "Equipe", "Empresa", "Ainda não sei"] as const;
export const LEAD_STATUSES = ["novo", "em_contato", "convertido", "descartado"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type LeadInput = {
  nome: string;
  empresa: string;
  email: string;
  telefone: string | null;
  cargo: string | null;
  tamanho_equipe: string | null;
  plano: string | null;
  mensagem: string | null;
  origem: string | null;
};

const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

function text(v: unknown, max: number): string {
  // Remove caracteres de controle (mantém quebra de linha e tab).
  return Array.from(String(v ?? ""))
    .filter((ch) => {
      const c = ch.charCodeAt(0);
      return c >= 32 || c === 9 || c === 10 || c === 13;
    })
    .join("")
    .trim()
    .slice(0, max);
}

/** Valida e normaliza o corpo do formulário. Retorna a mensagem de erro ou os dados. */
export function parseLead(
  body: Record<string, unknown> | null | undefined
): { ok: true; lead: LeadInput } | { ok: false; error: string } {
  const b = body ?? {};
  const nome = text(b.nome, 120);
  const empresa = text(b.empresa, 160);
  const email = text(b.email, 200).toLowerCase();
  const telefone = text(b.telefone, 40);
  const cargo = text(b.cargo, 120);
  const tamanho = text(b.tamanho_equipe, 20);
  const plano = text(b.plano, 40);
  const mensagem = text(b.mensagem, 2000);
  const origem = text(b.origem, 200);

  if (nome.length < 2) return { ok: false, error: "Informe seu nome." };
  if (empresa.length < 2) return { ok: false, error: "Informe o nome da empresa." };
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Informe um e-mail válido." };
  if (telefone && telefone.replace(/\D/g, "").length < 10) {
    return { ok: false, error: "Telefone incompleto (inclua o DDD)." };
  }
  if (tamanho && !(TEAM_SIZES as readonly string[]).includes(tamanho)) {
    return { ok: false, error: "Tamanho de equipe inválido." };
  }
  if (plano && !(PLANS as readonly string[]).includes(plano)) {
    return { ok: false, error: "Plano inválido." };
  }
  if (b.consentimento !== true) {
    return { ok: false, error: "É preciso autorizar o contato para enviar." };
  }

  return {
    ok: true,
    lead: {
      nome,
      empresa,
      email,
      telefone: telefone || null,
      cargo: cargo || null,
      tamanho_equipe: tamanho || null,
      plano: plano || null,
      mensagem: mensagem || null,
      origem: origem || null,
    },
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildLeadEmailHtml(lead: LeadInput): string {
  const rows: [string, string | null][] = [
    ["Nome", lead.nome],
    ["Empresa", lead.empresa],
    ["E-mail", lead.email],
    ["Telefone", lead.telefone],
    ["Cargo", lead.cargo],
    ["Tamanho da equipe", lead.tamanho_equipe],
    ["Plano de interesse", lead.plano],
    ["Mensagem", lead.mensagem],
  ];
  const body = rows
    .filter(([, v]) => v)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:#666;vertical-align:top;white-space:nowrap">${k}</td>` +
        `<td style="padding:6px 0;color:#111;white-space:pre-wrap">${escapeHtml(String(v))}</td></tr>`
    )
    .join("");
  return `<div style="font-family:Arial,sans-serif;font-size:14px">
  <h2 style="margin:0 0 12px">Novo contato comercial</h2>
  <table style="border-collapse:collapse">${body}</table>
  <p style="margin-top:16px;color:#666">Veja todos os contatos em Gerenciar Usuários → Contatos comerciais.</p>
</div>`;
}
