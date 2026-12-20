-- =====================================================================
-- Multiempresa: cada empresa cliente tem os seus próprios usuários e dados.
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run.
-- Rode ANTES de publicar a versão do app que usa empresas.
--
-- Seguro para quem já usa. Na primeira execução:
--   • todos os usuários atuais entram numa empresa só, "Minha empresa"
--     (renomeie em Configurações → Empresa);
--   • quem hoje tem papel "admin" vira dono da plataforma (vê todas as
--     empresas e os contatos comerciais).
-- Nada muda para quem já usa: as regras novas só impedem enxergar dados de
-- OUTRA empresa.
--
-- Como funciona: políticas RESTRITIVAS de RLS valem junto (E) com as regras
-- que já existem e limitam tudo à empresa da pessoa logada.
-- Pode rodar de novo sem problema (não duplica nada).
-- Se o Supabase avisar sobre "operações destrutivas", é por causa dos
-- DROP POLICY usados para recriar as regras; pode confirmar.
-- =====================================================================

begin;

-- 1) Tabelas e colunas ---------------------------------------------------------

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  status text not null default 'ativa',
  plano text not null default 'teste',
  trial_ends_at timestamptz default (now() + interval '14 days'),
  created_by uuid,
  created_at timestamptz not null default now(),
  constraint organizations_nome_len check (char_length(btrim(nome)) between 1 and 120),
  constraint organizations_status_chk check (status in ('ativa', 'suspensa')),
  constraint organizations_plano_chk check (plano in ('teste', 'cliente'))
);
comment on table public.organizations is
  'Empresas clientes. Cada usuário pertence a uma (users.organization_id).';
alter table public.organizations enable row level security;

create table if not exists public.platform_admins (
  user_id uuid primary key references public.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
comment on table public.platform_admins is
  'Donos da plataforma: veem todas as empresas e os contatos comerciais. Sem políticas de RLS: só o servidor e as funções abaixo leem.';
alter table public.platform_admins enable row level security;

-- Colunas que versões antigas do banco podem não ter.
alter table public.users add column if not exists auth_id uuid;
alter table public.users add column if not exists aprovado boolean not null default true;
alter table public.users add column if not exists last_seen_at timestamptz;

alter table public.users add column if not exists organization_id uuid references public.organizations (id);
create index if not exists users_organization_id_idx on public.users (organization_id);

create table if not exists public.organization_invites (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  role text not null default 'assistente',
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  uses integer not null default 0,
  constraint organization_invites_role_chk check (
    role in ('assistente', 'analista', 'coordenador', 'supervisor', 'gerente', 'diretor', 'admin')
  )
);
comment on table public.organization_invites is
  'Links de convite: quem se cadastra pelo link entra direto na empresa, com o papel do convite.';
create index if not exists organization_invites_org_idx
  on public.organization_invites (organization_id, created_at desc);
alter table public.organization_invites enable row level security;

-- 2) Quem já usa: uma empresa só (apenas na primeira execução) -----------------

do $$
declare
  v_org uuid;
begin
  if not exists (select 1 from public.organizations) then
    insert into public.organizations (nome, plano, trial_ends_at)
    values ('Minha empresa', 'cliente', null)
    returning id into v_org;

    update public.users set organization_id = v_org where organization_id is null;

    insert into public.platform_admins (user_id)
    select u.id from public.users u where u.role = 'admin'
    on conflict do nothing;
  end if;
end $$;

-- 3) Funções de apoio ------------------------------------------------------------
-- SECURITY DEFINER: leem public.users sem passar pelo RLS (evita recursão).

-- Linha de public.users da pessoa logada (por id, auth_id ou e-mail do login,
-- mesmo critério do resto do app).
create or replace function public.my_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select s.id
  from (
    select u.id, 1 as prio from public.users u where u.id = auth.uid()
    union all
    select u.id, 2 from public.users u where u.auth_id = auth.uid()
    union all
    select u.id, 3 from public.users u
    where nullif(auth.jwt() ->> 'email', '') is not null
      and lower(btrim(u.email)) = lower(btrim(auth.jwt() ->> 'email'))
  ) s
  order by s.prio
  limit 1
$$;

-- Empresa da pessoa logada. Empresa suspensa = nenhuma (bloqueia os dados).
create or replace function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.organization_id
  from public.users u
  join public.organizations o on o.id = u.organization_id
  where u.id = public.my_profile_id()
    and o.status = 'ativa'
$$;

-- Pessoas da empresa da pessoa logada.
create or replace function public.org_user_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select u.id from public.users u where u.organization_id = public.current_org_id()
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins p where p.user_id = public.my_profile_id()
  )
$$;

create or replace function public.is_org_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.id = public.my_profile_id()
      and u.role = 'admin'
      and u.organization_id = public.current_org_id()
  )
