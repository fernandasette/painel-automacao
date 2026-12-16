-- =====================================================================
-- 04_agendamento.sql
-- Os "robôs" agendados (pg_cron). Rode DEPOIS de publicar as Edge Functions.
--
-- ANTES DE RODAR, troque:
--   SEU_PROJETO     -> o código do seu projeto (está na URL: https://SEU_PROJETO.supabase.co)
--   SEU_SCHED_SECRET -> a MESMA senha que você colocou no segredo SCHED_SECRET das funções
-- =====================================================================

-- pg_cron = o relógio. pg_net = deixa o Postgres chamar uma URL (a Edge Function).
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Se já existirem, remove pra recriar sem duplicar
do $$
begin
  perform cron.unschedule(jobname) from cron.job
  where jobname in ('ig-scheduler','ig-token-refresh','ig-limpeza');
end $$;

-- 1) O carteiro: a cada 1 minuto esvazia a fila e manda os passos com atraso.
select cron.schedule(
  'ig-scheduler',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'https://SEU_PROJETO.supabase.co/functions/v1/ig-scheduler',
    headers := jsonb_build_object('Content-Type','application/json','x-sched-key','SEU_SCHED_SECRET'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);

-- 2) Renovação do token: toda segunda-feira às 9h (UTC).
select cron.schedule(
  'ig-token-refresh',
  '0 9 * * 1',
  $$
  select net.http_post(
    url     := 'https://SEU_PROJETO.supabase.co/functions/v1/ig-token-refresh',
    headers := jsonb_build_object('Content-Type','application/json','x-sched-key','SEU_SCHED_SECRET'),
    body    := '{}'::jsonb
  );
  $$
);

-- 3) Faxina diária (o plano grátis tem limite de espaço; se estourar, a automação para).
select cron.schedule(
  'ig-limpeza',
  '30 3 * * *',
  $$
  delete from public.ig_events_seen where created_at < now() - interval '3 days';
  delete from public.ig_bot_sends   where created_at < now() - interval '3 days';
  delete from public.ig_deliveries  where ts < now() - interval '120 days';
  delete from public.ig_scheduled   where sent and created_at < now() - interval '30 days';
  delete from public.ig_send_queue  where status <> 'pendente' and created_at < now() - interval '30 days';
  -- Política de Privacidade: contato sem interação há 12 meses é apagado
  delete from public.ig_leads       where updated_at < now() - interval '12 months';
  $$
);

-- Pra conferir se ficou agendado:
-- select jobname, schedule, active from cron.job;
-- Pra ver as últimas execuções:
-- select * from cron.job_run_details order by start_time desc limit 20;
