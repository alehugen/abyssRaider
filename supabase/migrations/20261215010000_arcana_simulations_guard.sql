-- Simulações de arcana: o banco cuida da data de edição e do dono.
--
-- updated_at vinha do relógio do navegador (relógio errado bagunçava a ordem da lista) e a
-- conta podia gravar qualquer valor em owner_id, created_at e updated_at. Agora o app só
-- escreve nome, classe e configuração; o resto é do banco.

create or replace function public.arcana_simulations_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists arcana_simulations_touch on public.arcana_simulations;
create trigger arcana_simulations_touch
  before update on public.arcana_simulations
  for each row execute function public.arcana_simulations_touch();

revoke insert, update on public.arcana_simulations from authenticated;
grant insert (name, class_name, setup), update (name, class_name, setup) on public.arcana_simulations to authenticated;
