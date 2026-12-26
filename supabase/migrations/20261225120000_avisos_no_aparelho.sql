-- =====================================================================
-- Avisos no aparelho: os lembretes chegam com o Coffe Planner fechado.
--
-- COMO RODAR: Supabase → SQL Editor → cole o arquivo inteiro → Run.
-- Rode ANTES de publicar a versão do app que usa estes avisos.
-- No fim aparece uma linha de conferência: ela deve dizer "Tudo certo".
--
-- O que este arquivo cria:
--   • de cada pessoa: as escolhas de aviso, os aparelhos que ela ativou, o que
--     já foi avisado (para nunca avisar duas vezes) e os lembretes adiados;
--   • um relógio que confere de minuto em minuto se há algo para avisar e, só
--     quando há, chama o servidor do Coffe Planner, que envia os avisos.
-- Nada muda para quem não ativar os avisos no aparelho, e nenhum dado que já
-- existe é alterado. Pode rodar de novo sem problema.
-- Se o Supabase avisar sobre "operações destrutivas", é por causa dos DROP
-- usados para recriar as regras de acesso; pode confirmar.
--
-- PARA DESLIGAR tudo:  select cron.unschedule('avisos-enviar');
-- PARA LIGAR de novo:  rode este arquivo outra vez.
-- PARA VER os últimos envios:
--   select created_at, resultado from public.notification_runs
--    order by created_at desc limit 20;
-- =====================================================================

begin;

-- 1) Extensões: o relógio (pg_cron) e a chamada ao servidor (pg_net) -------------

do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    create extension pg_cron with schema pg_catalog;
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    create extension pg_net with schema extensions;
  end if;
end $$;

-- 2) Tabelas ---------------------------------------------------------------------

-- Uma linha por pessoa que já ativou os avisos em algum aparelho.
create table if not exists public.notification_prefs (
  user_id uuid primary key references public.users (id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  fuso text not null default 'America/Sao_Paulo',
  pausado_ate timestamptz,
  created_at timestamptz not null default now(),
  constraint notification_prefs_prefs_chk
    check (jsonb_typeof(prefs) = 'object' and octet_length(prefs::text) <= 4000)
);
comment on table public.notification_prefs is
  'Avisos no aparelho: escolhas e fuso de cada pessoa. pausado_ate = não conferir antes disso (está usando o sistema agora ou está sem acesso).';

create table if not exists public.notification_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.notification_prefs (user_id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  aparelho text not null default 'Aparelho',
  som boolean not null default true,
  ultimo_erro text,
  created_at timestamptz not null default now(),
  constraint notification_devices_endpoint_chk
    check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  constraint notification_devices_aparelho_chk check (char_length(aparelho) <= 80)
);
comment on table public.notification_devices is
  'Aparelhos que recebem avisos. A linha é apagada quando a pessoa sai da conta ou quando o aparelho recusa o envio.';
create index if not exists notification_devices_user_idx on public.notification_devices (user_id);

create table if not exists public.notification_log (
  user_id uuid not null references public.notification_prefs (user_id) on delete cascade,
  key text not null,
  kind text,
  title text,
  body text,
  href text,
  action jsonb,
  na_tela boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, key),
  constraint notification_log_tamanho_chk check (
    char_length(key) <= 200
    and coalesce(char_length(kind), 0) <= 20
    and coalesce(char_length(title), 0) <= 300
    and coalesce(char_length(body), 0) <= 1000
    and coalesce(char_length(href), 0) <= 300
    and coalesce(octet_length(action::text), 0) <= 2000
  )
);
comment on table public.notification_log is
  'O que já foi avisado, uma vez por assunto (key). Sem title = resolvido sem aviso. na_tela = apareceu dentro do sistema.';
create index if not exists notification_log_recentes_idx on public.notification_log (user_id, created_at desc);

