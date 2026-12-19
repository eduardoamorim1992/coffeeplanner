-- Último uso do sistema (atualizado pelo app, no máximo a cada 15 min por
-- usuário, via /api/touch). Diferente de auth.users.last_sign_in_at, que só
-- muda quando a pessoa digita e-mail e senha.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

COMMENT ON COLUMN public.users.last_seen_at IS
  'Último uso do app (atualizado por /api/touch, com intervalo mínimo de 15 min).';
