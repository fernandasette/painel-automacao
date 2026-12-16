-- =====================================================================
-- 01_tabelas.sql
-- Cria todas as tabelas do sistema de automação de DM do Instagram.
-- Rode este arquivo PRIMEIRO no SQL Editor do Supabase.
-- Pode rodar de novo sem medo: tudo usa "if not exists".
-- =====================================================================

create extension if not exists pgcrypto;  -- gera ids (gen_random_uuid)

-- ---------------------------------------------------------------------
-- AUTOMAÇÕES: cada linha é um "gatilho + conversa".
-- A conversa inteira (incluindo a Mensagem 1) mora no campo "flow".
-- ---------------------------------------------------------------------
create table if not exists public.ig_automations (
  id                    uuid primary key default gen_random_uuid(),
  nome                  text not null default 'Nova automação',
  keyword               text not null default '',          -- palavras separadas por vírgula
  match_any             boolean not null default false,     -- qualquer comentário dispara
  active                boolean not null default true,
  media_ids             text[] not null default '{}',       -- posts escolhidos (vazio = todos)
  public_reply          text not null default '',           -- resposta pública no comentário
  public_reply_variants text[] not null default '{}',       -- variações A/B da resposta pública
  flow                  jsonb not null default '{"steps":[]}'::jsonb,  -- a conversa (seção 7 do prompt)
  asset_ids             text[] not null default '{}',
  trigger_type          text not null default 'comment'
                        check (trigger_type in ('comment','story_reply','dm')),
  bio_mode              boolean not null default false,     -- só responde no comentário, sem DM
  pending_next          boolean not null default false,     -- "armada": espera o próximo post
  pending_caption       text,                               -- palavra que a legenda precisa ter
  pending_since         timestamptz,                        -- quando foi armada
  pending_until         timestamptz,                        -- validade da espera
  pending_expired_at    timestamptz,                        -- se venceu sem post (aviso no painel)
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- LEADS: cada pessoa que interagiu.
-- ---------------------------------------------------------------------
create table if not exists public.ig_leads (
  ig_user_id      text primary key,
  username        text,
  nome            text,
  last_source     text,          -- comment / dm / story_reply
  last_keyword    text,
  automation_id   uuid,
  flow_step       text,          -- em que passo da conversa a pessoa está
  link_sent       boolean not null default false,
  expecting       jsonb,         -- quando um passo pediu um dado (email, telefone)
  tags            text[] not null default '{}',
  email           text,
  telefone        text,
  extra           jsonb not null default '{}'::jsonb,   -- campos livres
  follow_taps     int not null default 0,               -- toques no "Já segui" (máx 5)
  last_dm_at      timestamptz,                          -- último envio pra essa pessoa (respiro)
  manual_at       timestamptz,                          -- última resposta MANUAL da dona da conta
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ENTREGAS: log de tudo que aconteceu (é daqui que saem os números e o histórico).
--   canal:  private_reply / dm / comentario
--   tipo:   gatilho (alguém comentou e casou) / flow / link / text / toque / recado / bio
--   status: ok / erro / na_fila / ignorado
--   passo:  'inicio' quando é a Mensagem 1
-- ---------------------------------------------------------------------
create table if not exists public.ig_deliveries (
  id             bigserial primary key,
  ig_user_id     text,
  username       text,
  automation_id  uuid,
  canal          text,
  tipo           text,
  status         text,
  motivo         text,
  passo          text,
  media_id       text,
  comment_id     text,
  ts             timestamptz not null default now()
);
create index if not exists ig_deliveries_auto_ts on public.ig_deliveries (automation_id, ts desc);
create index if not exists ig_deliveries_user_auto on public.ig_deliveries (ig_user_id, automation_id, ts desc);

-- ---------------------------------------------------------------------
-- FILA DE ENVIO: DMs seguradas pelo freio (saem pelo ig-scheduler).
-- ---------------------------------------------------------------------
create table if not exists public.ig_send_queue (
  id             bigserial primary key,
  comment_id     text unique not null,
  automation_id  uuid,
  ig_user_id     text,
  username       text,
  media_id       text,
  status         text not null default 'pendente',  -- pendente / enviado / erro / expirado
  tentativas     int not null default 0,
  created_at     timestamptz not null default now(),
  sent_at        timestamptz,
  last_error     text
);
create index if not exists ig_send_queue_status on public.ig_send_queue (status, created_at);

-- ---------------------------------------------------------------------
-- CONTADOR DO FREIO (uma linha só por "tipo de envio").
-- SEM ESSA TABELA o freio não tem onde contar e NENHUMA DM por comentário sai.
-- ---------------------------------------------------------------------
create table if not exists public.ig_send_budget (
  id               text primary key,
  min_count        int not null default 0,
  hour_count       int not null default 0,
  day_count        int not null default 0,
  min_start        timestamptz not null default date_trunc('minute', now()),
  hour_start       timestamptz not null default date_trunc('hour', now()),
  day_start        timestamptz not null default date_trunc('day', now()),
  err_streak       int not null default 0,     -- falhas DURAS seguidas (bloqueio)
  soft_streak      int not null default 0,     -- falhas comuns seguidas
  cap_minute       int not null default 6,     -- tetos conservadores, bem abaixo do Instagram
  cap_hour         int not null default 60,
  cap_day          int not null default 180,
  paused_until     timestamptz,                -- disjuntor: pausa os envios até aqui
  last_hard_error  text,
  updated_at       timestamptz not null default now()
);

-- Linha inicial (seed) com os tetos padrão
insert into public.ig_send_budget (id) values ('private_reply')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- PASSOS COM ATRASO (ex: "manda a mensagem 3 depois de 1 hora").
-- ---------------------------------------------------------------------
create table if not exists public.ig_scheduled (
  id             bigserial primary key,
  ig_user_id     text not null,
  automation_id  uuid,
  step_id        text not null,
  send_at        timestamptz not null,
  sent           boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists ig_scheduled_due on public.ig_scheduled (sent, send_at);

-- ---------------------------------------------------------------------
-- ARQUIVOS (biblioteca: PDF, áudio, foto, vídeo).
-- ---------------------------------------------------------------------
create table if not exists public.ig_assets (
  id             uuid primary key default gen_random_uuid(),
  nome           text not null,
  tipo           text not null check (tipo in ('image','audio','video','file')),
  public_url     text not null,
  attachment_id  text,        -- cache do Instagram
  size_bytes     bigint,
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- EVENTOS JÁ PROCESSADOS (o Meta entrega o mesmo evento mais de uma vez).
-- ---------------------------------------------------------------------
create table if not exists public.ig_events_seen (
  id          text primary key,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- STATUS DO TOKEN. A coluna "token" guarda o token ATUAL (renovado sozinho)
-- e NUNCA é lida pelo painel (ver 03_rls.sql).
-- ---------------------------------------------------------------------
create table if not exists public.ig_token_status (
  id                 text primary key,     -- 'main'
  token              text,
  expires_at         timestamptz,
  last_ok            boolean,
  last_error         text,
  last_refreshed_at  timestamptz,
  updated_at         timestamptz not null default now()
);
insert into public.ig_token_status (id) values ('main') on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- MENSAGENS QUE O PRÓPRIO SISTEMA ENVIOU (pra distinguir de resposta manual).
-- ---------------------------------------------------------------------
create table if not exists public.ig_bot_sends (
  mid         text primary key,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- STATUS GERAL (avisos pro painel: trava da assinatura, bloqueios).
-- ---------------------------------------------------------------------
create table if not exists public.ig_status (
  id          text primary key,
  valor       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
