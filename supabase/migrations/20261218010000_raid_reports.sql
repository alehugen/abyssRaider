-- Relatórios importados do questlog.gg: um link = a raid inteira (todas as tentativas de cada
-- chefe). O app busca o relatório (/api/aion/questlog), mostra a prévia e importa: o relatório
-- fica guardado aqui (cópia, para não depender do questlog depois) e cada chefe morto vira um
-- log de raid, com o DPS dos personagens da party reconhecidos pelo id do jogo (aion_id).
-- Quem vê: como nos logs, os membros da party e quem participou.


-- 1. Relatórios --------------------------------------------------------------------------

create table if not exists public.raid_reports (
  id         uuid primary key default gen_random_uuid(),
  party_id   uuid references public.parties (id) on delete set null,
  party_name text not null,
  source     text not null default 'questlog' check (source in ('questlog')),
  source_id  text not null check (char_length(source_id) between 1 and 64),
  url        text not null check (url ~ '^https://[^\s]+$' and char_length(url) <= 500),
  title      text not null check (char_length(title) <= 120),
  started_at timestamptz not null,
  -- Relatório no formato do app (ver api/_lib/questlog.ts): lutas, chefes, jogadores e DPS.
  data       jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 262144),
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- O mesmo relatório uma vez só em cada party.
create unique index if not exists raid_reports_party_source_key on public.raid_reports (party_id, source, source_id);
create index if not exists raid_reports_created_by_idx on public.raid_reports (created_by);

-- Logs criados pela importação: apagar o relatório apaga os logs dele.
alter table public.raid_logs
  add column if not exists report_id uuid references public.raid_reports (id) on delete cascade,
  add column if not exists fight_id  text check (char_length(fight_id) <= 64);

create index if not exists raid_logs_report_idx on public.raid_logs (report_id) where report_id is not null;


-- 2. Acesso ------------------------------------------------------------------------------

create or replace function public.can_see_raid_report(p_report_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
           select 1
             from public.raid_reports r
             join public.party_members m on m.party_id = r.party_id
            where r.id = p_report_id
              and m.owner_id = (select auth.uid())
              and m.status = 'accepted'
         )
      or exists (
           select 1
             from public.raid_logs l
             join public.raid_log_entries e on e.log_id = l.id
            where l.report_id = p_report_id
              and e.owner_id = (select auth.uid())
         );
$$;

revoke execute on function public.can_see_raid_report(uuid) from public, anon;
grant execute on function public.can_see_raid_report(uuid) to authenticated;

alter table public.raid_reports enable row level security;

drop policy if exists "raid_reports: membros e participantes leem" on public.raid_reports;
create policy "raid_reports: membros e participantes leem"
  on public.raid_reports for select to authenticated
  using (public.can_see_raid_report(id));

drop policy if exists "raid_reports: autor ou líder apaga" on public.raid_reports;
create policy "raid_reports: autor ou líder apaga"
  on public.raid_reports for delete to authenticated
  using (
    created_by = (select auth.uid())
    or exists (select 1 from public.parties p where p.id = party_id and p.leader_id = (select auth.uid()))
  );

revoke all on public.raid_reports from anon;
revoke insert, update on public.raid_reports from authenticated;
grant select, delete on public.raid_reports to authenticated;

-- Log importado mostra os números do questlog: não é editado à mão (apagar, só o relatório).
-- Só nas colunas do log: a party excluída (party_id vira null) continua funcionando.
create or replace function public.raid_logs_imported_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Logs importados do questlog não podem ser editados.' using errcode = 'P0001';
end;
$$;

drop trigger if exists raid_logs_imported_guard on public.raid_logs;
create trigger raid_logs_imported_guard
  before update of boss_id, difficulty, fought_at, duration_seconds, url, image_path, note on public.raid_logs
  for each row when (old.report_id is not null)
  execute function public.raid_logs_imported_guard();


-- 3. Importar ----------------------------------------------------------------------------
-- p_report: o relatório como /api/aion/questlog devolve. Os números vêm do app (o banco não
-- fala com o questlog); um membro poderia forjá-los, como já pode digitar o DPS à mão.

