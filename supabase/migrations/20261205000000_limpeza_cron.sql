-- O pg_cron guarda uma linha por execução em cron.job_run_details e nunca apaga. Com os
-- lembretes (5 min) e a coleta dos tops (2 min) são mais de 1.500 por dia, que com o tempo
-- ocupam o espaço do plano gratuito. Fica só a última semana.
-- Pode rodar mais de uma vez.

select cron.schedule(
  'abyssraider-cron-cleanup',
  '30 6 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '7 days'$$
);
