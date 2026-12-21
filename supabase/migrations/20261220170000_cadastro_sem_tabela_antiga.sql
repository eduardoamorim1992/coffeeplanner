-- Cadastro: para de gravar na tabela antiga users_profile.
--
-- Um gatilho antigo (on_auth_user_created → handle_new_user), criado direto no
-- painel nas primeiras versões do sistema, copiava cada login novo para
-- public.users_profile, que não aceita e-mail repetido. A exclusão de pessoas
-- nunca limpou essa tabela: quem era excluído e depois tentava se cadastrar de
-- novo com o mesmo e-mail recebia erro 500 ("Database error saving new user").
--
-- Nada no sistema lê users_profile: o perfil de verdade é public.users, criado
-- pelo gatilho on_auth_user_created_sync_users. A tabela e as linhas antigas
-- ficam onde estão; só o cadastro deixa de escrever nela.
--
-- Definição removida, para referência:
--   create function public.handle_new_user() returns trigger
--   language plpgsql security definer as $$
--   begin
--     insert into public.users_profile (uid, email) values (new.id, new.email);
--     return new;
--   end; $$;

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
