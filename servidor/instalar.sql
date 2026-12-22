-- Desgaste por foto: equipo compartido y avisos por correo.
-- Pegar completo en Supabase > SQL Editor y pulsar Run. Se puede ejecutar más de una vez sin perder datos.
-- Al terminar muestra el código para unirse al equipo. La primera persona que lo use queda como administradora.

create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;
create schema if not exists privado;            -- no se publica en la API
revoke all on schema privado from public, anon, authenticated;

-- ---------- tablas ----------
create or replace function privado.codigo_nuevo() returns text language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
$$;

create table if not exists public.equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null default 'Mi equipo',
  codigo text not null unique default privado.codigo_nuevo()
);
create table if not exists public.miembros (
  usuario_id uuid primary key references auth.users (id) on delete cascade,
  equipo_id uuid not null references public.equipos (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  admin boolean not null default false,
  avisos boolean not null default true,
  creado timestamptz not null default now()
);
create table if not exists public.inspecciones (
  equipo_id uuid not null references public.equipos (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,60}$'),
  autor uuid default auth.uid() references auth.users (id) on delete set null,
  datos jsonb not null check (jsonb_typeof(datos) = 'object' and pg_column_size(datos) < 20000),
  estado text not null check (estado in ('none', 'ok', 'plan', 'odd', 'critical', 'change')),
  sin_aviso boolean not null default false,     -- inspecciones antiguas que se suben al unirse
  recibida timestamptz not null default now(),
  primary key (equipo_id, id)
);
create table if not exists privado.correo (
  unico boolean primary key default true check (unico),
  remitente text not null,
  enlace text not null
);
create table if not exists privado.avisos (
  id bigint generated always as identity primary key,
  equipo_id uuid references public.equipos (id) on delete cascade,
  mensaje jsonb not null,
  peticion bigint,                              -- número de envío en pg_net
  intentos int not null default 0,
  estado text not null default 'enviando' check (estado in ('enviando', 'enviado', 'error')),
  detalle text,
  creado timestamptz not null default now()
);

-- ---------- quién soy ----------
create or replace function public.mi_equipo() returns uuid language sql stable security definer set search_path = '' as $$
  select equipo_id from public.miembros where usuario_id = auth.uid()
$$;
create or replace function public.soy_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select admin from public.miembros where usuario_id = auth.uid()), false)
$$;

-- ---------- permisos: cada persona ve solo su equipo ----------
alter table public.equipos enable row level security;
alter table public.miembros enable row level security;
alter table public.inspecciones enable row level security;
revoke all on public.equipos, public.miembros, public.inspecciones from public, anon, authenticated;
grant select, delete on public.inspecciones to authenticated;
grant insert (equipo_id, id, datos, estado, sin_aviso) on public.inspecciones to authenticated;

drop policy if exists "ver las de mi equipo" on public.inspecciones;
create policy "ver las de mi equipo" on public.inspecciones for select to authenticated using (equipo_id = (select public.mi_equipo()));
drop policy if exists "guardar en mi equipo" on public.inspecciones;
create policy "guardar en mi equipo" on public.inspecciones for insert to authenticated with check (equipo_id = (select public.mi_equipo()) and autor = (select auth.uid()));
drop policy if exists "borrar las mías o ser admin" on public.inspecciones;
create policy "borrar las mías o ser admin" on public.inspecciones for delete to authenticated
  using (equipo_id = (select public.mi_equipo()) and (autor = (select auth.uid()) or (select public.soy_admin())));

-- Fotos: carpeta privada, una subcarpeta por equipo.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('fotos', 'fotos', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;
drop policy if exists "desgaste ver fotos" on storage.objects;
create policy "desgaste ver fotos" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.mi_equipo())::text);
drop policy if exists "desgaste subir fotos" on storage.objects;
create policy "desgaste subir fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.mi_equipo())::text);
drop policy if exists "desgaste borrar fotos" on storage.objects;
create policy "desgaste borrar fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and (storage.foldername(name))[1] = (select public.mi_equipo())::text
    and (owner_id = (select auth.uid())::text or (select public.soy_admin())));

-- ---------- acciones de la app ----------
create or replace function public.unirse(p_codigo text, p_nombre text) returns void language plpgsql security definer set search_path = '' as $$
declare e uuid;
begin
  if auth.uid() is null then raise exception 'Primero entra con tu cuenta.'; end if;
  select id into e from public.equipos where codigo = upper(regexp_replace(p_codigo, '\s', '', 'g')) for update;
  if e is null then raise exception 'Ese código no corresponde a ningún equipo.'; end if;
  insert into public.miembros (usuario_id, equipo_id, nombre, admin)
    values (auth.uid(), e, left(trim(p_nombre), 80), not exists (select 1 from public.miembros where equipo_id = e and admin))
    on conflict (usuario_id) do nothing;
end $$;

