-- Simulador de arcanas: cada pessoa guarda as suas simulações (classe, encantamento da carta
-- e o nível pedido em cada skill) para voltar e consultar. Só o dono vê e mexe.
-- O plano das cartas não é guardado: o app recalcula com as regras e os dados do momento.

create table if not exists public.arcana_simulations (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  class_name text not null check (char_length(class_name) between 1 and 40),
  -- { "enchant": 5, "targets": { "<id da skill>": 12 }, "series": { "Arcana1": "<id do conjunto>" } }
  setup      jsonb not null default '{}'::jsonb
             check (jsonb_typeof(setup) = 'object' and pg_column_size(setup) <= 8192),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists arcana_simulations_owner_idx on public.arcana_simulations (owner_id, updated_at desc);

alter table public.arcana_simulations enable row level security;

drop policy if exists "arcana_simulations: dono lê" on public.arcana_simulations;
create policy "arcana_simulations: dono lê"
  on public.arcana_simulations for select
  to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "arcana_simulations: dono insere" on public.arcana_simulations;
create policy "arcana_simulations: dono insere"
  on public.arcana_simulations for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "arcana_simulations: dono atualiza" on public.arcana_simulations;
create policy "arcana_simulations: dono atualiza"
  on public.arcana_simulations for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "arcana_simulations: dono remove" on public.arcana_simulations;
create policy "arcana_simulations: dono remove"
  on public.arcana_simulations for delete
  to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.arcana_simulations from anon;
grant select, insert, update, delete on public.arcana_simulations to authenticated;

-- Limite de 50 por conta; o lock por dono evita passar do limite em corrida.
create or replace function public.enforce_arcana_simulation_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('arcana_simulations:' || new.owner_id::text, 0));
  if (select count(*) from public.arcana_simulations where owner_id = new.owner_id) >= 50 then
    raise exception 'Limite de 50 simulações por conta. Exclua alguma para salvar outra.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists arcana_simulations_limit on public.arcana_simulations;
create trigger arcana_simulations_limit
  before insert on public.arcana_simulations
  for each row execute function public.enforce_arcana_simulation_limit();
