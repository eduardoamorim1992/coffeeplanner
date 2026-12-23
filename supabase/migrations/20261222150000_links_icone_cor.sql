-- Links: ícone e cor escolhidos pela pessoa (tela Links).
--
-- As duas colunas são opcionais. Vazias, a tela mostra a inicial do site na
-- cor automática, como antes. Guardam só a chave ("truck", "azul"); a lista de
-- ícones e cores fica no app (src/lib/linkIcons.ts).
-- As políticas da tabela (só o dono vê e altera) continuam valendo.
--
-- Pode rodar mais de uma vez.

alter table public.user_links
  add column if not exists icone text,
  add column if not exists cor text;

do $$
begin
  alter table public.user_links
    add constraint user_links_icone_chk check (icone is null or icone ~ '^[a-z0-9-]{1,40}$');
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter table public.user_links
    add constraint user_links_cor_chk check (cor is null or cor ~ '^[a-z]{1,20}$');
exception
  when duplicate_object then null;
end $$;

-- A API passa a enxergar as colunas novas na hora.
notify pgrst, 'reload schema';
