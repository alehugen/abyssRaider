-- Logs de raid: um membro da party registra uma luta (chefe, dificuldade, data, link de uma
-- ferramenta de DPS e/ou print, tempo de luta) e marca quem participou, com o DPS de cada um.
-- Quem vê: os membros aceitos da party e quem participou da luta (mesmo depois de sair).
-- O log sobrevive à exclusão da party (fica o nome dela): é o histórico de cada personagem.
-- Grava só pelas funções save_raid_log; apagar, pela policy (autor ou líder).


-- 1. Chefes ------------------------------------------------------------------------------
-- Editados pelo painel do Supabase (Table Editor), como os santuários.

create table if not exists public.sanctuary_bosses (
  id           text primary key,
  sanctuary_id text not null references public.sanctuaries (id) on delete cascade,
  name         text not null,
  sort_order   integer not null default 0
);

create index if not exists sanctuary_bosses_sanctuary_idx on public.sanctuary_bosses (sanctuary_id, sort_order);

alter table public.sanctuary_bosses enable row level security;

drop policy if exists "sanctuary_bosses: leitura pública" on public.sanctuary_bosses;
create policy "sanctuary_bosses: leitura pública"
  on public.sanctuary_bosses for select
  using (true);

-- Os 4 chefes do Ludra, na ordem da raid (nomes do cliente em inglês).
insert into public.sanctuary_bosses (id, sanctuary_id, name, sort_order) values
  ('ludra-fusion-reactor', 'ludra', 'Central Abyss Fusion Reactor', 10),
  ('ludra-rahu',           'ludra', 'Isolation Specialist Rahu',    20),
  ('ludra-ketu',           'ludra', 'Abyssal Wings Ketu',           30),
  ('ludra-eternal',        'ludra', 'Eternal Ludra',                40)
on conflict (id) do nothing;


-- 2. Logs --------------------------------------------------------------------------------

create table if not exists public.raid_logs (
  id               uuid primary key default gen_random_uuid(),
  -- Null quando a party foi excluída: o log continua no histórico de quem participou.
  party_id         uuid references public.parties (id) on delete set null,
  party_name       text not null,
  boss_id          text not null references public.sanctuary_bosses (id),
  difficulty       text not null check (difficulty in ('easy', 'normal', 'hard')),
  fought_at        timestamptz not null,
  duration_seconds integer check (duration_seconds between 1 and 7200),
  url              text check (url ~ '^https://[^\s]+$' and char_length(url) <= 500),
  -- Caminho no bucket raid-logs: "<party_id>/<arquivo>".
  image_path       text check (char_length(image_path) <= 200),
  note             text check (char_length(note) <= 200),
  created_by       uuid not null references public.profiles (id) on delete cascade,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint raid_logs_attachment check (url is not null or image_path is not null)
);

create index if not exists raid_logs_party_idx on public.raid_logs (party_id, fought_at desc);
create index if not exists raid_logs_created_by_idx on public.raid_logs (created_by);
create index if not exists raid_logs_boss_idx on public.raid_logs (boss_id);
create index if not exists raid_logs_image_idx on public.raid_logs (image_path) where image_path is not null;

-- Quem participou: um personagem por linha. owner_id é o que monta "Meus logs".
create table if not exists public.raid_log_entries (
  log_id       uuid not null references public.raid_logs (id) on delete cascade,
  character_id uuid not null references public.characters (id) on delete cascade,
  owner_id     uuid not null references public.profiles (id) on delete cascade,
  dps          integer check (dps between 0 and 100000000),
  primary key (log_id, character_id)
);

create index if not exists raid_log_entries_owner_idx on public.raid_log_entries (owner_id);
create index if not exists raid_log_entries_character_idx on public.raid_log_entries (character_id);


-- 3. Acesso ------------------------------------------------------------------------------

-- Security definer: as duas tabelas se consultam e, com RLS, a policy entraria em loop.
create or replace function public.can_see_raid_log(p_log_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1
             from public.raid_logs l
             join public.party_members m on m.party_id = l.party_id
            where l.id = p_log_id
              and m.owner_id = (select auth.uid())
              and m.status = 'accepted'
         )
      or exists (
           select 1 from public.raid_log_entries e
            where e.log_id = p_log_id and e.owner_id = (select auth.uid())
         );
$$;

