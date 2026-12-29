-- =====================================================================
-- O gestor cria atividades na agenda da equipe.
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run, ANTES de
-- publicar o app novo. O app antigo continua funcionando. Pode rodar de novo.
-- No fim aparece uma linha de conferência: ela deve dizer "Tudo certo".
--
-- 1) Cada atividade guarda quem criou e quando. Nas antigas isso fica vazio, e
--    elas continuam valendo como hoje.
-- 2) Criar: a própria pessoa e o gestor dela. O administrador não cria para os
--    outros.
-- 3) Excluir uma atividade criada pelo gestor: só o gestor. Quem recebeu conclui
--    e adia, mas não exclui; o administrador também não. Se a pessoa ficar sem
--    gestor, volta a valer a regra de antes.
-- 4) Quem deixa de ser gestor perde o acesso à agenda da antiga equipe, mesmo
--    que o vínculo com as pessoas continue cadastrado.
-- =====================================================================

begin;

alter table public.atividades
  add column if not exists criado_por uuid,
  add column if not exists criado_em timestamptz;

comment on column public.atividades.criado_por is
  'Quem criou (users.id). Nulo nas anteriores a esta coluna e nas que o servidor cria (Outlook): valem como da própria pessoa.';
comment on column public.atividades.criado_em is
  'Quando foi criada. Atividades criadas de uma vez têm a mesma hora: viram um aviso só para quem recebeu.';

-- Cargos que têm equipe. É a única lista no banco: incluir 'admin' aqui faz o
-- administrador agir como gestor das pessoas que ele acompanha. No app, a lista
-- é MANAGER_ROLES, em src/lib/teamDirectory.ts.
create or replace function public.is_manager_role(p_role text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(btrim(coalesce(p_role, ''))) in ('diretor', 'gerente', 'supervisor', 'coordenador')
$$;

-- Equipe de quem está logado: as pessoas de quem ele é gestor hoje.
create or replace function public.team_user_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select um.user_id::text
    from public.user_managers um
    join public.users me on me.id::text = um.manager_id::text
   where um.manager_id::text in (select x from public.my_profile_ids() as x)
     and public.is_manager_role(me.role)
$$;

-- Pessoas cujas atividades a pessoa logada pode alterar: as próprias, as da
-- equipe e, para o admin, todas da empresa. Antes o vínculo valia sozinho,
-- mesmo para quem não era mais gestor.
create or replace function public.editable_user_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select x from public.my_profile_ids() as x
  union
  select u.id::text
    from public.users u
   where u.organization_id = public.current_org_id()
     and public.is_org_admin()
  union
  select x from public.team_user_ids() as x
$$;

-- Pessoas que têm gestor e não são da equipe de quem está logado: nas atividades
-- que o gestor criou para elas, a pessoa logada não pode excluir. Quem ficou sem
-- gestor sai da lista, para nada ficar preso na agenda. A tela usa a mesma lista
-- para só oferecer "Excluir" quando o banco vai aceitar.
create or replace function public.locked_user_ids()
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(p.id), '{}')
    from (
      select um.user_id::text as id
        from public.user_managers um
        join public.users g on g.id::text = um.manager_id::text
       where public.is_manager_role(g.role)
         and um.user_id::text in (select x from public.editable_user_ids() as x)
      except
      select x from public.team_user_ids() as x
    ) as p
$$;

revoke all on function public.is_manager_role(text) from public, anon, authenticated;
revoke all on function public.team_user_ids() from public, anon;
revoke all on function public.editable_user_ids() from public, anon;
revoke all on function public.locked_user_ids() from public, anon;
grant execute on function public.team_user_ids() to authenticated;
grant execute on function public.editable_user_ids() to authenticated;
grant execute on function public.locked_user_ids() to authenticated;

-- Quem criou vem do login, nunca do que o navegador manda. Depois de criada, a
-- atividade não muda de dono nem de autor.
create or replace function public.activities_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
begin
  -- Servidor e painel do Supabase: sem pessoa logada, sem restrição.
  if v_me is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- Quem tem mais de um cadastro com o mesmo e-mail continua sendo a própria pessoa.
    new.criado_por := case
      when new.user_id::text in (select x from public.my_profile_ids() as x) then new.user_id::text::uuid
      else v_me
    end;
    new.criado_em := now();
    return new;
  end if;
  new.user_id := old.user_id;
  new.criado_por := old.criado_por;
  new.criado_em := old.criado_em;
  return new;
end;
$$;
revoke all on function public.activities_guard() from public, anon, authenticated;

drop trigger if exists activities_guard on public.atividades;
create trigger activities_guard
  before insert or update on public.atividades
  for each row execute function public.activities_guard();

drop policy if exists "atividades_criar" on public.atividades;
create policy "atividades_criar" on public.atividades
  for insert
  to authenticated
  with check (
    user_id::text in (select x from public.my_profile_ids() as x)
    or user_id::text in (select x from public.team_user_ids() as x)
  );

drop policy if exists "atividades_apagar" on public.atividades;
create policy "atividades_apagar" on public.atividades
  for delete
  to authenticated
  using (
    user_id::text in (select x from public.editable_user_ids() as x)
    and (
      criado_por is null
      or criado_por::text = user_id::text
      or criado_por::text in (select x from public.my_profile_ids() as x)
      or user_id::text <> all ((select public.locked_user_ids())::text[])
    )
  );

commit;

notify pgrst, 'reload schema';

select case
  when (select count(*) from pg_policies where schemaname = 'public' and tablename = 'atividades') <> 5
    then 'Atenção: há regras a mais ou a menos em atividades'
  else 'Tudo certo'
end as conferencia;
