-- =====================================================================
-- 11: guarda na nuvem o que antes ficava só no navegador
-- (publis, banco de ideias e roteiros), pra aparecer igual no
-- computador e no celular. Cada item é um bloco JSON por chave.
-- Rode uma vez no SQL Editor do Supabase.
-- =====================================================================
create table if not exists public.painel_dados (
  chave text primary key,
  valor jsonb,
  em bigint not null default 0,          -- quando foi mudado (ms), pra saber qual é o mais novo
  atualizado_em timestamptz not null default now()
);

alter table public.painel_dados enable row level security;
grant usage on schema public to authenticated;
revoke all on public.painel_dados from anon;
grant select, insert, update, delete on public.painel_dados to authenticated, service_role;

drop policy if exists painel_tudo on public.painel_dados;
create policy painel_tudo on public.painel_dados
  for all to authenticated using (true) with check (true);
