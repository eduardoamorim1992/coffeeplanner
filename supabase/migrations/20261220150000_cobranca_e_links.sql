-- Cobrança pelo Asaas e links salvos.
--
-- 1) Assinatura da empresa: colunas preenchidas só pelo servidor (service role).
--    A tabela organizations não tem política de UPDATE para o navegador, então
--    ninguém altera estes campos pela tela.
-- 2) my_context() passa a devolver os dados da assinatura (bloqueio após o teste).
-- 3) Links salvos de cada pessoa (tabela user_links), visíveis só para o dono.
--
-- Pode rodar mais de uma vez.

-- 1) Assinatura ----------------------------------------------------------------

alter table public.organizations
  add column if not exists asaas_customer_id text,
  add column if not exists asaas_subscription_id text,
  add column if not exists assinatura_status text,
  add column if not exists assinatura_valor numeric(10, 2),
  add column if not exists pago_ate timestamptz,
  add column if not exists cobranca_link text,
  add column if not exists cobranca_atualizada_em timestamptz;

do $$
begin
  alter table public.organizations
    add constraint organizations_assinatura_status_chk
    check (assinatura_status is null or assinatura_status in ('pendente', 'ativa', 'atrasada', 'cancelada'));
exception
  when duplicate_object then null;
end $$;

create unique index if not exists organizations_asaas_subscription_uniq
  on public.organizations (asaas_subscription_id)
  where asaas_subscription_id is not null;

create index if not exists organizations_asaas_customer_idx
  on public.organizations (asaas_customer_id)
  where asaas_customer_id is not null;

-- 2) Contexto da pessoa logada, agora com a assinatura -------------------------

create or replace function public.my_context()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'profile_id', u.id,
    'role', u.role,
    'is_platform_admin', exists (select 1 from public.platform_admins p where p.user_id = u.id),
    'organization', case when o.id is null then null else jsonb_build_object(
      'id', o.id,
      'nome', o.nome,
      'status', o.status,
      'plano', o.plano,
      'trial_ends_at', o.trial_ends_at,
      'created_at', o.created_at,
      'pago_ate', o.pago_ate,
      'assinatura_status', o.assinatura_status,
      'tem_assinatura', o.asaas_subscription_id is not null
    ) end
  )
  from public.users u
  left join public.organizations o on o.id = u.organization_id
  where u.id = public.my_profile_id()
$$;

-- 3) Links salvos ----------------------------------------------------------------

create table if not exists public.user_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default public.my_profile_id() references public.users (id) on delete cascade,
  titulo text not null,
  url text not null,
  created_at timestamptz not null default now(),
  constraint user_links_titulo_len check (char_length(btrim(titulo)) between 1 and 120),
  constraint user_links_url_chk check (url ~* '^https?://\S+$' and char_length(url) <= 2000)
);

create index if not exists user_links_user_idx on public.user_links (user_id, created_at desc);

alter table public.user_links enable row level security;

drop policy if exists "links_do_proprio" on public.user_links;
create policy "links_do_proprio" on public.user_links
  for all
  to authenticated
  using (user_id = (select public.my_profile_id()))
  with check (user_id = (select public.my_profile_id()));

drop policy if exists "empresa_isolamento" on public.user_links;
create policy "empresa_isolamento" on public.user_links
  as restrictive
  for all
  using (user_id::text in (select x::text from public.org_user_ids() as x))
  with check (user_id::text in (select x::text from public.org_user_ids() as x));

grant select, insert, update, delete on public.user_links to authenticated;
