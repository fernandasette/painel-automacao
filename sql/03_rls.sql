-- =====================================================================
-- 03_rls.sql
-- Regras de acesso (RLS). Rode DEPOIS do 02_freio.sql.
--
-- - O público anônimo NÃO lê nem escreve nada.
-- - A pessoa logada no painel (authenticated) lê e edita o necessário.
-- - As Edge Functions usam a chave service_role, que ignora o RLS.
-- =====================================================================

-- Liga o RLS em TODAS as tabelas
alter table public.ig_automations  enable row level security;
alter table public.ig_leads        enable row level security;
alter table public.ig_deliveries   enable row level security;
alter table public.ig_send_queue   enable row level security;
alter table public.ig_send_budget  enable row level security;
alter table public.ig_scheduled    enable row level security;
alter table public.ig_assets       enable row level security;
alter table public.ig_events_seen  enable row level security;
alter table public.ig_token_status enable row level security;
alter table public.ig_bot_sends    enable row level security;
alter table public.ig_status       enable row level security;

-- Tira qualquer acesso do anônimo
revoke all on all tables in schema public from anon;

-- PERMISSÕES DAS TABELAS (projetos novos do Supabase NÃO dão isso sozinhos).
-- Sem estas linhas, as funções e o painel recebem "permission denied" e nada é gravado.
grant usage on schema public to authenticated, service_role;
-- As funções na nuvem (service_role) leem e gravam tudo:
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role, authenticated;
-- O painel logado (authenticated): edita automações, leads, arquivos e agendados...
grant select, insert, update, delete on public.ig_automations, public.ig_leads, public.ig_assets, public.ig_scheduled to authenticated;
-- ...e só LÊ o histórico, a fila, o freio e os avisos.
grant select on public.ig_deliveries, public.ig_send_queue, public.ig_send_budget, public.ig_status to authenticated;

-- Helper: cria uma política "tudo pra quem está logado" (apaga a antiga se existir)
do $$
declare t text;
begin
  foreach t in array array['ig_automations','ig_leads','ig_assets','ig_scheduled'] loop
    execute format('drop policy if exists painel_tudo on public.%I', t);
    execute format('create policy painel_tudo on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;

  -- Só leitura pelo painel
  foreach t in array array['ig_deliveries','ig_send_queue','ig_send_budget','ig_status','ig_token_status'] loop
    execute format('drop policy if exists painel_ler on public.%I', t);
    execute format('create policy painel_ler on public.%I for select to authenticated using (true)', t);
  end loop;
end $$;

-- ig_events_seen e ig_bot_sends: sem política nenhuma = só as funções (service_role) acessam.

-- O TOKEN nunca é lido pelo painel: só libera as colunas de status.
revoke all on public.ig_token_status from authenticated;
grant select (id, expires_at, last_ok, last_error, last_refreshed_at, updated_at)
  on public.ig_token_status to authenticated;

-- ---------------------------------------------------------------------
-- Armazenamento dos arquivos (PDF, áudio, foto, vídeo) no Supabase Storage.
-- O bucket é público pra LEITURA (o Instagram precisa baixar o arquivo pela URL),
-- mas só quem está logado envia ou apaga.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('ig-assets', 'ig-assets', true)
on conflict (id) do nothing;

drop policy if exists "ig-assets envio" on storage.objects;
create policy "ig-assets envio" on storage.objects
  for insert to authenticated with check (bucket_id = 'ig-assets');

drop policy if exists "ig-assets apagar" on storage.objects;
create policy "ig-assets apagar" on storage.objects
  for delete to authenticated using (bucket_id = 'ig-assets');
