-- Tops de cada classe: quem são e a build de cada um, renovados sozinhos a cada 7 dias.
--
-- O cron chama /api/tops/collect (Vercel) com pouca coisa por vez. A função lê o ranking de um
-- grupo (classe + região) no MetaBot.GG ou a build de dois jogadores no armory oficial, e
-- devolve por tops_list e tops_save, protegidas pelo segredo do push.
-- Usa o que já está configurado: push_config (secret e app_url) e PUSH_SECRET na Vercel.
--
-- Num banco novo os nomes chegam em cerca de 1 h 30 e as builds, ao longo do dia. Para acompanhar:
--   select count(names) as coletados, count(*) as total from public.class_tops;
--   select count(listed_at) as renovados, count(*) as total from public.class_top_groups;


-- 1. Jogadores e grupos -----------------------------------------------------------------------

create table public.class_tops (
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
  -- Nomes do jogo (peças, skills, linhas) nos três idiomas do app.
  names        jsonb,
  -- Última vez no ranking.
  listed_at    timestamptz not null default now(),
  unique (region, server_id, aion_id)
);

create index class_tops_class_idx on public.class_tops (class_name, item_level desc);

alter table public.class_tops enable row level security;

create policy "class_tops: autenticados podem ler"
  on public.class_tops for select to authenticated
  using (true);

-- Gravar só por tops_list e tops_save.
revoke all on public.class_tops from anon, authenticated;
grant select on public.class_tops to authenticated;

create table public.class_top_groups (
  region     text not null,
  class_name text not null,
  listed_at  timestamptz,
  tried_at   timestamptz,
  primary key (region, class_name)
);

insert into public.class_top_groups (region, class_name)
select r, c
  from unnest(array['la', 'nae', 'naw', 'eu', 'as']) r,
       unnest(array['Gladiator', 'Templar', 'Assassin', 'Ranger', 'Sorcerer', 'Spiritmaster', 'Cleric', 'Chanter']) c;

-- Só o banco usa: sem policies.
alter table public.class_top_groups enable row level security;
revoke all on public.class_top_groups from anon, authenticated;


-- 2. O que a Vercel grava ------------------------------------------------------------------

-- Lista nova de um grupo. Quem saiu do ranking há mais de 21 dias deixa a tabela.
create function public.tops_list(p_secret text, p_region text, p_class text, p_players jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  if p_secret is null or p_secret is distinct from (select secret from public.push_config where id) then
    raise exception 'Não autorizado.' using errcode = 'P0001';
  end if;
  update public.class_top_groups g set listed_at = now() where g.region = p_region and g.class_name = p_class;
  if not found then
    raise exception 'Grupo desconhecido.' using errcode = 'P0001';
  end if;

  insert into public.class_tops as t (region, server_id, aion_id, class_name, name)
  select distinct on (p ->> 'serverId', p ->> 'id')
         p_region, (p ->> 'serverId')::integer, p ->> 'id', p_class, p ->> 'name'
    from jsonb_array_elements(p_players) p
  on conflict (region, server_id, aion_id) do update
    set class_name = excluded.class_name, listed_at = now();
  get diagnostics n = row_count;

  delete from public.class_tops t
   where t.region = p_region and t.class_name = p_class and t.listed_at < now() - interval '21 days';
  return n;
end;
$$;

revoke execute on function public.tops_list(text, text, text, jsonb) from public;
grant execute on function public.tops_list(text, text, text, jsonb) to anon, authenticated;

-- Build de um jogador. Só atualiza quem já está na lista.
create function public.tops_save(p_secret text, p_character jsonb, p_build jsonb, p_names jsonb)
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
         names        = p_names,
         synced_at    = now()
   where t.region = p_character ->> 'region'
     and t.server_id = (p_character ->> 'serverId')::integer
     and t.aion_id = p_character ->> 'id';
  return found;
end;
$$;

revoke execute on function public.tops_save(text, jsonb, jsonb, jsonb) from public;
grant execute on function public.tops_save(text, jsonb, jsonb, jsonb) to anon, authenticated;


-- 3. Fila ------------------------------------------------------------------------------------

-- A cada 2 min: duas builds e um grupo da lista, se houver algo vencido (7 dias). Quem
-- falhou espera 6 horas. Sem nada vencido, não chama ninguém.
create function public.tops_tick()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.push_config;
  batch jsonb;
  ranking jsonb;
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
      url := c.app_url || '/api/tops/collect',
      body := jsonb_build_object('characters', batch),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
      timeout_milliseconds := 60000
    );
  end if;
  if ranking is not null then
    perform net.http_post(
      url := c.app_url || '/api/tops/collect',
      body := jsonb_build_object('ranking', ranking),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || c.secret),
      timeout_milliseconds := 60000
    );
  end if;
  return coalesce(jsonb_array_length(batch), 0) + (ranking is not null)::integer;
end;
$$;

revoke execute on function public.tops_tick() from public, anon, authenticated;

select cron.schedule('abyssraider-tops', '*/2 * * * *', 'select public.tops_tick()');