revoke execute on function public.can_see_raid_log(uuid) from public, anon;
grant execute on function public.can_see_raid_log(uuid) to authenticated;

alter table public.raid_logs enable row level security;
alter table public.raid_log_entries enable row level security;

drop policy if exists "raid_logs: membros e participantes leem" on public.raid_logs;
create policy "raid_logs: membros e participantes leem"
  on public.raid_logs for select to authenticated
  using (public.can_see_raid_log(id));

drop policy if exists "raid_logs: autor ou líder apaga" on public.raid_logs;
create policy "raid_logs: autor ou líder apaga"
  on public.raid_logs for delete to authenticated
  using (
    created_by = (select auth.uid())
    or exists (select 1 from public.parties p where p.id = party_id and p.leader_id = (select auth.uid()))
  );

drop policy if exists "raid_log_entries: quem vê o log lê" on public.raid_log_entries;
create policy "raid_log_entries: quem vê o log lê"
  on public.raid_log_entries for select to authenticated
  using (public.can_see_raid_log(log_id));

-- Insert e update só por save_raid_log (confere participantes, chefe e limites).
revoke all on public.raid_logs from anon;
revoke all on public.raid_log_entries from anon;
revoke insert, update on public.raid_logs from authenticated;
revoke insert, update, delete on public.raid_log_entries from authenticated;
grant select, delete on public.raid_logs to authenticated;
grant select on public.raid_log_entries to authenticated;


-- 4. Gravar ------------------------------------------------------------------------------
-- p_id null cria; com p_id edita (autor ou líder) e troca os participantes.
-- p_entries: [{"character_id": "...", "dps": 123456}, ...] (dps pode ser null).

