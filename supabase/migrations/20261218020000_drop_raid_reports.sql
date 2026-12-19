-- Importação do questlog sai (o questlog barra o servidor da Vercel). No lugar, o app abre o
-- link do log dentro de um modal. Desfaz 20261218010000_raid_reports.sql.
--
-- Logs que vieram de um relatório importado ficam como logs comuns: já têm o link do
-- relatório (url) e o DPS de quem estava na party. O autor passa a poder editá-los.
-- Para ver quantos são antes de rodar:
--   select count(*) from public.raid_logs where report_id is not null;

drop trigger if exists raid_logs_imported_guard on public.raid_logs;
drop function if exists public.raid_logs_imported_guard();
drop function if exists public.import_raid_report(uuid, text, jsonb);

drop index if exists public.raid_logs_report_idx;
alter table public.raid_logs
  drop column if exists report_id,
  drop column if exists fight_id;

-- A tabela leva junto as políticas, que usam can_see_raid_report.
drop table if exists public.raid_reports;
drop function if exists public.can_see_raid_report(uuid);