create table if not exists public.notification_snoozes (
  user_id uuid not null references public.notification_prefs (user_id) on delete cascade,
  task_id text not null,
  avisar_em timestamptz not null,
  primary key (user_id, task_id),
  constraint notification_snoozes_task_chk check (char_length(task_id) <= 64)
);
comment on table public.notification_snoozes is 'Lembretes adiados ("Lembrar em 10 min").';

create table if not exists public.notification_runs (
  id uuid primary key default gen_random_uuid(),
  completo boolean not null,
  pessoas uuid[] not null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  resultado text
);
comment on table public.notification_runs is
  'Cada chamada do relógio ao servidor. O id serve de senha de uso único: o servidor só envia avisos para uma chamada que está aqui e ainda não começou.';
create index if not exists notification_runs_recentes_idx on public.notification_runs (created_at desc);

-- A conferência de cada minuto procura as atividades do dia de cada pessoa.
create index if not exists atividades_pessoa_dia_idx on public.atividades (user_id, data);

-- 3) Quem vê e altera o quê --------------------------------------------------------
-- Cada pessoa só alcança as próprias linhas. Quem inscreve um aparelho é o
-- servidor, que confere o endereço. As chamadas do relógio não têm regra
-- nenhuma: só o servidor lê.

alter table public.notification_prefs enable row level security;
alter table public.notification_devices enable row level security;
alter table public.notification_log enable row level security;
alter table public.notification_snoozes enable row level security;
alter table public.notification_runs enable row level security;

revoke all on
  public.notification_prefs, public.notification_devices, public.notification_log,
  public.notification_snoozes, public.notification_runs
  from anon, authenticated;
grant all on
  public.notification_prefs, public.notification_devices, public.notification_log,
  public.notification_snoozes, public.notification_runs
  to service_role;

grant select, update (prefs, fuso) on public.notification_prefs to authenticated;
grant select, delete on public.notification_devices to authenticated;
grant select, insert on public.notification_log to authenticated;
grant select, insert, update, delete on public.notification_snoozes to authenticated;

drop policy if exists "avisos_ver_as_suas" on public.notification_prefs;
create policy "avisos_ver_as_suas" on public.notification_prefs
  for select to authenticated
  using (user_id = (select public.my_profile_id()));

drop policy if exists "avisos_mudar_as_suas" on public.notification_prefs;
create policy "avisos_mudar_as_suas" on public.notification_prefs
  for update to authenticated
  using (user_id = (select public.my_profile_id()))
  with check (user_id = (select public.my_profile_id()));

drop policy if exists "aparelhos_ver_os_seus" on public.notification_devices;
create policy "aparelhos_ver_os_seus" on public.notification_devices
  for select to authenticated
  using (user_id = (select public.my_profile_id()));

drop policy if exists "aparelhos_remover_os_seus" on public.notification_devices;
create policy "aparelhos_remover_os_seus" on public.notification_devices
  for delete to authenticated
  using (user_id = (select public.my_profile_id()));

drop policy if exists "avisados_ver_os_seus" on public.notification_log;
create policy "avisados_ver_os_seus" on public.notification_log
  for select to authenticated
  using (user_id = (select public.my_profile_id()));

drop policy if exists "avisados_registrar_os_seus" on public.notification_log;
create policy "avisados_registrar_os_seus" on public.notification_log
  for insert to authenticated
  with check (user_id = (select public.my_profile_id()));

drop policy if exists "adiados_do_proprio" on public.notification_snoozes;
create policy "adiados_do_proprio" on public.notification_snoozes
  for all to authenticated
  using (user_id = (select public.my_profile_id()))
  with check (user_id = (select public.my_profile_id()));

-- 4) Funções ---------------------------------------------------------------------

-- Fuso que o banco não conhece viraria erro na conferência de cada minuto.
create or replace function public.notification_valid_fuso()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform now() at time zone new.fuso;
  return new;
exception
  when others then
    new.fuso := 'America/Sao_Paulo';
    return new;
end;
$$;

