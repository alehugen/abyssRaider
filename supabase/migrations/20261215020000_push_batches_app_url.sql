-- Endereço do app num lugar só e push em lotes.
--
-- 1. push_send usava push_config.app_url ou, sem ele, o de patch_notes_feed; tops_tick só o
--    primeiro. Com só o feed configurado, push e patch notes funcionavam e os tops nunca
--    coletavam, sem aviso nenhum. Agora os dois usam app_base_url().
-- 2. /api/push/send recusa mais de 1000 aparelhos por chamada (limite de tempo da função).
--    O aviso de patch notes manda todos os inscritos de uma vez: a partir de 1001, ninguém
--    recebia. push_send agora manda em lotes de 500.

-- Nunca o app_url dos avisos das parties: qualquer líder grava esse campo.
create or replace function public.app_base_url()
returns text
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select c.app_url from public.push_config c where c.id),
    (select f.app_url from public.patch_notes_feed f where f.id)
  );
$$;

revoke execute on function public.app_base_url() from public, anon, authenticated;


create or replace function public.push_send(p_subs jsonb, p_event jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.push_config;
  base text := public.app_base_url();
  batch jsonb;
begin
  if p_subs is null or jsonb_array_length(p_subs) = 0 or base is null then
    return;
  end if;
  select * into c from public.push_config where id;
  if not found then
    return;
  end if;
  for batch in
    select jsonb_agg(s.sub order by s.n)
      from jsonb_array_elements(p_subs) with ordinality s(sub, n)
     group by (s.n - 1) / 500
  loop
    perform net.http_post(
      url := base || '/api/push/send',
      body := jsonb_build_object('subscriptions', batch, 'event', p_event),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
      timeout_milliseconds := 30000
    );
  end loop;
end;
$$;

revoke execute on function public.push_send(jsonb, jsonb) from public, anon, authenticated;


create or replace function public.tops_tick()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.push_config;
  base text := public.app_base_url();
  batch jsonb;
  ranking jsonb;
begin
  select * into c from public.push_config where id;
  if not found or base is null then
    return 0;
  end if;

  with due as (
    select t.id
      from public.class_tops t
     where coalesce(t.synced_at, '-infinity') < now() - interval '7 days'
       and coalesce(t.tried_at, '-infinity') < now() - interval '6 hours'
     -- Primeiro as classes e regiões de quem usa o app.
     order by exists (
                select 1 from public.characters ch where ch.region = t.region and ch.class_name = t.class_name
              ) desc,
              t.tried_at nulls first, t.id
     limit 2
     for update of t skip locked
  ), marked as (
    update public.class_tops t set tried_at = now()
      from due where t.id = due.id
    returning t.region, t.server_id, t.aion_id
  )
  select jsonb_agg(jsonb_build_object('region', m.region, 'serverId', m.server_id, 'id', m.aion_id))
    into batch from marked m;

  with due as (
    select g.region, g.class_name
      from public.class_top_groups g
     where coalesce(g.listed_at, '-infinity') < now() - interval '7 days'
       and coalesce(g.tried_at, '-infinity') < now() - interval '6 hours'
     order by g.tried_at nulls first, g.region, g.class_name
     limit 1
     for update of g skip locked
  ), marked as (
    update public.class_top_groups g set tried_at = now()
      from due where g.region = due.region and g.class_name = due.class_name
    returning g.region, g.class_name
  )
  select jsonb_build_object('region', m.region, 'className', m.class_name) into ranking from marked m;

  if batch is not null then
    perform net.http_post(
      url := base || '/api/tops/collect',
      body := jsonb_build_object('characters', batch),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
      timeout_milliseconds := 60000
    );
  end if;
  if ranking is not null then
    perform net.http_post(
      url := base || '/api/tops/collect',
      body := jsonb_build_object('ranking', ranking),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
      timeout_milliseconds := 60000
    );
  end if;
  return coalesce(jsonb_array_length(batch), 0) + (ranking is not null)::integer;
end;
$$;

revoke execute on function public.tops_tick() from public, anon, authenticated;
