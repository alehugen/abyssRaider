-- O líder edita uma raid marcada (horário e recado) sem cancelar e marcar de novo.
-- Quem já respondeu continua com a resposta; os membros são avisados no sino, no push e
-- no Discord a cada mudança. Os lembretes automáticos voltam a valer para o horário novo
-- (raid_events_reset_reminder).

-- 1. Novo tipo de notificação ---------------------------------------------------------------
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'invite_received',
  'invite_accepted',
  'request_received',
  'request_accepted',
  'request_declined',
  'raid_scheduled',
  'raid_cancelled',
  'raid_rescheduled',  -- o líder mudou o horário ou o recado de uma raid
  'party_deleted',
  'raid_reminder',
  'member_removed'
));


-- 2. Editar ---------------------------------------------------------------------------------
-- Raid da recorrência que muda de horário vira avulsa, e o horário antigo não é recriado
-- (senão a recorrência traria a raid de volta no horário de antes).
create or replace function public.update_raid_event(p_event_id uuid, p_starts_at timestamptz, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.raid_events;
  v_note text := nullif(btrim(p_note), '');
  moved boolean;
begin
  select ev.* into e
    from public.raid_events ev join public.parties pa on pa.id = ev.party_id
   where ev.id = p_event_id and pa.leader_id = auth.uid()
     for update of ev;
  if not found then
    raise exception 'Só o líder pode alterar esta raid.' using errcode = 'P0001';
  end if;
  if e.starts_at <= now() then
    raise exception 'Esta raid já começou.' using errcode = 'P0001';
  end if;
  if p_starts_at is null then
    raise exception 'Escolha um horário no futuro.' using errcode = 'P0001';
  end if;

  moved := p_starts_at is distinct from e.starts_at;
  if not moved and v_note is not distinct from e.note then
    return;
  end if;

  if moved and e.recurring then
    insert into public.raid_event_skips (party_id, starts_at) values (e.party_id, e.starts_at)
    on conflict do nothing;
  end if;

  -- Horário no passado e party finalizada: os triggers de raid_events recusam.
  begin
    update public.raid_events
       set starts_at = p_starts_at,
           note = v_note,
           recurring = e.recurring and not moved
     where id = e.id;
  exception when unique_violation then
    raise exception 'Já tem raid marcada nesse horário.' using errcode = 'P0001';
  end;
end;
$$;

revoke execute on function public.update_raid_event(uuid, timestamptz, text) from public, anon;
grant execute on function public.update_raid_event(uuid, timestamptz, text) to authenticated;


-- 3. Avisar ----------------------------------------------------------------------------------
-- Sino (e push) para cada conta com membro aceito, menos o líder que editou (notify_user).
-- Discord com o horário antigo e o novo; só marca os membros se o horário mudou.
create or replace function public.raid_events_notify_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
  owner uuid;
  members uuid[];
  moved boolean := new.starts_at is distinct from old.starts_at;
begin
  select pa.name, s.name as sanctuary into p
    from public.parties pa join public.sanctuaries s on s.id = pa.sanctuary_id
   where pa.id = new.party_id;
  if not found then
    return null;
  end if;

  for owner in
    select distinct m.owner_id from public.party_members m
     where m.party_id = new.party_id and m.status = 'accepted'
  loop
    perform public.notify_user(owner, 'raid_rescheduled', new.party_id, jsonb_build_object(
      'party_name', p.name,
      'starts_at', new.starts_at,
      'previous_starts_at', case when moved then old.starts_at end,
      'note', new.note,
      'event_id', new.id
    ));
  end loop;

  if moved then
    select array_agg(m.id) into members
      from public.party_members m
     where m.party_id = new.party_id and m.status = 'accepted';
  end if;

  perform public.notify_discord(
    new.party_id,
    'scheduled',
    jsonb_build_object(
      'title', '🕒 Raid alterada: ' || p.name,
      'color', 14329381,
      'description',
        case when moved
             then 'De ~~' || public.br_datetime(old.starts_at) || '~~ para **' || public.br_datetime(new.starts_at) || '**'
             else '**' || public.br_datetime(new.starts_at) || '**' end
        || ' (horário de Brasília), <t:' || extract(epoch from new.starts_at)::bigint || ':R>' || E'\n'
        || p.sanctuary
        || coalesce(E'\n\n> ' || new.note, '')
        || case when moved then E'\n\nConfira no AbyssRaider se você ainda pode ir.' else '' end
    ),
    case when moved then public.discord_mentions(members) end
  );
  return null;
end;
$$;

revoke execute on function public.raid_events_notify_changed() from public, anon, authenticated;

drop trigger if exists raid_events_notify_changed on public.raid_events;
create trigger raid_events_notify_changed
  after update of starts_at, note on public.raid_events
  for each row
  when (old.starts_at is distinct from new.starts_at or old.note is distinct from new.note)
  execute function public.raid_events_notify_changed();