$$;

-- 4) Isolamento por empresa -------------------------------------------------------

-- O isolamento depende do RLS ligado. Se alguma tabela estiver com RLS
-- desligado (aberta para qualquer um), liga e mantém o acesso de quem está
-- logado; a política restritiva logo abaixo limita esse acesso à empresa.
do $$
declare
  t text;
begin
  foreach t in array array['users', 'atividades', 'okrs', 'user_managers', 'activity_share_requests'] loop
    if to_regclass('public.' || t) is null then
      raise exception 'Tabela public.% não encontrada. Nada foi alterado.', t;
    end if;
    if not (select c.relrowsecurity from pg_class c where c.oid = to_regclass('public.' || t)) then
      execute format('alter table public.%I enable row level security', t);
      execute format('drop policy if exists "logados_acesso_legado" on public.%I', t);
      execute format(
        'create policy "logados_acesso_legado" on public.%I for all to authenticated using (true) with check (true)',
        t
      );
      raise notice 'RLS estava desligado em public.%: foi ligado, com acesso para usuários logados.', t;
    end if;
  end loop;
end $$;

-- users: a própria linha e as pessoas da mesma empresa. Ninguém grava
-- usuário em outra empresa (nem muda a própria empresa).
drop policy if exists "empresa_isolamento" on public.users;
create policy "empresa_isolamento" on public.users
  as restrictive
  for all
  using (
    id = (select public.my_profile_id())
    or organization_id = (select public.current_org_id())
  )
  with check (
    organization_id is null
    or organization_id = (select public.current_org_id())
  );

-- Dados ligados a pessoas: só de pessoas da mesma empresa.
-- (Comparação em texto para funcionar seja a coluna uuid ou text.)
drop policy if exists "empresa_isolamento" on public.atividades;
create policy "empresa_isolamento" on public.atividades
  as restrictive
  for all
  using (user_id::text in (select x::text from public.org_user_ids() as x))
  with check (user_id::text in (select x::text from public.org_user_ids() as x));

drop policy if exists "empresa_isolamento" on public.okrs;
create policy "empresa_isolamento" on public.okrs
  as restrictive
  for all
  using (user_id::text in (select x::text from public.org_user_ids() as x))
  with check (user_id::text in (select x::text from public.org_user_ids() as x));

drop policy if exists "empresa_isolamento" on public.user_managers;
create policy "empresa_isolamento" on public.user_managers
  as restrictive
  for all
  using (
    user_id::text in (select x::text from public.org_user_ids() as x)
    and manager_id::text in (select x::text from public.org_user_ids() as x)
  )
  with check (
    user_id::text in (select x::text from public.org_user_ids() as x)
    and manager_id::text in (select x::text from public.org_user_ids() as x)
  );

drop policy if exists "empresa_isolamento" on public.activity_share_requests;
create policy "empresa_isolamento" on public.activity_share_requests
  as restrictive
  for all
  using (
    requester_id::text in (select x::text from public.org_user_ids() as x)
    and target_id::text in (select x::text from public.org_user_ids() as x)
  )
  with check (
    requester_id::text in (select x::text from public.org_user_ids() as x)
    and target_id::text in (select x::text from public.org_user_ids() as x)
  );

-- Empresa: cada um vê a sua; o dono da plataforma vê todas. Alterações só
-- pelas funções abaixo (não há políticas de escrita).
drop policy if exists "empresa_ver_a_sua" on public.organizations;
create policy "empresa_ver_a_sua" on public.organizations
  for select
  to authenticated
  using (id = (select public.current_org_id()) or (select public.is_platform_admin()));

drop policy if exists "convites_admin_da_empresa" on public.organization_invites;
create policy "convites_admin_da_empresa" on public.organization_invites
  for select
  to authenticated
  using (organization_id = (select public.current_org_id()) and (select public.is_org_admin()));

-- 5) Cadastro: criar empresa ou entrar por convite -------------------------------
-- Substitui o trigger do cadastro. O app manda nos metadados do login:
--   { nome, empresa }  → cria a empresa; a pessoa vira admin, já aprovada;
--   { nome, convite }  → entra na empresa do convite, com o papel dele, aprovada.
-- Sem nenhum dos dois: fica sem empresa e aguardando aprovação (como antes).
create or replace function public.sync_users_row_from_auth()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text := coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), '(sem nome)');
  v_empresa text := nullif(btrim(new.raw_user_meta_data ->> 'empresa'), '');
  v_convite text := nullif(btrim(new.raw_user_meta_data ->> 'convite'), '');
  v_org uuid;
  v_role text := 'assistente';
  v_aprovado boolean := false;
  v_inv record;
