-- =====================================================================
-- 10_tiktok.sql
-- Conexão com o TikTok (página Medir > TikTok).
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
--
-- As duas tabelas ficam TRANCADAS: só a função tiktok (service_role) lê e
-- grava. O painel nunca vê o token, só pede os números pra própria função.
-- =====================================================================

create table if not exists public.tiktok_conexao (
  id                 text primary key,          -- 'main'
  open_id            text,
  nome               text,
  refresh_token      text not null,
  access_token       text,
  expira_em          timestamptz,
  refresh_expira_em  timestamptz,
  atualizado_em      timestamptz not null default now()
);

-- o TikTok só informa os números de HOJE: guardamos um por dia pra ver a evolução
create table if not exists public.tiktok_historico (
  dia         date primary key,
  seguidores  bigint not null,
  curtidas    bigint not null default 0,
  videos      integer not null default 0
);

alter table public.tiktok_conexao enable row level security;
alter table public.tiktok_historico enable row level security;
-- sem política nenhuma = ninguém de fora acessa
revoke all on public.tiktok_conexao, public.tiktok_historico from anon, authenticated;
grant select, insert, update, delete on public.tiktok_conexao, public.tiktok_historico to service_role;