drop trigger if exists notification_prefs_fuso on public.notification_prefs;
create trigger notification_prefs_fuso
  before insert or update of fuso on public.notification_prefs
  for each row execute function public.notification_valid_fuso();

-- A pessoa está com o sistema na frente? Então o aviso aparece na tela, e os
-- outros aparelhos não tocam. Vale por pouco tempo: quem está usando renova.
create or replace function public.notification_in_use(p_on boolean)
returns void
language sql
security definer
set search_path = public
as $$
  update public.notification_prefs
     set pausado_ate = case when p_on then now() + interval '100 seconds' end
   where user_id = public.my_profile_id()
$$;

-- "08:30" ou "08:30:00" → 510; vazio ou inválido → null.
create or replace function public.notification_minutes(p_hora text)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when btrim(p_hora) ~ '^([01]?\d|2[0-3]):[0-5]\d'
      then split_part(btrim(p_hora), ':', 1)::integer * 60
         + left(split_part(btrim(p_hora), ':', 2), 2)::integer
  end
$$;

-- Há algo com hora marcada para avisar esta pessoa agora? É só uma conferência
-- rápida, para não chamar o servidor à toa. Quem decide o que sai é o servidor,
-- com as mesmas regras das telas (api/_lib/notificationRules.ts).
create or replace function public.notification_person_due(p_user uuid, p_prefs jsonb, p_fuso text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_local timestamp := now() at time zone p_fuso;
  v_dia text := to_char(v_local, 'YYYY-MM-DD');
  v_min integer := extract(hour from v_local)::integer * 60 + extract(minute from v_local)::integer;
  v_antes integer := case when p_prefs ->> 'leadMin' ~ '^\d{1,2}$' then (p_prefs ->> 'leadMin')::integer else 10 end;
  v_manha integer := coalesce(public.notification_minutes(p_prefs ->> 'briefingTime'), 7 * 60);
  v_tarde integer := coalesce(public.notification_minutes(p_prefs ->> 'wrapUpTime'), 17 * 60);
  v_sim boolean;
begin
  -- Lembrete adiado que venceu.
  if exists (
    select 1 from public.notification_snoozes s
     where s.user_id = p_user and s.avisar_em <= now()
  ) then
    return true;
  end if;

  -- Resumo da manhã e fechamento do dia, até 3 horas depois do horário escolhido.
  if (p_prefs -> 'briefing') is distinct from 'false'::jsonb
     and v_min between v_manha and v_manha + 179
     and not exists (
       select 1 from public.notification_log l
        where l.user_id = p_user and l.key = 'briefing:' || v_dia
     ) then
    return true;
  end if;
  if (p_prefs -> 'wrapUp') is distinct from 'false'::jsonb
     and v_min between v_tarde and v_tarde + 179
     and not exists (
       select 1 from public.notification_log l
        where l.user_id = p_user and l.key = 'wrapup:' || v_dia
     ) then
    return true;
  end if;

  if (p_prefs -> 'reminders') = 'false'::jsonb then
    return false;
  end if;
  -- Atividade com horário chegando, ou que começou há até 15 minutos. Os valores
  -- vão como texto (%L) para servir ao tipo que cada coluna tiver.
  execute format(
    $q$
      select exists (
        select 1
          from public.atividades a
         cross join lateral (select public.notification_minutes(a.hora::text) as m) h
         where a.user_id = %1$L
           and a.data = %2$L
           and a.completed is not true
           and h.m between %3$s and %4$s
           and not exists (
             select 1 from public.notification_log l
              where l.user_id = %1$L
                and l.key = 'reminder:' || %2$L || ':' || a.id::text || ':'
                         || lpad((h.m / 60)::text, 2, '0') || ':' || lpad(mod(h.m, 60)::text, 2, '0')
           )
      )
    $q$,
    p_user, v_dia, v_min - 15, v_min + v_antes
  ) into v_sim;
  return v_sim;
end;
$$;

-- O relógio: roda a cada minuto. A cada 15 minutos o servidor confere também o
-- que não tem hora marcada (metas, pedidos de colegas, equipe, plano e vendas).
create or replace function public.notification_tick()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_completo boolean := not exists (
    select 1 from public.notification_runs r
     where r.completo and r.created_at > now() - interval '14 minutes 30 seconds'
  );
  v_pessoas uuid[] := '{}';
  v_id uuid;
  p record;
begin
  for p in
    select np.user_id, np.prefs, np.fuso
      from public.notification_prefs np
     where (np.pausado_ate is null or np.pausado_ate <= now())
       and exists (select 1 from public.notification_devices d where d.user_id = np.user_id)
  loop
    begin
      if v_completo or public.notification_person_due(p.user_id, p.prefs, p.fuso) then
        v_pessoas := v_pessoas || p.user_id;
      end if;
    exception
      when others then
        -- O problema de uma pessoa não pode parar os avisos das outras.
        raise warning 'avisos: conferência de %: %', p.user_id, sqlerrm;
    end;
  end loop;

  if cardinality(v_pessoas) = 0 then
    return;
  end if;

  insert into public.notification_runs (completo, pessoas)
  values (v_completo, v_pessoas)
  returning id into v_id;

  perform net.http_post(
    url := 'https://coffeplanner.online/api/touch?acao=enviar',
    body := jsonb_build_object('id', v_id),
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 30000
  );
end;
$$;

-- Limpeza diária. O registro vale 60 dias, igual ao do navegador.
create or replace function public.notification_cleanup()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.notification_log where created_at < now() - interval '60 days';
  delete from public.notification_snoozes where avisar_em < now() - interval '2 days';
  delete from public.notification_runs where created_at < now() - interval '7 days';
  delete from cron.job_run_details d
   using cron.job j
   where j.jobid = d.jobid
     and j.jobname in ('avisos-enviar', 'avisos-limpeza')
     and d.start_time < now() - interval '3 days';
end;
$$;

revoke all on function public.notification_valid_fuso() from public, anon, authenticated;
revoke all on function public.notification_minutes(text) from public, anon, authenticated;
revoke all on function public.notification_person_due(uuid, jsonb, text) from public, anon, authenticated;
revoke all on function public.notification_tick() from public, anon, authenticated;
revoke all on function public.notification_cleanup() from public, anon, authenticated;
revoke all on function public.notification_in_use(boolean) from public, anon;
grant execute on function public.notification_in_use(boolean) to authenticated;

-- 5) Liga o relógio -----------------------------------------------------------------

