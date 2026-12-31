-- =====================================================================
-- Vila do café: cada atividade concluída faz crescer a vila da pessoa.
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run, ANTES de
-- publicar o app novo. O app antigo continua funcionando. Pode rodar de novo.
-- No fim aparece uma linha de conferência: ela deve dizer "Tudo certo".
--
-- 1) Cada pessoa tem um total, que só cresce. Cada atividade vale uma vez:
--    desmarcar não tira nada, e marcar de novo não conta outra vez.
-- 2) Contam até 10 atividades por dia, no horário de Brasília.
-- 3) Todo mundo começa do zero: o que já estava concluído não conta.
-- 4) Só a própria pessoa vê a vila dela, e ninguém muda o total pelo navegador.
--
-- PARA PARAR de contar:  drop trigger activities_village on public.atividades;
-- =====================================================================

begin;

create table if not exists public.vila (
  user_id uuid primary key references public.users (id) on delete cascade,
  pontos integer not null default 0,
  dia date,
  no_dia smallint not null default 0,
  ligada boolean not null default true
);
comment on table public.vila is
  'Vila do café de cada pessoa. pontos = atividades contadas; no_dia = quantas delas em dia; ligada = a pessoa quer ver a vila.';

alter table public.vila enable row level security;
revoke all on public.vila from anon, authenticated;
grant select on public.vila to authenticated;
grant all on public.vila to service_role;

drop policy if exists "vila_ver_a_sua" on public.vila;
create policy "vila_ver_a_sua" on public.vila
  for select to authenticated
  using (user_id::text in (select x from public.my_profile_ids() as x));

alter table public.atividades
  add column if not exists na_vila boolean not null default false;
comment on column public.atividades.na_vila is 'Já contou para a vila do café: não conta de novo.';

-- Conta para o dono da atividade, mesmo quando quem conclui é o gestor ou o
-- botão do aviso no celular. O limite por dia também está no app: DAILY_LIMIT,
-- em src/lib/village/steps.ts.
create or replace function public.activities_village()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  new.na_vila := old.na_vila;
  if old.na_vila or old.completed is true or new.completed is not true then
    return new;
  end if;
  insert into public.vila as v (user_id, pontos, dia, no_dia)
  values (new.user_id::text::uuid, 1, v_hoje, 1)
  on conflict (user_id) do update
    set pontos = v.pontos + 1,
        dia = excluded.dia,
        no_dia = case when v.dia = excluded.dia then v.no_dia + 1 else 1 end
    where v.dia is distinct from excluded.dia or v.no_dia < 10;
  new.na_vila := found;
  return new;
exception
  when others then
    -- A vila nunca impede ninguém de concluir uma atividade.
    return new;
end;
$$;
revoke all on function public.activities_village() from public, anon, authenticated;

-- O nome vem depois de activities_guard na ordem alfabética: roda com o dono já conferido.
drop trigger if exists activities_village on public.atividades;
create trigger activities_village
  before update on public.atividades
  for each row execute function public.activities_village();

-- A pessoa mostra ou esconde a vila, em todos os aparelhos dela. Escondida, continua contando.
create or replace function public.vila_mostrar(p_ligada boolean)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.vila (user_id, ligada)
  select x::uuid, coalesce(p_ligada, true) from public.my_profile_ids() as x
  on conflict (user_id) do update set ligada = excluded.ligada
$$;
revoke all on function public.vila_mostrar(boolean) from public, anon;
grant execute on function public.vila_mostrar(boolean) to authenticated;

commit;

notify pgrst, 'reload schema';

select case
  when not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.atividades'::regclass and tgname = 'activities_village' and tgenabled <> 'D'
  ) then 'Atenção: as atividades concluídas não estão contando'
  when not (select relrowsecurity from pg_class where oid = 'public.vila'::regclass)
    or has_table_privilege('authenticated', 'public.vila', 'insert, update, delete')
    then 'Atenção: vila sem proteção'
  else 'Tudo certo'
end as conferencia;
