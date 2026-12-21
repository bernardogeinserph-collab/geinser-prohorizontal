-- Alerta diaria a cada delegado, 8:00 a. m. Colombia (13:00 UTC). Se puede ejecutar mas de una vez. No borra informacion.
begin;
-- Ultima vez que cada usuario registro o cambio informacion
create table if not exists public.actividad_usuarios(id uuid primary key references public.perfiles(id) on delete cascade, ultima timestamptz not null default now());
create table if not exists public.alertas_enviadas(fecha date, delegado_id uuid references public.perfiles(id) on delete cascade, total int, enviado timestamptz default now(), primary key(fecha,delegado_id));
create table if not exists public.config_privada(clave text primary key, valor text not null);
alter table public.actividad_usuarios enable row level security;
alter table public.alertas_enviadas enable row level security;
alter table public.config_privada enable row level security;
revoke all on public.config_privada, public.actividad_usuarios, public.alertas_enviadas from anon, authenticated;
grant all on public.config_privada, public.actividad_usuarios, public.alertas_enviadas to service_role;
insert into public.config_privada values('alertas_delegados', gen_random_uuid()::text||gen_random_uuid()::text) on conflict do nothing;

create or replace function public.anotar_actividad() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    begin
      insert into actividad_usuarios as a(id,ultima) select p.id, now() from perfiles p where p.id = auth.uid()
      on conflict(id) do update set ultima = now() where a.ultima < now() - interval '1 minute';
    exception when others then null; -- anotar la actividad nunca debe impedir guardar
    end;
  end if;
  return null;
end $$;
revoke execute on function public.anotar_actividad() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['tareas','contratos','polizas','mantenimientos','cartera','pqrs','sgsst','obras','obra_reportes','representacion_legal','servicios_publicos','cotizaciones','directorio'] loop
    if to_regclass('public.'||t) is not null then
      execute format('drop trigger if exists trg_actividad on public.%I', t);
      execute format('create trigger trg_actividad after insert or update or delete on public.%I for each statement execute function public.anotar_actividad()', t);
    end if;
  end loop; end $$;

-- Punto de partida: lo ultimo registrado en los edificios de cada delegado
do $$ declare t text; begin
  foreach t in array array['tareas','contratos','polizas','mantenimientos','cartera','pqrs','sgsst','obras','representacion_legal','servicios_publicos','cotizaciones'] loop
    execute format('insert into public.actividad_usuarios as a(id,ultima) select c.delegado_id, max(x.created_at) from public.%I x join public.copropiedades c on c.id = x.copropiedad_id join public.perfiles p on p.id = c.delegado_id where x.created_at is not null group by 1 on conflict(id) do update set ultima = greatest(a.ultima, excluded.ultima)', t);
  end loop; end $$;
insert into public.actividad_usuarios as a(id,ultima)
  select p.id, max((h->>'fecha')::timestamptz) from public.tareas t cross join lateral jsonb_array_elements(case when jsonb_typeof(t.historial)='array' then t.historial else '[]'::jsonb end) h
  join public.copropiedades c on c.id = t.copropiedad_id join public.perfiles p on p.id = c.delegado_id and lower(trim(p.nombre)) = lower(trim(h->>'usuario'))
  where h->>'fecha' ~ '^\d{4}-\d\d-\d\dT' group by 1
  on conflict(id) do update set ultima = greatest(a.ultima, excluded.ultima);
commit;
