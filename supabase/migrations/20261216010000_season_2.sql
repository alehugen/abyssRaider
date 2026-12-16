-- Temporada 2 (manutenção de 16/12/2026).
--
-- 1. O evento do Corroded Decontamination Facility (Posto de Purificação da Erosão) acabou:
--    o santuário sai da lista ao criar party. Parties que já existem continuam como estão.
--    Para ver quantas ainda estão ativas:
--      select count(*) from public.parties where sanctuary_id = 'corroded-decontamination-facility' and finished_at is null;
--
-- 2. Nova classe Lutador (Brawler): entra na coleta dos tops, nas cinco regiões. Enquanto o
--    ranking do MetaBot.GG não tiver a classe, a coleta do grupo falha e é tentada de novo
--    em 6 h (tops_tick), sem atrapalhar as outras classes.

update public.sanctuaries set active = false where id = 'corroded-decontamination-facility';

insert into public.class_top_groups (region, class_name)
select r, 'Brawler'
  from unnest(array['la', 'nae', 'naw', 'eu', 'as']) r
on conflict do nothing;
