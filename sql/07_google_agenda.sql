-- =====================================================================
-- 07_google_agenda.sql
-- Guarda a conexão com a Google Agenda (aba Planner > Calendário).
-- Rode uma vez no SQL Editor do Supabase.
--
-- A tabela fica TRANCADA: só a função google-agenda (service_role) lê e
-- grava. O painel nunca vê o token do Google, só pergunta "está conectado?"
-- pra própria função.
-- =====================================================================

create table if not exists public.google_conexao (
  id             text primary key,          -- 'main'
  email          text,
  refresh_token  text not null,
  access_token   text,
  expira_em      timestamptz,
  atualizado_em  timestamptz not null default now()
);

alter table public.google_conexao enable row level security;
-- sem política nenhuma = ninguém de fora acessa
revoke all on public.google_conexao from anon, authenticated;
grant select, insert, update, delete on public.google_conexao to service_role;