begin
  if exists (select 1 from public.users where id = new.id) then
    return new;
  end if;

  if v_convite is not null then
    select i.id, i.organization_id, i.role
      into v_inv
      from public.organization_invites i
      join public.organizations o on o.id = i.organization_id
     where i.token = v_convite
       and i.revoked_at is null
       and i.expires_at > now()
       and o.status = 'ativa'
     limit 1;
    if found then
      v_org := v_inv.organization_id;
      v_role := v_inv.role;
      v_aprovado := true;
      update public.organization_invites set uses = uses + 1 where id = v_inv.id;
    end if;
  elsif v_empresa is not null then
    insert into public.organizations (nome, created_by)
    values (left(v_empresa, 120), new.id)
    returning id into v_org;
    v_role := 'admin';
    v_aprovado := true;
  end if;

  insert into public.users (id, auth_id, nome, email, role, aprovado, created_at, organization_id)
  values (
    new.id,
    new.id,
    left(v_nome, 120),
    lower(btrim(coalesce(new.email, ''))),
    v_role,
    v_aprovado,
    now(),
    v_org
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'on_auth_user_created_sync_users'
      and tgrelid = 'auth.users'::regclass
  ) then
    create trigger on_auth_user_created_sync_users
      after insert on auth.users
      for each row
      execute function public.sync_users_row_from_auth();
  end if;
end $$;

-- 6) Funções chamadas pelo app -----------------------------------------------------

-- Quem sou eu: papel, empresa e se é dono da plataforma.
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
      'created_at', o.created_at
    ) end
  )
  from public.users u
  left join public.organizations o on o.id = u.organization_id
  where u.id = public.my_profile_id()
$$;

