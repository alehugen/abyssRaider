-- Logs da party viram só o link (questlog.gg, notMeter, shugo.gg...): o líder cola, o app abre o
-- site num modal e dá para avisar no Discord. Chefe, dificuldade, data, tempo, print e
-- participantes com DPS saem do formulário (e "Meus logs" sai do app).
--
-- Logs antigos ficam: os com link aparecem na lista (com o chefe, se tiverem); os só com print
-- somem da tela. As colunas e raid_log_entries ficam, sem uso novo.

alter table public.raid_logs
  alter column boss_id drop not null,
  alter column difficulty drop not null,
  alter column fought_at drop not null;

-- A lista agora é pela data do cadastro.
create index if not exists raid_logs_party_created_idx on public.raid_logs (party_id, created_at desc);

drop function if exists public.save_raid_log(uuid, uuid, text, text, timestamptz, integer, text, text, text, jsonb);


-- 1. Cadastrar o link (só o líder) ---------------------------------------------------------

create or replace function public.add_party_log(p_party_id uuid, p_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.parties;
  v_url text := btrim(coalesce(p_url, ''));
  v_id uuid;
begin
  select * into p from public.parties where id = p_party_id;
  if not found or auth.uid() is null or p.leader_id <> auth.uid() then
    raise exception 'Só o líder pode adicionar logs.' using errcode = 'P0001';
  end if;
  if v_url !~ '^https://[^\s/?#]+\.[^\s/?#]+([/?#]\S*)?$' or char_length(v_url) > 500 then
    raise exception 'O link precisa começar com https://.' using errcode = 'P0001';
  end if;

  -- Um lock por party: o limite diário e o link repetido não escapam em envios simultâneos.
  perform pg_advisory_xact_lock(hashtextextended('raid_logs:' || p.id::text, 0));
  if exists (select 1 from public.raid_logs where party_id = p.id and url = v_url) then
    raise exception 'Esse link já está nos logs da party.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.raid_logs where party_id = p.id and created_at > now() - interval '1 day') >= 40 then
    raise exception 'Limite de 40 logs por dia na party.' using errcode = 'P0001';
  end if;

  insert into public.raid_logs (party_id, party_name, url, created_by)
  values (p.id, p.name, v_url, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.add_party_log(uuid, text) from public, anon;
grant execute on function public.add_party_log(uuid, text) to authenticated;


-- 2. Avisar no Discord -------------------------------------------------------------------
-- Sem participantes no log: marca os membros aceitos da party, na formação da tela.
-- p_groups: [["<character_id>", ...], [...]] (os personagens dos membros, por grupo).

drop function if exists public.announce_raid_log(uuid, jsonb, text);

create or replace function public.announce_raid_log(p_log_id uuid, p_groups jsonb default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  l record;
  host text;
  tool text;
  fields jsonb;
  mentions text;
  mention_count integer;
  sender text;
begin
  select rl.id, rl.party_id, rl.party_name, rl.difficulty, coalesce(rl.fought_at, rl.created_at) as at,
         rl.url, rl.note, rl.created_by, b.name as boss, pa.leader_id
    into l
    from public.raid_logs rl
    left join public.sanctuary_bosses b on b.id = rl.boss_id
    left join public.parties pa on pa.id = rl.party_id
   where rl.id = p_log_id;
  if not found or l.party_id is null or auth.uid() is null
     or (auth.uid() <> l.created_by and auth.uid() is distinct from l.leader_id) then
    raise exception 'Só quem enviou o log ou o líder pode avisar no Discord.' using errcode = 'P0001';
  end if;
  if l.url is null then
    raise exception 'Esse log não tem link.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.party_notifications where party_id = l.party_id) then
    raise exception 'O líder ainda não configurou os avisos no Discord desta party.' using errcode = 'P0001';
  end if;

  if p_groups is not null then
    -- Forma: até 4 grupos de até 5 personagens, cada um uma vez.
    if jsonb_typeof(p_groups) <> 'array' or jsonb_array_length(p_groups) > 4
       or exists (select 1 from jsonb_array_elements(p_groups) g(ids)
                   where jsonb_typeof(g.ids) <> 'array' or jsonb_array_length(g.ids) > 5)
       or exists (select 1 from jsonb_array_elements(p_groups) g(ids), jsonb_array_elements(g.ids) c(id)
                   where jsonb_typeof(c.id) <> 'string')
       or exists (select 1 from jsonb_array_elements(p_groups) g(ids), jsonb_array_elements_text(g.ids) c(id)
                   group by c.id having count(*) > 1) then
      raise exception 'A formação enviada é inválida. Recarregue a página e avise de novo.' using errcode = 'P0001';
    end if;
  end if;

  update public.raid_logs set discord_sent_at = now()
   where id = p_log_id and (discord_sent_at is null or discord_sent_at < now() - interval '2 minutes');
  if not found then
    raise exception 'Esse log acabou de ser avisado no Discord. Espere uns minutos para avisar de novo.' using errcode = 'P0001';
  end if;

  host := lower(substring(l.url from '^https://([^/:?#]+)'));
  tool := case
            when host = 'questlog.gg' or host like '%.questlog.gg' then 'questlog.gg'
            when host = 'shugo.gg' or host like '%.shugo.gg' then 'shugo.gg'
            when host = 'notmeter.com' or host like '%.notmeter.com' then 'notMeter'
          end;

  -- Um campo por grupo, na ordem da tela; membro fora da formação vai para "Outros".
  with members as (
    select m.character_id::text as id, c.name || ' (' || c.class_name || ')' as line
      from public.party_members m join public.characters c on c.id = m.character_id
     where m.party_id = l.party_id and m.status = 'accepted'
  ), placed as (
    select g.grp, c.pos, c.id
      from jsonb_array_elements(coalesce(p_groups, '[]'::jsonb)) with ordinality g(ids, grp)
      cross join lateral jsonb_array_elements_text(g.ids) with ordinality c(id, pos)
  ), grouped as (
    select 'PT' || p.grp as name, p.grp as ord, string_agg(mb.line, E'\n' order by p.pos) as lines
      from placed p join members mb on mb.id = p.id
     group by p.grp
    union all
    select case when p_groups is null then 'Party' else 'Outros' end, 99, string_agg(mb.line, E'\n' order by mb.line)
      from members mb
     where not exists (select 1 from placed p where p.id = mb.id)
    having count(*) > 0
  )
  select jsonb_agg(jsonb_build_object('name', name, 'value', left(lines, 1024), 'inline', true) order by ord)
    into fields
    from grouped;

  select string_agg(distinct '<@' || pr.discord_id || '>', ' '), count(distinct pr.discord_id)
    into mentions, mention_count
    from public.party_members m
    join public.profiles pr on pr.id = m.owner_id and pr.discord_id ~ '^[0-9]+$'
   where m.party_id = l.party_id and m.status = 'accepted';

  select display_name into sender from public.profiles where id = auth.uid();

  perform public.notify_discord(
    l.party_id,
    'log',
    jsonb_strip_nulls(jsonb_build_object(
      'title', '⚔️ ' || coalesce(l.boss || ' (' || case l.difficulty when 'easy' then 'Fácil' when 'hard' then 'Difícil' else 'Normal' end || ')',
                                 'Log da raid'),
      'color', 15105570,
      'description',
        '**' || l.party_name || '** · ' || public.br_datetime(l.at)
        || E'\n🔗 [' || coalesce('Abrir no ' || tool, 'Abrir o log') || '](' || l.url || ')'
        || coalesce(E'\n\n' || l.note, ''),
      'fields', fields,
      'footer', case when sender is not null then jsonb_build_object('text', 'Avisado por ' || sender) end
    )),
    case when mentions is not null then mentions || ' log da raid no ar!' end
  );

  return coalesce(mention_count, 0);
end;
$$;

revoke execute on function public.announce_raid_log(uuid, jsonb) from public, anon;
grant execute on function public.announce_raid_log(uuid, jsonb) to authenticated;
