-- Tops de cada classe: a lista de quem são e a build de cada um, relida toda semana.
--
-- O cron chama /api/tops/collect (Vercel) com poucos personagens por vez; a função lê o
-- armory oficial e devolve a build por tops_save, protegida pelo segredo do push.
-- Usa o que já está configurado: push_config (secret e app_url) e PUSH_SECRET na Vercel.
--
-- Depois de rodar esta, rode a lista (20261202010000_tops_lista.sql). A primeira coleta
-- leva cerca de um dia. Para acompanhar:
--   select count(*) filter (where build is not null) as coletados, count(*) as total from public.class_tops;
-- Pode rodar mais de uma vez.

create table if not exists public.class_tops (
  id           bigint generated always as identity primary key,
  region       text not null check (region in ('nae', 'naw', 'eu', 'la', 'as')),
  server_id    integer not null,
  aion_id      text not null,
  class_name   text not null,
  name         text not null,
  -- Preenchidos na coleta:
  server_name  text,
  faction      text check (faction in ('elyos', 'asmodian')),
  level        integer,
  item_level   integer,
  combat_power integer,
  portrait_url text,
  build        jsonb,
  synced_at    timestamptz,
  tried_at     timestamptz,
  unique (region, server_id, aion_id)
);

create index if not exists class_tops_class_idx on public.class_tops (class_name, item_level desc);

alter table public.class_tops enable row level security;

drop policy if exists "class_tops: autenticados podem ler" on public.class_tops;
create policy "class_tops: autenticados podem ler"
  on public.class_tops for select to authenticated
  using (true);

-- Gravar só pela lista (SQL Editor) e por tops_save.
revoke all on public.class_tops from anon, authenticated;
grant select on public.class_tops to authenticated;


-- Pede à Vercel a build dos próximos da fila: quem nunca foi lido, depois os lidos há mais
-- de 7 dias. Quem falhou espera 6 horas para tentar de novo.
create or replace function public.tops_tick()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.push_config;
  batch jsonb;
begin
  select * into c from public.push_config where id;
  if c.app_url is null then
    return 0;
  end if;

  with due as (
    select t.id
      from public.class_tops t
     where coalesce(t.synced_at, '-infinity') < now() - interval '7 days'
       and coalesce(t.tried_at, '-infinity') < now() - interval '6 hours'
     order by t.tried_at nulls first, t.id
     limit 2
     for update skip locked
  ), marked as (
    update public.class_tops t set tried_at = now()
      from due where t.id = due.id
    returning t.region, t.server_id, t.aion_id
  )
  select jsonb_agg(jsonb_build_object('region', region, 'serverId', server_id, 'id', aion_id))
    into batch from marked;
  if batch is null then
    return 0;
  end if;

  perform net.http_post(
    url := c.app_url || '/api/tops/collect',
    body := jsonb_build_object('characters', batch),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
    timeout_milliseconds := 60000
  );
  return jsonb_array_length(batch);
end;
$$;

-- Grava a build lida pela Vercel. Só atualiza quem já está na lista.
create or replace function public.tops_save(p_secret text, p_character jsonb, p_build jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_secret is null or p_secret is distinct from (select secret from public.push_config where id) then
    raise exception 'Não autorizado.' using errcode = 'P0001';
  end if;
  update public.class_tops t
     set name         = p_character ->> 'name',
         server_name  = p_character ->> 'serverName',
         faction      = p_character ->> 'faction',
         level        = (p_character ->> 'level')::integer,
         item_level   = (p_character ->> 'itemLevel')::integer,
         combat_power = (p_character ->> 'combatPower')::integer,
         portrait_url = p_character ->> 'portraitUrl',
         build        = p_build,
         synced_at    = now()
   where t.region = p_character ->> 'region'
     and t.server_id = (p_character ->> 'serverId')::integer
     and t.aion_id = p_character ->> 'id';
  return found;
end;
$$;

revoke execute on function public.tops_tick() from public, anon, authenticated;
revoke execute on function public.tops_save(text, jsonb, jsonb) from public;
grant execute on function public.tops_save(text, jsonb, jsonb) to anon, authenticated;

select cron.schedule('abyssraider-tops', '*/5 * * * *', 'select public.tops_tick()');