create or replace function public.rename_organization(p_nome text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nome text := left(btrim(coalesce(p_nome, '')), 120);
begin
  if not public.is_org_admin() then
    raise exception 'Só o administrador da empresa pode mudar o nome.' using errcode = '42501';
  end if;
  if v_nome = '' then
    raise exception 'Informe o nome da empresa.' using errcode = '22023';
  end if;
  update public.organizations set nome = v_nome where id = public.current_org_id();
end;
$$;

-- Para quem entrou sem empresa (conta antiga ou cadastro sem empresa).
create or replace function public.create_organization(p_nome text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
  v_nome text := left(btrim(coalesce(p_nome, '')), 120);
  v_org uuid;
begin
  if v_me is null then
    raise exception 'Entre na sua conta para criar a empresa.' using errcode = '42501';
  end if;
  if exists (select 1 from public.users where id = v_me and organization_id is not null) then
    raise exception 'Sua conta já pertence a uma empresa.' using errcode = '22023';
  end if;
  if v_nome = '' then
    raise exception 'Informe o nome da empresa.' using errcode = '22023';
  end if;
  insert into public.organizations (nome, created_by) values (v_nome, v_me) returning id into v_org;
  update public.users set organization_id = v_org, role = 'admin', aprovado = true where id = v_me;
  return v_org;
end;
$$;

-- Usar um convite já estando logado (conta sem empresa).
create or replace function public.accept_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
  v_inv record;
begin
  if v_me is null then
    raise exception 'Entre na sua conta para usar o convite.' using errcode = '42501';
  end if;
  if exists (select 1 from public.users where id = v_me and organization_id is not null) then
    raise exception 'Sua conta já pertence a uma empresa.' using errcode = '22023';
  end if;
  select i.id, i.organization_id, i.role
    into v_inv
    from public.organization_invites i
    join public.organizations o on o.id = i.organization_id
   where i.token = btrim(coalesce(p_token, ''))
     and i.revoked_at is null
     and i.expires_at > now()
     and o.status = 'ativa'
   limit 1;
  if not found then
    raise exception 'Convite inválido ou expirado. Peça um novo link ao administrador da empresa.' using errcode = '22023';
  end if;
  update public.users
     set organization_id = v_inv.organization_id, role = v_inv.role, aprovado = true
   where id = v_me;
  update public.organization_invites set uses = uses + 1 where id = v_inv.id;
  return v_inv.organization_id;
end;
$$;

create or replace function public.list_invites()
returns table (
  id uuid,
  token text,
  role text,
  created_at timestamptz,
  expires_at timestamptz,
  uses integer,
  created_by_nome text
)
language sql
stable
security definer
set search_path = public
as $$
  select i.id, i.token, i.role, i.created_at, i.expires_at, i.uses, u.nome::text
  from public.organization_invites i
  left join public.users u on u.id = i.created_by
  where public.is_org_admin()
    and i.organization_id = public.current_org_id()
    and i.revoked_at is null
    and i.expires_at > now()
  order by i.created_at desc
$$;

create or replace function public.create_invite(p_role text default 'assistente', p_dias integer default 7)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.current_org_id();
  v_inv public.organization_invites%rowtype;
begin
  if v_org is null or not public.is_org_admin() then
    raise exception 'Só o administrador da empresa pode convidar pessoas.' using errcode = '42501';
  end if;
  if p_role is null
     or p_role not in ('assistente', 'analista', 'coordenador', 'supervisor', 'gerente', 'diretor', 'admin') then
    raise exception 'Papel inválido.' using errcode = '22023';
  end if;
  insert into public.organization_invites (organization_id, role, created_by, expires_at)
  values (
    v_org,
    p_role,
    public.my_profile_id(),
    now() + make_interval(days => greatest(1, least(coalesce(p_dias, 7), 30)))
  )
  returning * into v_inv;
  return jsonb_build_object(
    'id', v_inv.id,
    'token', v_inv.token,
    'role', v_inv.role,
    'expires_at', v_inv.expires_at
  );
end;
$$;

create or replace function public.revoke_invite(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_org_admin() then
    raise exception 'Só o administrador da empresa pode cancelar convites.' using errcode = '42501';
  end if;
  update public.organization_invites
     set revoked_at = now()
   where id = p_id
     and organization_id = public.current_org_id()
     and revoked_at is null;
end;
$$;

-- Tela de cadastro (antes do login): de qual empresa é o convite e se vale.
create or replace function public.invite_info(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'organizacao', o.nome,
    'role', i.role,
    'valido', i.revoked_at is null and i.expires_at > now() and o.status = 'ativa'
  )
  from public.organization_invites i
  join public.organizations o on o.id = i.organization_id
  where i.token = btrim(coalesce(p_token, ''))
$$;

-- Painel da plataforma (só donos da plataforma).
create or replace function public.platform_organizations()
returns table (
  id uuid,
  nome text,
  status text,
  plano text,
  trial_ends_at timestamptz,
  created_at timestamptz,
  membros bigint,
  pendentes bigint,
  ultimo_uso timestamptz,
  admin_nome text,
  admin_email text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    o.id,
    o.nome::text,
    o.status::text,
    o.plano::text,
    o.trial_ends_at,
    o.created_at,
    count(u.id) filter (where u.aprovado is not false),
    count(u.id) filter (where u.aprovado is false),
    max(u.last_seen_at),
    ((array_agg(u.nome::text order by u.created_at) filter (where u.role = 'admin'))[1])::text,
    ((array_agg(u.email::text order by u.created_at) filter (where u.role = 'admin'))[1])::text
  from public.organizations o
  left join public.users u on u.organization_id = o.id
  where public.is_platform_admin()
  group by o.id
  order by o.created_at desc
$$;

create or replace function public.platform_update_organization(
  p_id uuid,
  p_status text default null,
  p_plano text default null,
  p_trial_dias integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Acesso restrito ao dono da plataforma.' using errcode = '42501';
  end if;
  if p_status is not null and p_status not in ('ativa', 'suspensa') then
    raise exception 'Situação inválida.' using errcode = '22023';
  end if;
  if p_plano is not null and p_plano not in ('teste', 'cliente') then
    raise exception 'Plano inválido.' using errcode = '22023';
  end if;
  if p_status = 'suspensa' and p_id = public.current_org_id() then
    raise exception 'Você não pode suspender a sua própria empresa.' using errcode = '22023';
  end if;
  update public.organizations o
     set status = coalesce(p_status, o.status),
         plano = coalesce(p_plano, o.plano),
         trial_ends_at = case
           when p_plano = 'cliente' then null
           when p_trial_dias is not null
             then greatest(coalesce(o.trial_ends_at, now()), now())
                  + make_interval(days => greatest(1, least(p_trial_dias, 90)))
           else o.trial_ends_at
         end
   where o.id = p_id;
end;
$$;

-- Funções que alteram dados: só para quem está logado.
revoke execute on function public.rename_organization(text) from public, anon;
revoke execute on function public.create_organization(text) from public, anon;
revoke execute on function public.accept_invite(text) from public, anon;
revoke execute on function public.list_invites() from public, anon;
revoke execute on function public.create_invite(text, integer) from public, anon;
revoke execute on function public.revoke_invite(uuid) from public, anon;
revoke execute on function public.platform_organizations() from public, anon;
revoke execute on function public.platform_update_organization(uuid, text, text, integer) from public, anon;

grant execute on function public.my_context() to authenticated;
grant execute on function public.rename_organization(text) to authenticated;
grant execute on function public.create_organization(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.list_invites() to authenticated;
grant execute on function public.create_invite(text, integer) to authenticated;
grant execute on function public.revoke_invite(uuid) to authenticated;
grant execute on function public.platform_organizations() to authenticated;
grant execute on function public.platform_update_organization(uuid, text, text, integer) to authenticated;
grant execute on function public.invite_info(text) to anon, authenticated;

commit;

-- Atualiza a lista de funções da API do Supabase.
notify pgrst, 'reload schema';
