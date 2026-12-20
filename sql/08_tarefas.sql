-- =====================================================================
-- 08_tarefas.sql
-- Tarefas (página Planejar > Tarefas): o que fazer antes de cada
-- compromisso da agenda, de cada publi, ou tarefas soltas.
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
--
-- - "tarefas": uma linha por tarefa.
-- - "tarefa_modelos": as listas prontas (ex.: "Publi (gravação)").
-- - Só quem está logado no painel lê e edita. O público não vê nada.
-- =====================================================================

create table if not exists public.tarefas (
  id             uuid primary key default gen_random_uuid(),
  titulo         text not null check (char_length(titulo) between 1 and 300),
  feito          boolean not null default false,
  feito_em       timestamptz,
  prazo          date,
  hora           text check (hora is null or hora ~ '^\d{2}:\d{2}$'),
  ligado_tipo    text check (ligado_tipo is null or ligado_tipo in ('evento', 'publi')),
  ligado_id      text,
  ligado_titulo  text,
  ligado_quando  timestamptz,
  ligado_cor     text,
  lembrete       jsonb,          -- lembrete criado na Google Agenda: { id, agenda }
  ordem          integer not null default 0,
  criado_em      timestamptz not null default now()
);

create index if not exists tarefas_prazo_idx on public.tarefas (feito, prazo);
create index if not exists tarefas_ligado_idx on public.tarefas (ligado_tipo, ligado_id);

create table if not exists public.tarefa_modelos (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (char_length(nome) between 1 and 80),
  categoria  text not null default '',   -- nome da agenda que sugere este modelo (ex.: Publicidade)
  itens      jsonb not null default '[]'::jsonb,  -- [{ "t": "Escrever o roteiro", "dias": 2 }]
  ordem      integer not null default 0
);

alter table public.tarefas enable row level security;
alter table public.tarefa_modelos enable row level security;

grant usage on schema public to authenticated;
revoke all on public.tarefas, public.tarefa_modelos from anon;
grant select, insert, update, delete on public.tarefas, public.tarefa_modelos to authenticated, service_role;

drop policy if exists painel_tudo on public.tarefas;
create policy painel_tudo on public.tarefas
  for all to authenticated using (true) with check (true);

drop policy if exists painel_tudo on public.tarefa_modelos;
create policy painel_tudo on public.tarefa_modelos
  for all to authenticated using (true) with check (true);
