-- Contatos comerciais enviados pelo formulário público (/contato).
-- Sem políticas de RLS: só o servidor (service role, via /api/leads) lê e grava.
CREATE TABLE IF NOT EXISTS public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  nome text NOT NULL,
  empresa text NOT NULL,
  email text NOT NULL,
  telefone text,
  cargo text,
  tamanho_equipe text,
  plano text,
  mensagem text,
  origem text,
  ip_hash text,
  status text NOT NULL DEFAULT 'novo'
    CHECK (status IN ('novo', 'em_contato', 'convertido', 'descartado'))
);

CREATE INDEX IF NOT EXISTS leads_created_at_idx ON public.leads (created_at DESC);
CREATE INDEX IF NOT EXISTS leads_ip_hash_idx ON public.leads (ip_hash, created_at DESC);

ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
