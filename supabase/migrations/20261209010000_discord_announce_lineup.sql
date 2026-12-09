-- "Avisar no Discord" mostra a formação da party: PT1, PT2... com quem está em cada vaga
-- (com menção do Discord, que no embed não notifica ninguém) e o papel que falta em cada vaga vazia.
--
--   PT1                          PT2
--   @Fulano SVitsu (Sorcerer)    @Beltrano LetsChant (Chanter)
--   Laplace (Cleric)             *(vaga tanque)*
--
-- A formação vem do app (p_lineup), igual à que o líder vê na tela: é lá que ficam as regras de
-- grupo e de papel (groups e discordLineup em Party.ts). O banco só confere que ela bate com os
-- membros aceitos. Sem p_lineup (app antigo em cache), o aviso sai como antes, com a lista "Na party".
--
-- p_lineup: [[{"member_id": "..."}, {"open": "tank"}, ...], [...]], um array por grupo de 5.

drop function if exists public.announce_party(uuid);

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

  if p_lineup is not null then
    -- Forma: um array por grupo, no máximo os grupos do santuário e 5 vagas em cada.
    if jsonb_typeof(p_lineup) <> 'array'
       or jsonb_array_length(p_lineup) > ceil(p.group_size / 5.0)
       or exists (select 1 from jsonb_array_elements(p_lineup) g(grp_slots)
                   where jsonb_typeof(g.grp_slots) <> 'array' or jsonb_array_length(g.grp_slots) > 5) then
      raise exception 'A formação tem vaga ou membro inválido.' using errcode = 'P0001';
    end if;
    -- Os membros da formação são exatamente os aceitos, cada um uma vez. Se alguém entrou ou saiu
    -- depois que a página abriu, a formação da tela está velha.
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

  -- Um campo por grupo; uma linha por vaga, na ordem da tela.
  if p_lineup is not null then
    select jsonb_agg(jsonb_build_object('name', 'PT' || grp, 'value', left(lines, 1024), 'inline', false) order by grp)
      into lineup_fields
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
      ) t;
  end if;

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
