-- Tops: relê as builds coletadas antes de guardar as linhas de cada peça.
-- Elas continuam aparecendo no app enquanto a fila relê (sem as linhas ideais).
-- Rode depois do deploy. Para acompanhar:
--   select count(*) filter (where names -> 'pt' ? 'stats') as com_linhas, count(*) as total from public.class_tops;
-- Pode rodar mais de uma vez.

update public.class_tops
   set synced_at = now() - interval '8 days', tried_at = null
 where names is not null and not (names -> 'pt' ? 'stats');
