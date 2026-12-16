-- =====================================================================
-- 06_listas.sql
-- Páginas de produtos ("Ver a lista completa") que a automação manda no direct.
-- Pode rodar de novo sem problema. Se um dia rodar o 03_rls.sql de novo,
-- rode este depois, porque o 03 tira o acesso do público.
--
-- - Tabela "listas": uma linha por página (ex.: slug "carro" = /lista/?carro).
-- - Quem está logado no painel lê e edita.
-- - O público (sem login) só LÊ, e só se estiver publicada.
-- =====================================================================

create table if not exists public.listas (
  slug       text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  titulo     text not null default '',
  intro      text not null default '',
  aviso      text not null default '',
  secoes     jsonb not null default '[]'::jsonb,
  publicado  boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.listas enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.listas to authenticated, service_role;
grant select on public.listas to anon;

drop policy if exists painel_tudo on public.listas;
create policy painel_tudo on public.listas
  for all to authenticated using (true) with check (true);

drop policy if exists publico_ler on public.listas;
create policy publico_ler on public.listas
  for select to anon using (publicado = true);
