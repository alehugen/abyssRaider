-- Lembretes no Discord (automático e do líder): os campos "Vão / Talvez / Sem resposta" e quem
-- marcar saem de uma função só. Antes cada lembrete montava os seus, e só o do líder cortava os
-- campos em 1024 caracteres (o limite do Discord): com nomes demais, o automático era recusado.

-- Campos de presença de uma raid e os membros sem resposta para marcar (menos o dono p_skip_owner,
-- ex.: o líder que pediu o lembrete).
create or replace function public.discord_rsvp(p_event_id uuid, p_party_id uuid, p_skip_owner uuid, out fields jsonb, out silent uuid[])
language plpgsql
stable
set search_path = ''
as $$
declare
  going text;
  maybe text;
  silent_names text;
begin
  select string_agg(c.name, ', ' order by c.name) filter (where r.status = 'going'),
         string_agg(c.name, ', ' order by c.name) filter (where r.status = 'maybe')
    into going, maybe
    from public.raid_rsvps r
    join public.party_members m on m.id = r.member_id
    join public.characters c on c.id = m.character_id
   where r.event_id = p_event_id;

  select array_agg(m.id) filter (where m.owner_id is distinct from p_skip_owner), string_agg(c.name, ', ' order by c.name)
    into silent, silent_names
    from public.party_members m
    join public.characters c on c.id = m.character_id
   where m.party_id = p_party_id and m.status = 'accepted'
     and not exists (select 1 from public.raid_rsvps r where r.event_id = p_event_id and r.member_id = m.id);

  fields := jsonb_build_array(
    jsonb_build_object('name', '✅ Vão', 'value', left(coalesce(going, 'ninguém ainda'), 1024), 'inline', false),
    jsonb_build_object('name', '🤔 Talvez', 'value', left(coalesce(maybe, '-'), 1024), 'inline', false),
    jsonb_build_object('name', '❔ Sem resposta', 'value', left(coalesce(silent_names, '-'), 1024), 'inline', false)
  );
end;
$$;

revoke execute on function public.discord_rsvp(uuid, uuid, uuid) from public, anon, authenticated;


-- Lembrete automático (pg_cron): mesma regra de antes, com discord_rsvp.
create or replace function public.send_raid_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  rsvp_fields jsonb;
  silent uuid[];
  sent integer := 0;
begin
  for e in
    select ev.id, ev.party_id, ev.starts_at, ev.note, pa.name as party_name
      from public.raid_events ev
      join public.party_notifications n on n.party_id = ev.party_id
      join public.parties pa on pa.id = ev.party_id
     where ev.reminder_sent_at is null
       and n.notify_reminder
       and ev.starts_at > now()
       and ev.starts_at <= now() + make_interval(mins => n.reminder_minutes)
       -- Marcada já dentro da janela: o aviso de "raid marcada" basta.
       and ev.created_at < ev.starts_at - make_interval(mins => n.reminder_minutes)
     for update of ev skip locked
  loop
    select r.fields, r.silent into rsvp_fields, silent from public.discord_rsvp(e.id, e.party_id, null) r;

    perform public.notify_discord(
      e.party_id,
      'reminder',
      jsonb_build_object(
        'title', '⏰ Lembrete de raid: ' || e.party_name,
        'color', 16106534,
        'description',
          'Começa <t:' || extract(epoch from e.starts_at)::bigint || ':R>, **'
          || public.br_datetime(e.starts_at) || '** (horário de Brasília)'
          || coalesce(E'\n> ' || e.note, ''),
        'fields', rsvp_fields
      ),
      case when silent is not null then public.discord_mentions(silent) || ' confirmem presença!' end
    );

    update public.raid_events set reminder_sent_at = now() where id = e.id;
    sent := sent + 1;
  end loop;
  return sent;
end;
$$;

revoke execute on function public.send_raid_reminders() from public, anon, authenticated;


-- Lembrete do líder: mesma regra de antes (com a formação), com discord_rsvp.
create or replace function public.send_manual_reminder(p_event_id uuid, p_lineup jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  e record;
  rsvp_fields jsonb;
  silent uuid[];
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
    -- Lista todos sem resposta, mas não marca o próprio líder (foi ele que pediu).
    select r.fields, r.silent into rsvp_fields, silent from public.discord_rsvp(e.id, e.party_id, e.leader_id) r;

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
        'fields', rsvp_fields || coalesce(lineup_fields, '[]'::jsonb)
      ),
      case when silent is not null then public.discord_mentions(silent) || ' confirmem presença!' end
    );
  end if;

  return jsonb_build_object('notified', notified, 'discord', has_discord);
end;
$$;

revoke execute on function public.send_manual_reminder(uuid, jsonb) from public, anon;
grant execute on function public.send_manual_reminder(uuid, jsonb) to authenticated;
