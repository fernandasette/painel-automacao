-- =====================================================================
-- 05_portfolio.sql
-- A aba Portfólio do painel. Rode UMA VEZ no SQL Editor do Supabase.
-- (Pode rodar de novo sem problema. Se um dia rodar o 03_rls.sql de novo,
--  rode este depois, porque o 03 tira o acesso do público.)
--
-- - Tabela "portfolio": uma linha só ("principal") com tudo em JSON.
-- - Quem está logado no painel lê e edita.
-- - O público (as marcas, sem login) só LÊ, e só se estiver publicado.
-- - Bucket "portfolio": fotos e vídeos. Leitura pública, envio só logado.
-- =====================================================================

create table if not exists public.portfolio (
  id         text primary key default 'principal',
  dados      jsonb not null default '{}'::jsonb,
  publicado  boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.portfolio enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.portfolio to authenticated, service_role;
grant select on public.portfolio to anon;

drop policy if exists painel_tudo on public.portfolio;
create policy painel_tudo on public.portfolio
  for all to authenticated using (true) with check (true);

drop policy if exists publico_ler on public.portfolio;
create policy publico_ler on public.portfolio
  for select to anon using (publicado = true);

-- Arquivos (até 50 MB cada: o limite do plano grátis)
insert into storage.buckets (id, name, public, file_size_limit)
values ('portfolio', 'portfolio', true, 52428800)
on conflict (id) do update set public = true;

drop policy if exists "portfolio envio" on storage.objects;
create policy "portfolio envio" on storage.objects
  for insert to authenticated with check (bucket_id = 'portfolio');

drop policy if exists "portfolio trocar" on storage.objects;
create policy "portfolio trocar" on storage.objects
  for update to authenticated using (bucket_id = 'portfolio');

drop policy if exists "portfolio apagar" on storage.objects;
create policy "portfolio apagar" on storage.objects
  for delete to authenticated using (bucket_id = 'portfolio');
