-- APLICADO EN PRODUCCION el 2026-12-21
-- Geinser: seguridad y mejoras. Se puede ejecutar mas de una vez. No borra informacion.
begin;
-- 1. Historial de ejecuciones de mantenimiento
alter table public.mantenimientos add column if not exists historial jsonb not null default '[]'::jsonb;

-- 2. Solo un director ACTIVO tiene permisos de director
create or replace function public.es_director() returns boolean language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.perfiles where id = auth.uid() and rol = 'director' and activo is not false) $$;
create or replace function public.usuario_activo() returns boolean language sql security definer stable set search_path = public as $$
  select exists(select 1 from public.perfiles where id = auth.uid() and activo is not false) $$;

-- 3. Un delegado desactivado deja de ver edificios (y por lo tanto todo lo demas)
drop policy if exists "copropiedades_select" on public.copropiedades;
create policy "copropiedades_select" on public.copropiedades for select to authenticated
  using (public.es_director() or (delegado_id = auth.uid() and public.usuario_activo()));

-- 4. Nadie puede cambiarse a si mismo el rol, el estado ni el correo
create or replace function public.proteger_perfil() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.es_director()
     and (new.rol is distinct from old.rol or new.activo is distinct from old.activo or new.email is distinct from old.email or new.id is distinct from old.id) then
    raise exception 'Solo el director puede cambiar el rol, el estado o el correo';
  end if;
  return new;
end $$;
drop trigger if exists trg_proteger_perfil on public.perfiles;
create trigger trg_proteger_perfil before update on public.perfiles for each row execute function public.proteger_perfil();
drop policy if exists "perfiles_insert" on public.perfiles;
create policy "perfiles_insert" on public.perfiles for insert to authenticated with check (public.es_director());

-- 5. Funcion antigua que creaba usuarios incompletos: fuera de uso
do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'crear_delegado' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.firma);
  end loop; end $$;

-- 6. Archivos: solo usuarios activos listan, suben, cambian o borran
drop policy if exists "storage_select_auth" on storage.objects;
drop policy if exists "storage_insert_auth" on storage.objects;
drop policy if exists "storage_update_auth" on storage.objects;
drop policy if exists "storage_delete_auth" on storage.objects;
drop policy if exists "fotos_select" on storage.objects;
drop policy if exists "fotos_insert" on storage.objects;
drop policy if exists "fotos_update" on storage.objects;
drop policy if exists "fotos_delete" on storage.objects;
create policy "fotos_select" on storage.objects for select to authenticated using (bucket_id = 'geinser-fotos' and public.usuario_activo());
create policy "fotos_insert" on storage.objects for insert to authenticated with check (bucket_id = 'geinser-fotos' and public.usuario_activo());
create policy "fotos_update" on storage.objects for update to authenticated using (bucket_id = 'geinser-fotos' and (owner = auth.uid() or public.es_director()));
create policy "fotos_delete" on storage.objects for delete to authenticated using (bucket_id = 'geinser-fotos' and (owner = auth.uid() or public.es_director()));

-- 7. Consultas mas rapidas por edificio
do $$ declare t text; begin
  foreach t in array array['tareas','contratos','polizas','mantenimientos','cartera','pqrs','sgsst','obras','representacion_legal','servicios_publicos','cotizaciones'] loop
    execute format('create index if not exists %I on public.%I (copropiedad_id)', 'idx_' || t || '_cop', t);
  end loop; end $$;
commit;