create or replace function public.mi_estado() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'equipo', e.id, 'nombre', e.nombre, 'admin', yo.admin, 'avisos', yo.avisos,
    'codigo', case when yo.admin then e.codigo end,
    'miembros', (select jsonb_agg(jsonb_build_object('id', m.usuario_id, 'nombre', m.nombre, 'correo', u.email, 'admin', m.admin, 'avisos', m.avisos) order by m.creado)
                 from public.miembros m join auth.users u on u.id = m.usuario_id where m.equipo_id = e.id),
    'version', (select count(*) || '/' || coalesce(max(i.recibida)::text, '') from public.inspecciones i where i.equipo_id = e.id),
    'correo', case when not exists (select 1 from privado.correo) then 'falta'
                   when (select a.estado from privado.avisos a where a.equipo_id = e.id order by a.id desc limit 1) = 'error' then 'error' else 'listo' end)
  from public.miembros yo join public.equipos e on e.id = yo.equipo_id where yo.usuario_id = auth.uid()
$$;

create or replace function public.recibir_avisos(p_si boolean) returns void language sql security definer set search_path = '' as $$
  update public.miembros set avisos = p_si where usuario_id = auth.uid()
$$;

-- Al quitar a alguien cambia el código, para que no pueda volver con el anterior.
create or replace function public.quitar_miembro(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare e uuid := public.mi_equipo();
begin
  if not public.soy_admin() then raise exception 'Solo la administración del equipo puede quitar personas.'; end if;
  if p_id = auth.uid() then raise exception 'No puedes quitarte a ti.'; end if;
  delete from public.miembros where usuario_id = p_id and equipo_id = e;
  if found then update public.equipos set codigo = privado.codigo_nuevo() where id = e; end if;
end $$;

-- ---------- correo ----------
create or replace function privado.html(t text) returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;')
$$;

create or replace function privado.enviar(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare a privado.avisos; clave text;
begin
  select * into a from privado.avisos where id = p_id for update;
  select decrypted_secret into clave from vault.decrypted_secrets where name = 'brevo_api_key';
  if clave is null then raise exception 'Falta la clave de Brevo.'; end if;
  update privado.avisos set intentos = intentos + 1, estado = 'enviando', detalle = null, peticion = net.http_post(
    url := 'https://api.brevo.com/v3/smtp/email', body := a.mensaje,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json', 'api-key', clave),
    timeout_milliseconds := 10000) where id = p_id;
end $$;

create or replace function privado.al_guardar() returns trigger language plpgsql security definer set search_path = '' as $$
declare previa text; c privado.correo; para jsonb; titulo text; quien text; medidas text; aviso bigint; d jsonb := new.datos;
begin
  if new.sin_aviso or new.estado not in ('critical', 'change') then return null; end if;
  -- Llegó tarde: ya hay una inspección más nueva de la misma pieza.
  if exists (select 1 from public.inspecciones i where i.equipo_id = new.equipo_id and i.id <> new.id
      and i.datos->>'pieza' is not distinct from d->>'pieza' and i.datos->>'equipo' is not distinct from d->>'equipo'
      and (i.datos->>'fecha', (i.datos->>'creado')::numeric) > (d->>'fecha', (d->>'creado')::numeric)) then return null; end if;
  select i.estado into previa from public.inspecciones i where i.equipo_id = new.equipo_id and i.id <> new.id
    and i.datos->>'pieza' is not distinct from d->>'pieza' and i.datos->>'equipo' is not distinct from d->>'equipo'
    order by i.datos->>'fecha' desc, (i.datos->>'creado')::numeric desc limit 1;
  if previa = new.estado or previa = 'change' then return null; end if; -- ya se avisó
  select * into c from privado.correo;
  if not found then return null; end if;
  select jsonb_agg(jsonb_build_object('email', u.email, 'name', m.nombre)) into para
    from public.miembros m join auth.users u on u.id = m.usuario_id where m.equipo_id = new.equipo_id and m.avisos;
  if para is null then return null; end if;
  select nombre into quien from public.miembros where usuario_id = new.autor;
  select string_agg(format('<li>%s: %s ± %s %s (límite %s)</li>', privado.html(m->>'nombre'), privado.html(replace(m->>'valor', '.', ',')), privado.html(replace(m->>'error', '.', ',')),
    case m->>'tipo' when 'area' then 'cm²' when 'rel' then '% de la nueva' else 'mm' end, coalesce(privado.html(replace(m->>'limite', '.', ',')), 'sin indicar')), '') into medidas
    from jsonb_array_elements(case jsonb_typeof(d->'medidas') when 'array' then d->'medidas' else '[]' end) m;
  titulo := case new.estado when 'change' then 'Límite superado: ' else 'Alerta crítica: ' end || left(concat_ws(', ', nullif(d->>'pieza', ''), nullif(d->>'equipo', '')), 120);
  insert into privado.avisos (equipo_id, mensaje) values (new.equipo_id, jsonb_build_object(
    'sender', jsonb_build_object('email', c.remitente, 'name', 'Desgaste por foto'), 'to', para, 'subject', titulo,
    'htmlContent', '<html><body style="font:16px/1.5 Arial,sans-serif;color:#14172b"><h2 style="color:#c2360a">' || privado.html(titulo) || '</h2><p>'
      || case new.estado when 'change' then 'La pieza pasó su límite de uso. Confirma con calibre y cámbiala.' else 'La pieza está llegando a su límite de uso o tiene una señal de cambio. Confirma con calibre y programa el cambio ya.' end || '</p>'
      || '<ul>' || coalesce(medidas, '') || '</ul>'
      || coalesce('<p><b>Señales marcadas:</b> ' || (select nullif(string_agg(privado.html(s), '; '), '') from jsonb_array_elements_text(case jsonb_typeof(d->'senales') when 'array' then d->'senales' else '[]' end) s) || '</p>', '')
      || '<p>Fecha: ' || privado.html(d->>'fecha') || '<br>Modelo: ' || coalesce(privado.html(nullif(d->>'modelo', '')), 'sin indicar') || '<br>Registró: ' || privado.html(coalesce(nullif(d->>'resp', ''), quien)) || '</p>'
      || '<p><a href="' || privado.html(c.enlace) || '#historial">Ver el historial</a></p>'
      || '<p style="color:#565b78;font-size:13px">Medida hecha por foto: no reemplaza una inspección. Puedes dejar de recibir estos avisos en la sección Equipo de la app.</p></body></html>'))
    returning id into aviso;
  begin
    perform privado.enviar(aviso);
  exception when others then update privado.avisos set estado = 'error', detalle = sqlerrm where id = aviso; end;
  return null;
exception when others then
  raise warning 'No se pudo preparar el aviso: %', sqlerrm; -- un problema con el correo nunca impide guardar la inspección
  return null;
end $$;
drop trigger if exists avisar on public.inspecciones;
create trigger avisar after insert on public.inspecciones for each row execute function privado.al_guardar();

-- La app la llama al sincronizar: anota el resultado de cada envío y reintenta los fallidos, hasta 3 veces.
create or replace function public.revisar_avisos() returns void language plpgsql security definer set search_path = '' as $$
declare a record;
begin
  for a in select v.id, v.intentos, v.estado, r.id as resp, r.status_code, coalesce(r.error_msg, r.content) as texto
      from privado.avisos v left join net._http_response r on r.id = v.peticion
      where v.equipo_id = public.mi_equipo() and v.creado > now() - interval '1 day' and v.estado <> 'enviado' for update of v skip locked loop
    if a.resp is not null and a.status_code between 200 and 299 then
      update privado.avisos set estado = 'enviado', detalle = null where id = a.id;
    elsif a.resp is not null or a.estado = 'error' then
      if a.resp is not null then update privado.avisos set estado = 'error', detalle = left(a.texto, 500) where id = a.id; end if;
      if a.intentos < 3 then
        begin perform privado.enviar(a.id);
        exception when others then update privado.avisos set estado = 'error', intentos = intentos + 1, detalle = sqlerrm where id = a.id; end;
      end if;
    end if;
  end loop;
end $$;

-- Se ejecuta una vez desde el SQL Editor: guarda la clave cifrada y envía un correo de prueba.
create or replace function privado.configurar_correo(p_clave text, p_remitente text, p_enlace text default 'https://simonpedro-r.github.io/app-desgaste/') returns text
language plpgsql security definer set search_path = '' as $$
declare s uuid; aviso bigint;
begin
  if p_clave !~ '^xkeysib-' then raise exception 'La clave de API de Brevo empieza con xkeysib-. La que empieza con xsmtpsib- es otra.'; end if;
  select id into s from vault.secrets where name = 'brevo_api_key';
  if s is null then perform vault.create_secret(p_clave, 'brevo_api_key'); else perform vault.update_secret(s, p_clave); end if;
  insert into privado.correo (remitente, enlace) values (p_remitente, p_enlace)
    on conflict (unico) do update set remitente = excluded.remitente, enlace = excluded.enlace;
  insert into privado.avisos (mensaje) values (jsonb_build_object('sender', jsonb_build_object('email', p_remitente, 'name', 'Desgaste por foto'),
    'to', jsonb_build_array(jsonb_build_object('email', p_remitente)), 'subject', 'Prueba: los avisos de desgaste funcionan',
    'htmlContent', '<html><body>Si lees esto, la app ya puede avisar por correo.</body></html>')) returning id into aviso;
  perform privado.enviar(aviso);
  return 'Listo. Revisa tu correo, también la carpeta de spam.';
end $$;

-- ---------- quién puede ejecutar qué ----------
revoke all on all functions in schema privado from public, anon, authenticated;
revoke all on function public.mi_equipo(), public.soy_admin(), public.unirse(text, text), public.mi_estado(), public.recibir_avisos(boolean), public.quitar_miembro(uuid), public.revisar_avisos() from public, anon;
grant execute on function public.mi_equipo(), public.soy_admin(), public.unirse(text, text), public.mi_estado(), public.recibir_avisos(boolean), public.quitar_miembro(uuid), public.revisar_avisos() to authenticated;

insert into public.equipos (nombre) select 'Mi equipo' where not exists (select 1 from public.equipos);
select nombre as equipo, codigo as "código para unirse" from public.equipos;
