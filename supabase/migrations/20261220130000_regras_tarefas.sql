-- Regras das tarefas (atividades): cada um acessa só as tarefas que as telas do
-- app já mostram para ele.
--
-- Antes, qualquer pessoa logada podia ler, alterar e apagar as tarefas de
-- qualquer colega da mesma empresa pela API. A única regra era
-- "logados_acesso_legado", criada quando o isolamento por empresa ligou o RLS
-- desta tabela, que estava desligado.
--
-- Agora, igual às telas (Início, Tarefas, Equipe, Dashboard, agendas):
--   ver: as próprias, as da equipe de quem é gestor e as de quem aprovou um
--     pedido de compartilhamento; o admin vê todas da empresa;
--   concluir, editar e apagar: as próprias, as da equipe de quem é gestor e,
--     para o admin, todas da empresa. Compartilhamento é só para ver;
--   criar: só as próprias (o app não cria tarefa para outra pessoa).
-- O isolamento por empresa continua valendo por cima disso. A sincronização do
-- Outlook roda no servidor e não é afetada.
--
-- Pode rodar mais de uma vez, inclusive se uma versão anterior deste arquivo já
-- rodou. No fim lista as regras das tarefas: devem ser 5 (atividades_apagar,
-- atividades_criar, atividades_editar, atividades_ver e empresa_isolamento).
--
-- Se alguma tarefa que deveria aparecer sumir, rode só isto para voltar ao
-- comportamento anterior:
--   create policy "logados_acesso_legado" on public.atividades
--     for all to authenticated using (true) with check (true);

begin;

-- Linhas de users da pessoa logada (por id, login ou e-mail, como o app).
create or replace function public.my_profile_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select u.id::text
  from public.users u
  where u.id = auth.uid()
     or u.auth_id = auth.uid()
     or (
       nullif(auth.jwt() ->> 'email', '') is not null
       and lower(btrim(u.email)) = lower(btrim(auth.jwt() ->> 'email'))
     )
$$;

-- Pessoas cujas tarefas a pessoa logada pode alterar: as próprias, as da equipe
-- de quem é gestor e, para o admin, todas da empresa.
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
  select um.user_id::text
    from public.user_managers um
   where um.manager_id::text in (select x from public.my_profile_ids() as x)
$$;

-- Pessoas cujas tarefas a pessoa logada pode ver: as que pode alterar e as de
-- quem aprovou um pedido de compartilhamento (só para ver).
create or replace function public.visible_user_ids()
returns setof text
language sql
stable
security definer
set search_path = public
as $$
  select x from public.editable_user_ids() as x
  union
  select s.target_id::text
    from public.activity_share_requests s
   where s.status = 'approved'
     and s.requester_id::text in (select x from public.my_profile_ids() as x)
$$;

revoke all on function public.my_profile_ids() from public, anon;
revoke all on function public.editable_user_ids() from public, anon;
revoke all on function public.visible_user_ids() from public, anon;
grant execute on function public.my_profile_ids() to authenticated;
grant execute on function public.editable_user_ids() to authenticated;
grant execute on function public.visible_user_ids() to authenticated;

drop policy if exists "logados_acesso_legado" on public.atividades;

drop policy if exists "atividades_ver" on public.atividades;
create policy "atividades_ver" on public.atividades
  for select
  to authenticated
  using (user_id::text in (select x from public.visible_user_ids() as x));

drop policy if exists "atividades_criar" on public.atividades;
create policy "atividades_criar" on public.atividades
  for insert
  to authenticated
  with check (user_id::text in (select x from public.my_profile_ids() as x));

drop policy if exists "atividades_editar" on public.atividades;
create policy "atividades_editar" on public.atividades
  for update
  to authenticated
  using (user_id::text in (select x from public.editable_user_ids() as x))
  with check (user_id::text in (select x from public.editable_user_ids() as x));

drop policy if exists "atividades_apagar" on public.atividades;
create policy "atividades_apagar" on public.atividades
  for delete
  to authenticated
  using (user_id::text in (select x from public.editable_user_ids() as x));

commit;

notify pgrst, 'reload schema';

-- Conferência: devem aparecer 5 regras.
select policyname, cmd, roles
  from pg_policies
 where schemaname = 'public'
   and tablename = 'atividades'
 order by policyname;