create or replace function public.import_raid_report(p_party_id uuid, p_url text, p_report jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  p public.parties;
  s public.sanctuaries;
  f jsonb;
  v_source_id text := p_report ->> 'id';
  v_url text := btrim(coalesce(p_url, ''));
  v_report_id uuid;
  v_log_id uuid;
  v_boss text;
  v_kills integer := 0;
begin
  if uid is null then
    raise exception 'Faça login.' using errcode = 'P0001';
  end if;

  select * into p from public.parties where id = p_party_id;
  if not found then
    raise exception 'Party não encontrada.' using errcode = 'P0001';
  end if;
  select * into s from public.sanctuaries where id = p.sanctuary_id;

  if not exists (
    select 1 from public.party_members
     where party_id = p.id and owner_id = uid and status = 'accepted'
  ) then
    raise exception 'Só membros da party podem enviar logs.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(p_report) <> 'object'
     or coalesce(v_source_id, '') !~ '^[0-9a-f-]{36}$'
     or position(v_source_id in lower(v_url)) = 0
     or jsonb_typeof(p_report -> 'fights') <> 'array'
     or jsonb_array_length(p_report -> 'fights') not between 1 and 200 then
    raise exception 'Relatório do questlog inválido.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('raid_logs:' || p.id::text, 0));
  if exists (select 1 from public.raid_reports where party_id = p.id and source = 'questlog' and source_id = v_source_id) then
    raise exception 'Esse relatório já foi importado nesta party.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.raid_reports where party_id = p.id and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Limite de 20 relatórios por dia na party.' using errcode = 'P0001';
  end if;

  insert into public.raid_reports (party_id, party_name, source, source_id, url, title, started_at, data, created_by)
  values (
    p.id, p.name, 'questlog', v_source_id, v_url,
    left(coalesce(nullif(p_report ->> 'title', ''), s.name), 120),
    (p_report ->> 'startedAt')::timestamptz,
    p_report,
    uid
  )
  returning id into v_report_id;

  -- Cada chefe morto do santuário da party vira um log (o nome do chefe é o do catálogo do questlog).
  for f in select value from jsonb_array_elements(p_report -> 'fights') loop
    continue when (f ->> 'killed') is distinct from 'true';
    continue when coalesce(f ->> 'difficulty', '') not in ('easy', 'normal', 'hard');
    select b.id into v_boss
      from public.sanctuary_bosses b
     where b.sanctuary_id = p.sanctuary_id and lower(b.name) = lower(f ->> 'boss');
    continue when v_boss is null;

    insert into public.raid_logs (party_id, party_name, boss_id, difficulty, fought_at, duration_seconds, url, created_by, report_id, fight_id)
    values (
      p.id, p.name, v_boss, f ->> 'difficulty',
      (f ->> 'startedAt')::timestamptz,
      greatest(1, least(7200, round(coalesce((f ->> 'durationMs')::numeric, 0) / 1000)))::integer,
      v_url, uid, v_report_id, left(f ->> 'id', 64)
    )
    returning id into v_log_id;

    -- Participantes: jogadores do relatório que são personagens aceitos na party.
    insert into public.raid_log_entries (log_id, character_id, owner_id, dps)
    select v_log_id, m.character_id, m.owner_id,
           least(100000000, greatest(0, round(coalesce((pl ->> 'dps')::numeric, 0))))::integer
      from jsonb_array_elements(coalesce(f -> 'players', '[]'::jsonb)) pl
      join public.characters c on c.aion_id = pl ->> 'aionId' and c.server_id = (pl ->> 'server')::integer
      join public.party_members m on m.character_id = c.id and m.party_id = p.id and m.status = 'accepted'
    on conflict do nothing;

    v_kills := v_kills + 1;
  end loop;

  if v_kills = 0 then
    raise exception 'Esse relatório não tem chefe morto de %.', s.name using errcode = 'P0001';
  end if;
  return v_report_id;
end;
$$;

revoke execute on function public.import_raid_report(uuid, text, jsonb) from public, anon;
grant execute on function public.import_raid_report(uuid, text, jsonb) to authenticated;
