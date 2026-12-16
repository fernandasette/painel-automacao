-- =====================================================================
-- 02_freio.sql
-- O FREIO DE ENVIO ("balde de fichas"). Rode DEPOIS do 01_tabelas.sql.
--
-- !!! AVISO IMPORTANTE !!!
-- Sem estas duas funções, o freio FALHA FECHADO: nenhuma DM por comentário
-- sai (tudo vai pra fila e a fila nunca anda). É o passo que não pode faltar.
-- =====================================================================

-- ---------------------------------------------------------------------
-- take_send_slot: tenta pegar UMA ficha de envio.
-- Retorna true = pode enviar agora. false = segura (vai pra fila).
-- Usa SELECT ... FOR UPDATE pra duas chamadas ao mesmo tempo não
-- pegarem a mesma ficha.
-- ---------------------------------------------------------------------
create or replace function public.take_send_slot(p_key text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  b      public.ig_send_budget%rowtype;
  agora  timestamptz := now();
begin
  select * into b from public.ig_send_budget where id = p_key for update;
  if not found then
    return false;  -- sem linha de contador = não envia (falha fechado)
  end if;

  -- Disjuntor ligado? Não envia.
  if b.paused_until is not null and b.paused_until > agora then
    return false;
  end if;

  -- Zera as janelas que já viraram (novo minuto, nova hora, novo dia)
  if date_trunc('minute', agora) > b.min_start then
    b.min_count := 0; b.min_start := date_trunc('minute', agora);
  end if;
  if date_trunc('hour', agora) > b.hour_start then
    b.hour_count := 0; b.hour_start := date_trunc('hour', agora);
  end if;
  if date_trunc('day', agora) > b.day_start then
    b.day_count := 0; b.day_start := date_trunc('day', agora);
  end if;

  -- Bateu algum teto? Segura.
  if b.min_count >= b.cap_minute or b.hour_count >= b.cap_hour or b.day_count >= b.cap_day then
    update public.ig_send_budget set
      min_count = b.min_count, hour_count = b.hour_count, day_count = b.day_count,
      min_start = b.min_start, hour_start = b.hour_start, day_start = b.day_start,
      updated_at = agora
    where id = p_key;
    return false;
  end if;

  -- Pega a ficha
  update public.ig_send_budget set
    min_count = b.min_count + 1, hour_count = b.hour_count + 1, day_count = b.day_count + 1,
    min_start = b.min_start, hour_start = b.hour_start, day_start = b.day_start,
    updated_at = agora
  where id = p_key;
  return true;
end;
$$;

-- ---------------------------------------------------------------------
-- record_send_result: registra o resultado de um envio (alimenta o disjuntor).
--   p_ok   = deu certo?
--   p_hard = foi falha "dura" (bloqueio, limite, "action is blocked")?
-- 3 falhas duras seguidas  -> pausa 6 horas.
-- 10 falhas comuns seguidas -> pausa 1 hora.
-- ---------------------------------------------------------------------
create or replace function public.record_send_result(p_key text, p_ok boolean, p_hard boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  b public.ig_send_budget%rowtype;
begin
  select * into b from public.ig_send_budget where id = p_key for update;
  if not found then return; end if;

  if p_ok then
    update public.ig_send_budget set err_streak = 0, soft_streak = 0, updated_at = now() where id = p_key;
    return;
  end if;

  if p_hard then
    b.err_streak := b.err_streak + 1;
    update public.ig_send_budget set
      err_streak = b.err_streak,
      paused_until = case when b.err_streak >= 3 then now() + interval '6 hours' else paused_until end,
      updated_at = now()
    where id = p_key;
  else
    b.soft_streak := b.soft_streak + 1;
    update public.ig_send_budget set
      soft_streak = b.soft_streak,
      paused_until = case when b.soft_streak >= 10 then now() + interval '1 hour' else paused_until end,
      updated_at = now()
    where id = p_key;
  end if;
end;
$$;

-- Só as Edge Functions (service_role) podem chamar o freio.
revoke all on function public.take_send_slot(text) from public, anon, authenticated;
revoke all on function public.record_send_result(text, boolean, boolean) from public, anon, authenticated;
grant execute on function public.take_send_slot(text) to service_role;
grant execute on function public.record_send_result(text, boolean, boolean) to service_role;
