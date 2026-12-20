-- Segurança dos papéis: só o administrador da empresa muda papel, aprovação
-- e gestores.
--
-- As telas de administração gravam direto nas tabelas, pelo navegador. As
-- regras antigas de users e user_managers foram criadas no painel do Supabase
-- e podem deixar qualquer pessoa logada gravar o mesmo pela API (por exemplo,
-- alguém convidado como assistente se tornar admin da empresa).
--
-- Os gatilhos abaixo valem só para gravações feitas pelo navegador (papéis
-- anon e authenticated). Não afetam as funções do servidor (service_role) nem
-- as funções do app no banco (security definer, que rodam como o dono).
--
-- Também apaga repair_user_profile_link: o app não usa mais, e ela recriava o
-- cadastro da pessoa sem a empresa.
--
-- Pode rodar mais de uma vez. No fim mostra 2 gatilhos criados e 0 funções
-- antigas restantes.

begin;

-- 1) users ---------------------------------------------------------------------
-- Pelo navegador:
--   * ninguém cria nem apaga contas (isso é feito pelo cadastro e pela tela de
--     administração, no servidor);
--   * ninguém muda id, login, e-mail, empresa ou data de criação;
--   * o administrador da empresa muda o resto (papel, aprovação, nome...), mas
--     a empresa nunca fica sem administrador;
--   * os demais só mudam o próprio nome. Para liberar outra coluna a quem não é
--     admin, inclua-a na lista do fim da função.
-- security invoker de propósito: current_user diz quem está gravando.

create or replace function public.guard_users_writes()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_changed text[];
begin
  if current_user not in ('anon', 'authenticated') then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    raise exception 'Contas novas são criadas pelo cadastro ou pela tela de administração.'
      using errcode = '42501';
  end if;

  if tg_op = 'DELETE' then
    raise exception 'Para excluir uma conta, use a tela de administração.'
      using errcode = '42501';
  end if;

  -- Colunas que esta gravação muda.
  select coalesce(array_agg(n.key), '{}'::text[])
    into v_changed
    from jsonb_each(to_jsonb(new)) as n
   where n.value is distinct from (to_jsonb(old) -> n.key);

  if v_changed && array['id', 'auth_id', 'email', 'organization_id', 'created_at'] then
    raise exception 'Estes dados da conta não podem ser alterados por aqui.'
      using errcode = '42501';
  end if;

  if public.is_org_admin() then
    if old.role = 'admin'
       and new.role is distinct from 'admin'
       and old.organization_id is not null
       and not exists (
         select 1
           from public.users u
          where u.organization_id = old.organization_id
            and u.role = 'admin'
            and u.id <> old.id
       ) then
      raise exception 'A empresa precisa de pelo menos um administrador. Torne outra pessoa admin antes.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if old.id is distinct from public.my_profile_id()
     or not (v_changed <@ array['nome', 'last_seen_at']) then
    raise exception 'Só o administrador da empresa pode mudar papel, aprovação ou dados de outra pessoa.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_users_writes on public.users;
create trigger guard_users_writes
  before insert or update or delete on public.users
  for each row execute function public.guard_users_writes();

-- 2) user_managers -------------------------------------------------------------
-- Quem é gestor de quem decide o que cada um vê da equipe. Pelo navegador, só o
-- administrador da empresa define (o isolamento já exige as duas pessoas na
-- mesma empresa).

create or replace function public.guard_user_managers_writes()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_org_admin() then
    raise exception 'Só o administrador da empresa pode definir quem é gestor de quem.'
      using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists guard_user_managers_writes on public.user_managers;
create trigger guard_user_managers_writes
  before insert or update or delete on public.user_managers
  for each row execute function public.guard_user_managers_writes();

-- 3) Função antiga ---------------------------------------------------------------

drop function if exists public.repair_user_profile_link();

commit;

notify pgrst, 'reload schema';

-- Conferência: deve mostrar 2 e 0.
select
  (select count(*)
     from pg_trigger
    where not tgisinternal
      and tgname in ('guard_users_writes', 'guard_user_managers_writes')) as gatilhos_criados,
  (select count(*)
     from pg_proc
    where proname = 'repair_user_profile_link') as funcoes_antigas_restantes;