do $$
begin
  -- A conferência usa colunas de tabelas antigas: se alguma tiver um tipo
  -- inesperado, é melhor falhar aqui (nada fica pela metade) do que em silêncio.
  -- Sem resumo e sem fechamento, ela chega até as atividades a qualquer hora.
  perform public.notification_person_due(u.id, '{"briefing": false, "wrapUp": false}'::jsonb, 'America/Sao_Paulo')
     from public.users u
    limit 1;
  perform cron.schedule('avisos-enviar', '* * * * *', 'select public.notification_tick()');
  perform cron.schedule('avisos-limpeza', '23 6 * * *', 'select public.notification_cleanup()');
end $$;

commit;

-- Atualiza a lista de tabelas e funções da API do Supabase.
notify pgrst, 'reload schema';

-- Conferência: deve aparecer "Tudo certo".
select case
  when (
         select count(*) from cron.job
          where jobname in ('avisos-enviar', 'avisos-limpeza') and active
       ) = 2
   and (
         select count(*) from pg_tables
          where schemaname = 'public'
            and rowsecurity
            and tablename in (
              'notification_prefs', 'notification_devices', 'notification_log',
              'notification_snoozes', 'notification_runs'
            )
       ) = 5
   and exists (
         select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'net' and p.proname = 'http_post'
       )
  then 'Tudo certo'
  else 'Faltou alguma coisa: mande esta tela para o Claude'
end as conferencia;
