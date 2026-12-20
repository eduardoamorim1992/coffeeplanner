/** Pessoa de uma empresa, como vem de public.users. */
export type OrgMember = { id: string; auth_id?: string | null; email?: string | null };

/**
 * Mantém só os logins (Auth) que pertencem às pessoas da empresa.
 * Casa por id do Auth (users.id ou users.auth_id) e, para linhas antigas,
 * pelo e-mail.
 */
export function filterLoginsToMembers<T extends { authId: string; email: string | null }>(
  logins: T[],
  members: OrgMember[]
): T[] {
  const ids = new Set<string>();
  const emails = new Set<string>();
  for (const m of members) {
    if (m.id) ids.add(m.id);
    if (m.auth_id) ids.add(m.auth_id);
    if (m.email) emails.add(m.email.trim().toLowerCase());
  }
  return logins.filter(
    (l) => ids.has(l.authId) || (l.email ? emails.has(l.email.trim().toLowerCase()) : false)
  );
}
