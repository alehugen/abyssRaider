-- O "Lembrar" do líder também mostra a formação da party no Discord (PT1, PT2...), igual ao
-- "Avisar no Discord". A conferência e o texto da formação passam para discord_lineup_fields,
-- usada pelos dois.
--
-- p_lineup: [[{"member_id": "..."}, {"open": "tank"}, ...], [...]], um array por grupo de 5,
-- montado no app (groups e discordLineup em Party.ts). Sem p_lineup (app antigo em cache), o
-- lembrete sai como antes.

-- Campos do embed com a formação: um por grupo, uma linha por vaga, na ordem recebida.
-- Confere que a formação tem a forma certa e traz exatamente os membros aceitos, cada um uma vez.
-- Só para as funções do Discord (security definer): lê o discord_id dos perfis.
create or replace function public.discord_lineup_fields(p_party_id uuid, p_lineup jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  group_size integer;
  fields jsonb;
begin
  select s.group_size into group_size
    from public.parties pa join public.sanctuaries s on s.id = pa.sanctuary_id
   where pa.id = p_party_id;

  -- Forma: um array por grupo, no máximo os grupos do santuário e 5 vagas em cada.
  if jsonb_typeof(p_lineup) <> 'array'
     or jsonb_array_length(p_lineup) > ceil(group_size / 5.0)
     or exists (select 1 from jsonb_array_elements(p_lineup) g(grp_slots)
                 where jsonb_typeof(g.grp_slots) <> 'array' or jsonb_array_length(g.grp_slots) > 5) then
    raise exception 'A formação tem vaga ou membro inválido.' using errcode = 'P0001';
  end if;
  -- Se alguém entrou ou saiu depois que a página abriu, a formação está velha.
  if exists (
    select 1
      from (select s.slot ->> 'member_id' as id
              from jsonb_array_elements(p_lineup) g(grp_slots), jsonb_array_elements(g.grp_slots) s(slot)
             where s.slot ? 'member_id') listed
      full join (select m.id::text as id from public.party_members m
                  where m.party_id = p_party_id and m.status = 'accepted') acc on acc.id = listed.id
     where listed.id is null or acc.id is null
  ) or exists (
    select 1
      from jsonb_array_elements(p_lineup) g(grp_slots), jsonb_array_elements(g.grp_slots) s(slot)
     where s.slot ? 'member_id'
     group by s.slot ->> 'member_id' having count(*) > 1
  ) then
    raise exception 'A party mudou enquanto você olhava. Recarregue a página e avise de novo.' using errcode = 'P0001';
  end if;

  select jsonb_agg(jsonb_build_object('name', 'PT' || grp, 'value', left(lines, 1024), 'inline', false) order by grp)
    into fields
    from (
      select g.grp,
             string_agg(
               case when s.slot ? 'member_id'
                    then coalesce('<@' || pr.discord_id || '> ', '') || c.name || ' (' || c.class_name || ')'
                    else '*(vaga' || coalesce(' ' || case s.slot ->> 'open'
                                                        when 'tank' then 'tanque'
                                                        when 'healer' then 'cura'
                                                        when 'dps' then 'dano' end, '') || ')*'
               end,
               E'\n' order by s.pos) as lines
        from jsonb_array_elements(p_lineup) with ordinality g(slots, grp)
        cross join lateral jsonb_array_elements(g.slots) with ordinality s(slot, pos)
        left join public.party_members m on m.id::text = s.slot ->> 'member_id'
        left join public.characters c on c.id = m.character_id
        left join public.profiles pr on pr.id = m.owner_id and pr.discord_id ~ '^[0-9]+$'
       group by g.grp
    ) t
   where lines is not null;

  return coalesce(fields, '[]'::jsonb);
end;
$$;

revoke execute on function public.discord_lineup_fields(uuid, jsonb) from public, anon, authenticated;


-- "Avisar no Discord": mesma regra de antes, agora com discord_lineup_fields.
create or replace function public.announce_party(p_party_id uuid, p_lineup jsonb default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
  accepted_count integer;
  accepted_names text;
  invited_ids uuid[];
  invited_names text;
  routine text;
  mentions text;
  lineup_fields jsonb;
begin
  select pa.id, pa.name, pa.finished_at, pa.raid_schedule,
         s.name as sanctuary, s.group_size, s.min_item_level, c.name as leader_name
    into p
    from public.parties pa
    join public.sanctuaries s on s.id = pa.sanctuary_id
    join public.characters c on c.id = pa.leader_character_id
   where pa.id = p_party_id and pa.leader_id = auth.uid();
  if not found then
    raise exception 'Só o líder pode avisar no Discord.' using errcode = 'P0001';
  end if;
  if p.finished_at is not null then
    raise exception 'Esta party foi finalizada: ela fica só como histórico.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.party_notifications where party_id = p_party_id) then
    raise exception 'Configure os avisos no Discord (webhook do canal) antes de avisar.' using errcode = 'P0001';
  end if;

  -- Confere antes do anti-spam: formação velha não gasta o aviso.
  if p_lineup is not null then
    lineup_fields := public.discord_lineup_fields(p_party_id, p_lineup);
  end if;

  insert into public.party_announcements as a (party_id, sent_at) values (p_party_id, now())
  on conflict (party_id) do update set sent_at = now()
   where a.sent_at < now() - interval '2 minutes';
  if not found then
    raise exception 'Você acabou de avisar no Discord. Espere uns minutos para avisar de novo.' using errcode = 'P0001';
  end if;

  select count(*), string_agg(c.name || ' (' || c.class_name || ')', ', ' order by c.name)
    into accepted_count, accepted_names
    from public.party_members m join public.characters c on c.id = m.character_id
   where m.party_id = p_party_id and m.status = 'accepted';

  select array_agg(m.id), string_agg(c.name || ' (' || c.class_name || ')', ', ' order by c.name)
    into invited_ids, invited_names
    from public.party_members m join public.characters c on c.id = m.character_id
   where m.party_id = p_party_id and m.status = 'invited';

  select string_agg((array['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'])[(s ->> 'day')::int + 1] || ' ' || (s ->> 'time'),
                    ', ' order by (s ->> 'day')::int)
         || ', toda semana (horário de Brasília)'
    into routine
    from jsonb_array_elements(p.raid_schedule) s;

  mentions := public.discord_mentions(invited_ids);

  perform public.notify_discord(
    p_party_id,
    'announce',
    jsonb_build_object(
      'title', '📣 Party: ' || p.name,
      'color', 5793266,
      'description',
        p.sanctuary || coalesce(', item level ' || p.min_item_level || '+', '')
        || E'\nLíder: **' || p.leader_name || '**'
        || coalesce(E'\nRaid: ' || routine, '')
        || E'\n**' || accepted_count || '/' || p.group_size || '** membros',
      'fields',
        coalesce(lineup_fields,
                 jsonb_build_array(jsonb_build_object('name', '✅ Na party', 'value', left(coalesce(accepted_names, '-'), 1024), 'inline', false)))
        || jsonb_build_array(
             jsonb_build_object('name', '✉️ Convidados (aguardando)', 'value', left(coalesce(invited_names, '-'), 1024), 'inline', false))
    ),
    case when mentions is not null
         then mentions
              || case when cardinality(invited_ids) = 1 then ' você foi convidado' else ' vocês foram convidados' end
              || ' para a party **' || p.name || '**! Aceite o convite no AbyssRaider.' end
  );

  return coalesce(cardinality(invited_ids), 0);
end;
$$;

revoke execute on function public.announce_party(uuid, jsonb) from public, anon;
grant execute on function public.announce_party(uuid, jsonb) to authenticated;


-- "Lembrar": igual a antes, e a formação vem depois de "Sem resposta".
drop function if exists public.send_manual_reminder(uuid);

create or replace function public.send_manual_reminder(p_event_id uuid, p_lineup jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  going text;
  maybe text;
  silent uuid[];
  silent_names text;
  owner uuid;
  notified integer := 0;
  has_discord boolean;
  lineup_fields jsonb;
begin
  select ev.id, ev.party_id, ev.starts_at, ev.note, pa.name as party_name, pa.leader_id, pa.finished_at
    into e
    from public.raid_events ev join public.parties pa on pa.id = ev.party_id
   where ev.id = p_event_id;
  if not found or e.leader_id is distinct from auth.uid() then
    raise exception 'Só o líder pode mandar lembrete desta raid.' using errcode = 'P0001';
  end if;
  if e.finished_at is not null then
    raise exception 'Esta party foi finalizada: ela fica só como histórico.' using errcode = 'P0001';
  end if;
  if e.starts_at <= now() then
    raise exception 'Esta raid já começou.' using errcode = 'P0001';
  end if;

  has_discord := exists (select 1 from public.party_notifications where party_id = e.party_id);
  -- Confere antes do anti-spam: formação velha não gasta o lembrete.
  if has_discord and p_lineup is not null then
    lineup_fields := public.discord_lineup_fields(e.party_id, p_lineup);
  end if;

  update public.raid_events set manual_reminder_at = now()
   where id = e.id and (manual_reminder_at is null or manual_reminder_at < now() - interval '10 minutes');
  if not found then
    raise exception 'Você acabou de lembrar o grupo desta raid. Espere uns minutos para lembrar de novo.' using errcode = 'P0001';
  end if;

  -- Sino
  for owner in
    select distinct m.owner_id
      from public.party_members m
     where m.party_id = e.party_id and m.status = 'accepted' and m.owner_id <> e.leader_id
       and not exists (
         select 1 from public.raid_rsvps r where r.event_id = e.id and r.member_id = m.id and r.status = 'declined'
       )
  loop
    perform public.notify_user(owner, 'raid_reminder', e.party_id, jsonb_build_object(
      'party_name', e.party_name, 'starts_at', e.starts_at, 'note', e.note, 'event_id', e.id
    ));
    notified := notified + 1;
  end loop;

  -- Discord
  if has_discord then
    select string_agg(c.name, ', ' order by c.name) filter (where r.status = 'going'),
           string_agg(c.name, ', ' order by c.name) filter (where r.status = 'maybe')
      into going, maybe
      from public.raid_rsvps r
      join public.party_members m on m.id = r.member_id
      join public.characters c on c.id = m.character_id
     where r.event_id = e.id;

    -- Lista todos sem resposta, mas não marca o próprio líder (foi ele que pediu).
    select array_agg(m.id) filter (where m.owner_id <> e.leader_id), string_agg(c.name, ', ' order by c.name)
      into silent, silent_names
      from public.party_members m
      join public.characters c on c.id = m.character_id
     where m.party_id = e.party_id and m.status = 'accepted'
       and not exists (select 1 from public.raid_rsvps r where r.event_id = e.id and r.member_id = m.id);

    perform public.notify_discord(
      e.party_id,
      'manual_reminder',
      jsonb_build_object(
        'title', '🔔 Lembrete do líder: ' || e.party_name,
        'color', 16106534,
        'description',
          'Raid <t:' || extract(epoch from e.starts_at)::bigint || ':R>, **'
          || public.br_datetime(e.starts_at) || '** (horário de Brasília)'
          || coalesce(E'\n> ' || e.note, ''),
        'fields', jsonb_build_array(
          jsonb_build_object('name', '✅ Vão', 'value', left(coalesce(going, 'ninguém ainda'), 1024), 'inline', false),
          jsonb_build_object('name', '🤔 Talvez', 'value', left(coalesce(maybe, '-'), 1024), 'inline', false),
          jsonb_build_object('name', '❔ Sem resposta', 'value', left(coalesce(silent_names, '-'), 1024), 'inline', false)
        ) || coalesce(lineup_fields, '[]'::jsonb)
      ),
      case when silent is not null then public.discord_mentions(silent) || ' confirmem presença!' end
    );
  end if;

  return jsonb_build_object('notified', notified, 'discord', has_discord);
end;
$$;

revoke execute on function public.send_manual_reminder(uuid, jsonb) from public, anon;
grant execute on function public.send_manual_reminder(uuid, jsonb) to authenticated;
