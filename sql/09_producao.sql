-- =====================================================================
-- 09_producao.sql
-- Quadro de produção (página Planejar > Produção): cada conteúdo
-- orgânico, da ideia até o post. As publis continuam na página Publis
-- e só aparecem no quadro.
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
-- Precisa do 08_tarefas.sql antes (as tarefas podem ser de um conteúdo).
-- =====================================================================

create table if not exists public.conteudos (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (char_length(titulo) between 1 and 300),
  formato        text not null default 'Reels',
  etapa          text not null default 'ideia' check (etapa in ('ideia', 'roteiro', 'gravar', 'editar', 'pronto', 'postado')),
  data_gravar    date,
  hora_gravar    text check (hora_gravar is null or hora_gravar ~ '^\d{2}:\d{2}$'),
  data_postar    date,
  hora_postar    text check (hora_postar is null or hora_postar ~ '^\d{2}:\d{2}$'),
  legenda        text not null default '',
  hashtags       text not null default '',
  notas          text not null default '',
  roteiro_id     text,
  roteiro_titulo text,
  evento_gravar  jsonb,   -- compromisso criado na Google Agenda: { id, agenda }
  evento_postar  jsonb,
  ordem          double precision not null default 0,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);

create index if not exists conteudos_etapa_idx on public.conteudos (etapa, ordem);

alter table public.conteudos enable row level security;
grant usage on schema public to authenticated;
revoke all on public.conteudos from anon;
grant select, insert, update, delete on public.conteudos to authenticated, service_role;

drop policy if exists painel_tudo on public.conteudos;
create policy painel_tudo on public.conteudos
  for all to authenticated using (true) with check (true);

-- tarefas agora também podem ser de um conteúdo do quadro
alter table public.tarefas drop constraint if exists tarefas_ligado_tipo_check;
alter table public.tarefas add constraint tarefas_ligado_tipo_check
  check (ligado_tipo is null or ligado_tipo in ('evento', 'publi', 'conteudo'));