create or replace function public.save_raid_log(
  p_id uuid,
  p_party_id uuid,
  p_boss_id text,
  p_difficulty text,
  p_fought_at timestamptz,
  p_duration_seconds integer,
  p_url text,
  p_image_path text,
  p_note text,
  p_entries jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.parties;
  s public.sanctuaries;
  prev public.raid_logs;
  v_log_id uuid;
  v_rows jsonb;
  v_invalid boolean;
  v_url text := nullif(btrim(coalesce(p_url, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_image text := nullif(btrim(coalesce(p_image_path, '')), '');
begin
  if uid is null then
    raise exception 'Faça login.' using errcode = 'P0001';
  end if;

  select * into p from public.parties where id = p_party_id;
  if not found then
    raise exception 'Party não encontrada.' using errcode = 'P0001';
  end if;
  select * into s from public.sanctuaries where id = p.sanctuary_id;

  if p_id is null then
    if not exists (
      select 1 from public.party_members
       where party_id = p.id and owner_id = uid and status = 'accepted'
    ) then
      raise exception 'Só membros da party podem enviar logs.' using errcode = 'P0001';
    end if;
  else
    select * into prev from public.raid_logs where id = p_id and party_id = p.id;
    if not found then
      raise exception 'Log não encontrado.' using errcode = 'P0001';
    end if;
    if prev.created_by <> uid and p.leader_id <> uid then
      raise exception 'Só quem enviou o log ou o líder pode editar.' using errcode = 'P0001';
    end if;
  end if;

  if not exists (select 1 from public.sanctuary_bosses where id = p_boss_id and sanctuary_id = p.sanctuary_id) then
    raise exception 'Esse chefe não é do santuário da party.' using errcode = 'P0001';
  end if;
  -- O limite de 1 ano vale para data nova: editar um log antigo sem mexer na data continua possível.
  if p_fought_at is null or p_fought_at > now() + interval '5 minutes'
     or (p_fought_at < now() - interval '1 year' and p_fought_at is distinct from prev.fought_at) then
    raise exception 'A data da luta precisa ser no último ano, até agora.' using errcode = 'P0001';
  end if;
  if v_url is null and v_image is null then
    raise exception 'Mande o link ou o print do log.' using errcode = 'P0001';
  end if;
  if v_image is distinct from prev.image_path and split_part(v_image, '/', 1) <> p.id::text then
    raise exception 'Print inválido.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(coalesce(p_entries, 'null')) <> 'array'
     or jsonb_array_length(p_entries) not between 1 and s.group_size then
    raise exception 'Marque de 1 a % participantes.', s.group_size using errcode = 'P0001';
  end if;

  -- Participantes: membros aceitos agora ou quem já estava no log (editar não tira ninguém
  -- só porque saiu da party).
  with wanted as (
    select distinct on (r.character_id) r.character_id, r.dps
      from jsonb_to_recordset(p_entries) as r (character_id uuid, dps integer)
  ),
  resolved as (
    select w.character_id, w.dps,
           coalesce(
             (select m.owner_id from public.party_members m
               where m.party_id = p.id and m.character_id = w.character_id and m.status = 'accepted'),
             (select x.owner_id from public.raid_log_entries x
               where x.log_id = p_id and x.character_id = w.character_id)
           ) as owner_id
      from wanted w
  )
  select jsonb_agg(jsonb_build_object('character_id', character_id, 'owner_id', owner_id, 'dps', dps)),
         bool_or(owner_id is null)
    into v_rows, v_invalid
    from resolved;
  if v_invalid then
    raise exception 'Só personagens da party podem estar no log.' using errcode = 'P0001';
  end if;

  if p_id is null then
    -- Um lock por party: o limite diário não estoura em envios simultâneos.
    perform pg_advisory_xact_lock(hashtextextended('raid_logs:' || p.id::text, 0));
    if (select count(*) from public.raid_logs where party_id = p.id and created_at > now() - interval '1 day') >= 40 then
      raise exception 'Limite de 40 logs por dia na party.' using errcode = 'P0001';
    end if;
    insert into public.raid_logs (party_id, party_name, boss_id, difficulty, fought_at, duration_seconds, url, image_path, note, created_by)
    values (p.id, p.name, p_boss_id, p_difficulty, p_fought_at, p_duration_seconds, v_url, v_image, v_note, uid)
    returning id into v_log_id;
  else
    update public.raid_logs
       set party_name = p.name,
           boss_id = p_boss_id,
           difficulty = p_difficulty,
           fought_at = p_fought_at,
           duration_seconds = p_duration_seconds,
           url = v_url,
           image_path = v_image,
           note = v_note,
           updated_at = now()
     where id = p_id;
    v_log_id := p_id;
    delete from public.raid_log_entries where log_id = p_id;
  end if;

  insert into public.raid_log_entries (log_id, character_id, owner_id, dps)
  select v_log_id, r.character_id, r.owner_id, r.dps
    from jsonb_to_recordset(v_rows) as r (character_id uuid, owner_id uuid, dps integer);

  return v_log_id;
end;
$$;

revoke execute on function public.save_raid_log(uuid, uuid, text, text, timestamptz, integer, text, text, text, jsonb) from public, anon;
grant execute on function public.save_raid_log(uuid, uuid, text, text, timestamptz, integer, text, text, text, jsonb) to authenticated;


-- 5. Prints (Storage) ----------------------------------------------------------------------
-- Bucket privado: o app abre a imagem por link temporário. Pasta = id da party.
-- O app comprime antes de enviar (WebP ~300 KB); o limite aqui é a folga.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('raid-logs', 'raid-logs', false, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "raid-logs: membro envia print" on storage.objects;
create policy "raid-logs: membro envia print"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'raid-logs'
    and exists (
      select 1 from public.party_members m
       where m.party_id::text = (storage.foldername(name))[1]
         and m.owner_id = (select auth.uid())
         and m.status = 'accepted'
    )
  );

-- A busca em raid_logs passa pela RLS dela: só acha o log quem pode vê-lo.
drop policy if exists "raid-logs: quem vê o log vê o print" on storage.objects;
create policy "raid-logs: quem vê o log vê o print"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'raid-logs'
    and (
      owner_id = (select auth.uid())::text
      or exists (select 1 from public.raid_logs l where l.image_path = name)
    )
  );

-- Apaga quem enviou, ou um membro quando o print ficou sem log (log excluído ou print trocado).
drop policy if exists "raid-logs: apagar print" on storage.objects;
create policy "raid-logs: apagar print"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'raid-logs'
    and (
      owner_id = (select auth.uid())::text
      or (
        exists (
          select 1 from public.party_members m
           where m.party_id::text = (storage.foldername(name))[1]
             and m.owner_id = (select auth.uid())
             and m.status = 'accepted'
        )
        and not exists (select 1 from public.raid_logs l where l.image_path = name)
      )
    )
  );
