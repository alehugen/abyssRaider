-- "Avisar no Discord" de um log de raid: posta no canal da party (o webhook dos avisos, que o
-- líder configura) a luta, o link, quem participou por grupo e o print. Marca os participantes,
-- como o pessoal fazia à mão:
--
--   @Fulano @Beltrano ... log da luta no ar!
--   ⚔️ Eternal Ludra (Normal)
--   LUDRA DAS ALTS · sexta-feira, 18/12 às 21:18 · 8:53
--   DPS da party: 364,8K
--   🔗 Abrir no questlog.gg
--   PT1                              PT2
--   SVitsu (Sorcerer) · 48,7K        Dehzone (Gladiator) · 57,1K
--   [print]
--
-- Os grupos vêm do app (p_groups), como a formação está na tela. Só entram os participantes do
-- log (quem está na party e não lutou fica de fora); quem lutou e não está na formação sai em
-- "Outros". Sem p_groups, todos vão num campo só, do maior para o menor DPS.
-- p_groups: [["<character_id>", ...], [...]]
-- p_image_url: link assinado do print (o bucket é privado), gerado pelo app.

alter table public.raid_logs add column if not exists discord_sent_at timestamptz;

create or replace function public.announce_raid_log(p_log_id uuid, p_groups jsonb default null, p_image_url text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  l record;
  host text;
  tool text;
  total bigint;
  fields jsonb;
  mentions text;
  mention_count integer;
  sender text;
begin
  select rl.id, rl.party_id, rl.party_name, rl.difficulty, rl.fought_at, rl.duration_seconds, rl.url,
         rl.image_path, rl.note, rl.created_by, b.name as boss, pa.leader_id
    into l
    from public.raid_logs rl
    join public.sanctuary_bosses b on b.id = rl.boss_id
    left join public.parties pa on pa.id = rl.party_id
   where rl.id = p_log_id;
  if not found or l.party_id is null or auth.uid() is null
     or (auth.uid() <> l.created_by and auth.uid() is distinct from l.leader_id) then
    raise exception 'Só quem enviou o log ou o líder pode avisar no Discord.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.party_notifications where party_id = l.party_id) then
    raise exception 'O líder ainda não configurou os avisos no Discord desta party.' using errcode = 'P0001';
  end if;

  if p_groups is not null then
    -- Forma: até 4 grupos de até 5 personagens, todos participantes do log, cada um uma vez.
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

  if p_image_url is not null and (
       l.image_path is null
       or p_image_url !~ '^https://[^\s/]+/storage/v1/object/sign/raid-logs/[^\s]+$'
       or char_length(p_image_url) > 2000
       or position('/storage/v1/object/sign/raid-logs/' || l.image_path || '?token=' in p_image_url) = 0) then
    raise exception 'O link do print é inválido. Recarregue a página e avise de novo.' using errcode = 'P0001';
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

  select sum(e.dps) into total from public.raid_log_entries e where e.log_id = p_log_id;

  -- Um campo por grupo, na ordem da tela; quem não está na formação vai para "Outros".
  with entries as (
    select e.character_id::text as id, c.name || ' (' || c.class_name || ')'
             || coalesce(' · ' || case when e.dps >= 1000
                                       then replace(round(e.dps / 1000.0, 1)::text, '.', ',') || 'K'
                                       else e.dps::text end, '') as line,
           e.dps
      from public.raid_log_entries e join public.characters c on c.id = e.character_id
     where e.log_id = p_log_id
  ), placed as (
    select g.grp, c.pos, c.id
      from jsonb_array_elements(coalesce(p_groups, '[]'::jsonb)) with ordinality g(ids, grp)
      cross join lateral jsonb_array_elements_text(g.ids) with ordinality c(id, pos)
  ), grouped as (
    select 'PT' || p.grp as name, p.grp as ord, string_agg(en.line, E'\n' order by p.pos) as lines
      from placed p join entries en on en.id = p.id
     group by p.grp
    union all
    select case when p_groups is null then 'Participantes' else 'Outros' end, 99,
           string_agg(en.line, E'\n' order by en.dps desc nulls last, en.line)
      from entries en
     where not exists (select 1 from placed p where p.id = en.id)
    having count(*) > 0
  )
  select jsonb_agg(jsonb_build_object('name', name, 'value', left(lines, 1024), 'inline', true) order by ord)
    into fields
    from grouped;

  select string_agg(distinct '<@' || pr.discord_id || '>', ' '), count(distinct pr.discord_id)
    into mentions, mention_count
    from public.raid_log_entries e
    join public.profiles pr on pr.id = e.owner_id and pr.discord_id ~ '^[0-9]+$'
   where e.log_id = p_log_id;

  select display_name into sender from public.profiles where id = auth.uid();

  perform public.notify_discord(
    l.party_id,
    'log',
    jsonb_strip_nulls(jsonb_build_object(
      'title', '⚔️ ' || l.boss || ' (' || case l.difficulty when 'easy' then 'Fácil' when 'hard' then 'Difícil' else 'Normal' end || ')',
      'color', 15105570,
      'description',
        '**' || l.party_name || '** · ' || public.br_datetime(l.fought_at)
        || coalesce(' · ⏱️ ' || to_char(make_interval(secs => l.duration_seconds),
                                         case when l.duration_seconds >= 3600 then 'FMHH24:MI:SS' else 'FMMI:SS' end), '')
        || coalesce(E'\nDPS da party: **' || replace(round(total / 1000.0, 1)::text, '.', ',') || 'K**', '')
        || coalesce(E'\n🔗 [' || coalesce('Abrir no ' || tool, 'Abrir o log') || '](' || l.url || ')', '')
        || coalesce(E'\n\n' || l.note, ''),
      'fields', fields,
      'image', case when p_image_url is not null then jsonb_build_object('url', p_image_url) end,
      'footer', case when sender is not null then jsonb_build_object('text', 'Avisado por ' || sender) end
    )),
    case when mentions is not null then mentions || ' log da luta no ar!' end
  );

  return coalesce(mention_count, 0);
end;
$$;

revoke execute on function public.announce_raid_log(uuid, jsonb, text) from public, anon;
grant execute on function public.announce_raid_log(uuid, jsonb, text) to authenticated;
