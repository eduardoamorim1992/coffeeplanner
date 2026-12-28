-- =====================================================================
-- Metas no lugar dos OKRs (mesma tabela public.okrs; nada é apagado).
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run, ANTES de
-- publicar o app novo. O app antigo continua funcionando. Pode rodar de novo.
-- No fim aparece uma linha de conferência: ela deve dizer "Tudo certo".
--
-- 1) Meta com número: valor inicial, atual, alvo e unidade.
-- 2) Objetivos gravados com o id do login voltam para o perfil do dono. Desde
--    a separação por empresa eles não apareciam para ninguém.
-- 3) Quem vê, cria e atualiza: a própria pessoa, o gestor dela e o admin.
--    Meta criada pelo gestor: a pessoa atualiza o andamento, mas não muda o
--    combinado (nome, alvo, prazo) nem exclui.
-- =====================================================================

begin;

alter table public.okrs
  add column if not exists start_value numeric not null default 0,
  add column if not exists current_value numeric not null default 0,
  add column if not exists target_value numeric,
  add column if not exists unit text not null default 'numero',
  add column if not exists created_by uuid,
  add column if not exists updated_at timestamptz not null default now();

alter table public.okrs drop constraint if exists okrs_meta_chk;
alter table public.okrs add constraint okrs_meta_chk check (
  unit in ('numero', 'reais', 'porcento')
  and abs(start_value) < 1e12
  and abs(current_value) < 1e12
  and (target_value is null or (abs(target_value) < 1e12 and target_value <> start_value))
);

comment on table public.okrs is 'Metas (antes, OKRs). target_value nulo = meta sem número; alvo menor que start_value = meta de diminuir.';
comment on column public.okrs.created_by is 'Quem criou (users.id). Nulo nas anteriores às Metas: valem como da própria pessoa.';

-- O dono passa a ser o perfil (users.id), como nas atividades, e não o login.
alter table public.okrs drop constraint if exists okrs_user_id_fkey;

update public.okrs o
   set user_id = p.id
  from (
    select o2.id as okr_id,
           (select u.id
              from public.users u
              left join auth.users a on a.id = o2.user_id
             where u.auth_id = o2.user_id
                or (nullif(btrim(a.email), '') is not null and lower(btrim(u.email)) = lower(btrim(a.email)))
             order by (u.auth_id = o2.user_id) desc nulls last
             limit 1) as id
      from public.okrs o2
     where not exists (select 1 from public.users u where u.id = o2.user_id)
  ) p
 where o.id = p.okr_id
   and p.id is not null;

create index if not exists okrs_user_idx on public.okrs (user_id);

-- Pode mudar o combinado ou excluir: quem criou, o gestor da pessoa e o admin.
-- Se quem criou já saiu do sistema, a meta volta a ser da própria pessoa.
create or replace function public.can_manage_goal(p_owner uuid, p_creator uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_org_admin()
      or exists (
           select 1 from public.user_managers um
            where um.user_id::text = p_owner::text
              and um.manager_id::text in (select x from public.my_profile_ids() as x)
         )
      or (
           p_owner::text in (select x from public.my_profile_ids() as x)
           and (
             p_creator is null
             or p_creator::text in (select x from public.my_profile_ids() as x)
             or not exists (select 1 from public.users u where u.id = p_creator)
           )
         )
$$;
revoke all on function public.can_manage_goal(uuid, uuid) from public, anon;
grant execute on function public.can_manage_goal(uuid, uuid) to authenticated;

create or replace function public.goals_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
begin
  new.updated_at := now();
  -- Servidor e painel do Supabase: sem pessoa logada, sem restrição.
  if v_me is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := v_me;
    new.created_at := now();
    return new;
  end if;
  new.user_id := old.user_id;
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  if (new.objective, new.key_results, new.start_value, new.target_value, new.unit, new.target_date)
       is distinct from (old.objective, old.key_results, old.start_value, old.target_value, old.unit, old.target_date)
     and not public.can_manage_goal(old.user_id, old.created_by) then
    raise exception 'Só quem criou a meta pode mudar o combinado.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function public.goals_guard() from public, anon, authenticated;

drop trigger if exists goals_guard on public.okrs;
create trigger goals_guard
  before insert or update on public.okrs
  for each row execute function public.goals_guard();

-- Regras antigas (só o dono, pelo id do login) dão lugar às novas.
alter table public.okrs enable row level security;
drop policy if exists "logados_acesso_legado" on public.okrs;
drop policy if exists "okrs_select_own" on public.okrs;
drop policy if exists "okrs_insert_own" on public.okrs;
drop policy if exists "okrs_update_own" on public.okrs;
drop policy if exists "okrs_delete_own" on public.okrs;

drop policy if exists "metas_ver" on public.okrs;
create policy "metas_ver" on public.okrs
  for select to authenticated
  using (user_id::text in (select x from public.editable_user_ids() as x));

drop policy if exists "metas_criar" on public.okrs;
create policy "metas_criar" on public.okrs
  for insert to authenticated
  with check (user_id::text in (select x from public.editable_user_ids() as x));

drop policy if exists "metas_editar" on public.okrs;
create policy "metas_editar" on public.okrs
  for update to authenticated
  using (user_id::text in (select x from public.editable_user_ids() as x))
  with check (user_id::text in (select x from public.editable_user_ids() as x));

drop policy if exists "metas_apagar" on public.okrs;
create policy "metas_apagar" on public.okrs
  for delete to authenticated
  using (
    user_id::text in (select x from public.editable_user_ids() as x)
    and public.can_manage_goal(user_id, created_by)
  );

commit;

notify pgrst, 'reload schema';

select case
  when (select count(*) from pg_policies where schemaname = 'public' and tablename = 'okrs') <> 5
    then 'Atenção: há regras a mais ou a menos em okrs'
  when exists (select 1 from public.okrs o where not exists (select 1 from public.users u where u.id = o.user_id))
    then 'Regras certas, mas há objetivos antigos sem dono'
  else 'Tudo certo'
end as conferencia;
