-- =====================================================================
-- Teste grátis: o dono passa atividades e recebe e-mails de ajuda.
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run, ANTES de
-- publicar o app novo. O app antigo continua funcionando. Pode rodar de novo.
-- No fim aparece uma linha de conferência: ela deve dizer "Tudo certo".
--
-- 1) O administrador passa a criar atividades para as pessoas que ele acompanha
--    (o olho, na tela Equipe), com as mesmas regras do gestor. Para quem ele não
--    acompanha, nada muda.
-- 2) Um relógio chama o servidor às 9h, 10h e 11h (Brasília) quando há empresa
--    em teste. O servidor manda até três e-mails ao administrador, um por etapa:
--    começo, meio e fim do teste.
--
-- PARA DESLIGAR os e-mails:  select cron.unschedule('teste-emails');
-- PARA VER o que saiu:       select * from public.trial_emails order by enviado_em desc;
-- =====================================================================

begin;

-- A mesma lista está no app: assignableTeam, em src/lib/teamDirectory.ts.
create or replace function public.is_manager_role(p_role text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select lower(btrim(coalesce(p_role, ''))) in ('admin', 'diretor', 'gerente', 'supervisor', 'coordenador')
$$;
revoke all on function public.is_manager_role(text) from public, anon, authenticated;

create table if not exists public.trial_emails (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  etapa text not null check (etapa in ('inicio', 'meio', 'fim')),
  fim_do_teste date not null,
  enviado_em timestamptz not null default now(),
  primary key (organization_id, etapa, fim_do_teste)
);
comment on table public.trial_emails is
  'E-mails do teste grátis já enviados. Teste prorrogado tem outra data de fim, e os avisos valem de novo.';
alter table public.trial_emails enable row level security;
revoke all on public.trial_emails from anon, authenticated;
grant all on public.trial_emails to service_role;

-- Usa a senha de uso único de notification_runs, como o relógio dos avisos.
create or replace function public.trial_emails_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not exists (
    select 1 from public.organizations o
     where o.plano = 'teste' and o.status = 'ativa' and o.trial_ends_at > now() - interval '1 day'
  ) then
    return;
  end if;
  insert into public.notification_runs (completo, pessoas) values (false, '{}') returning id into v_id;
  perform net.http_post(
    url := 'https://coffeplanner.online/api/touch?acao=emails',
    body := jsonb_build_object('id', v_id),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 60000
  );
end;
$$;
revoke all on function public.trial_emails_tick() from public, anon, authenticated;

-- O relógio usa o horário de Londres: 12h, 13h e 14h são 9h, 10h e 11h em
-- Brasília. As duas últimas só mandam o que não saiu na primeira.
select cron.schedule('teste-emails', '0 12,13,14 * * *', 'select public.trial_emails_tick()');

commit;

notify pgrst, 'reload schema';

select case
  when not public.is_manager_role('admin') then 'Atenção: o administrador ainda não cria para a equipe'
  when not exists (select 1 from cron.job where jobname = 'teste-emails' and active) then 'Atenção: o relógio dos e-mails não ligou'
  when not (select relrowsecurity from pg_class where oid = 'public.trial_emails'::regclass) then 'Atenção: trial_emails sem proteção'
  else 'Tudo certo'
end as conferencia;
