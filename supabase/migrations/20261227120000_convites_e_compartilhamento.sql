-- =====================================================================
-- Fecha duas brechas dentro da empresa.
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run.
-- Não depende da versão do app publicada e pode rodar de novo sem problema.
-- No fim aparece uma linha de conferência: ela deve dizer "Tudo certo".
--
-- 1) Pedido para ver a agenda de alguém: nasce sempre pendente. Antes, pela
--    API, dava para criar o pedido já aprovado e ler as atividades da pessoa
--    sem ela saber.
-- 2) Convites: quando alguém deixa de ser administrador ou sai da empresa, os
--    links de convite que criou param de valer. Antes, com um convite de
--    administrador guardado, a pessoa voltava como administradora.
-- =====================================================================

begin;

drop policy if exists "activity_share_insert_as_requester" on public.activity_share_requests;
create policy "activity_share_insert_as_requester"
  on public.activity_share_requests
  for insert
  to authenticated
  with check (
    requester_id <> target_id
    and public.activity_share_is_me(requester_id)
    and status = 'pending'
    and responded_at is null
  );

create or replace function public.revoke_invites_of_former_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.organization_invites
     set revoked_at = now()
   where created_by = old.id
     and revoked_at is null;
  return null;
end;
$$;
revoke execute on function public.revoke_invites_of_former_admin() from public, anon, authenticated;

drop trigger if exists revoke_invites_of_former_admin on public.users;
create trigger revoke_invites_of_former_admin
  after update of role, organization_id on public.users
  for each row
  when (
    old.role = 'admin'
    and (new.role is distinct from 'admin' or new.organization_id is distinct from old.organization_id)
  )
  execute function public.revoke_invites_of_former_admin();

commit;

select case
  when exists (
         select 1 from pg_policies
          where schemaname = 'public'
            and tablename = 'activity_share_requests'
            and policyname = 'activity_share_insert_as_requester'
            and with_check like '%pending%'
       )
   -- Outra regra de inclusão, criada no painel, deixaria a brecha aberta.
   and not exists (
         select 1 from pg_policies
          where schemaname = 'public'
            and tablename = 'activity_share_requests'
            and permissive = 'PERMISSIVE'
            and cmd in ('INSERT', 'ALL')
            and policyname <> 'activity_share_insert_as_requester'
       )
   and exists (select 1 from pg_trigger where tgname = 'revoke_invites_of_former_admin')
  then 'Tudo certo'
  else 'Atenção: confira as regras de activity_share_requests'
end as conferencia;
