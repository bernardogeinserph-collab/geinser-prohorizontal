-- Programa el correo diario de los delegados: 13:00 UTC = 8:00 a. m. en Colombia
select cron.schedule('alertas-delegados-8am','0 13 * * *',$c$
  select net.http_post(url:='https://xtqwbyfolbmiidiurmch.supabase.co/functions/v1/alertas-delegados',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select valor from public.config_privada where clave='llave_publica'),'x-clave',(select valor from public.config_privada where clave='alertas_delegados')),
    body:='{"modo":"enviar"}'::jsonb, timeout_milliseconds:=120000)
$c$);
