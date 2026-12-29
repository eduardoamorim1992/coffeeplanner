/** Formatos das linhas do Supabase usadas no app (colunas efetivamente lidas). */

export type Prioridade = "alta" | "media" | "baixa";

/** public.atividades */
export type AtividadeRow = {
  id: string;
  user_id: string | null;
  data: string; // YYYY-MM-DD
  hora: string | null; // HH:MM
  titulo: string;
  completed: boolean;
  prioridade?: Prioridade | string | null;
  division_id?: string | null;
  created_at?: string | null;
  /** Quem criou (users.id). Vazio nas antigas e nas que vieram do Outlook. */
  criado_por?: string | null;
};

/** De quem é a atividade e quem criou. */
export type TaskOrigin = Partial<Pick<AtividadeRow, "user_id" | "criado_por">>;

/** Atividade com o nome do responsável (usada no dashboard). */
export type AtividadeComNome = AtividadeRow & {
  userName: string;
  /** Alguns componentes leem "priority" (formato do calendário). */
  priority?: string | null;
};

/** Dashboard: divisão → data → atividades. */
export type GlobalCalendarData = Record<string, Record<string, AtividadeComNome[]>>;

/** public.users */
export type UserRow = {
  id: string;
  auth_id?: string | null;
  nome: string;
  email?: string | null;
  role: string;
  aprovado?: boolean | null;
  created_at?: string | null;
  last_seen_at?: string | null;
  ultimo_pagamento?: string | null;
  /** Empresa (multiempresa). */
  organization_id?: string | null;
};

/** public.user_managers */
export type UserManagerRow = {
  user_id: string;
  manager_id: string;
};
