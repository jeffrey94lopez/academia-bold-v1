-- Reincidencia de vacíos medida contra el último embedding de la lección.
--
-- Por qué: "resuelto que sigue preguntándose" contaba CUALQUIER pregunta
-- posterior a resuelto_at. Si resolvías el vacío, alguien preguntaba antes de que
-- indexaras la lección y después reindexabas, la pregunta vieja seguía contando:
-- el aviso diario y el panel marcaban como roto algo que ya estaba corregido, y
-- solo se apagaba volviendo a Resolver.
--
-- Qué cambia: se agrega una segunda medida, `preguntas_desde_embedding`, que
-- cuenta solo las preguntas llegadas DESPUÉS de max(resuelto_at, embedding de la
-- lección). `preguntas_desde_cierre` queda igual (el panel la sigue usando para
-- decidir quién entra a la franja). Lo que dice "el bot sigue sin recuperar la
-- lección" es la nueva.
--
-- Si la lección no tiene embedding (null) no se puede afirmar que esté corregido:
-- la medida nueva coincide con la vieja y se expone `leccion_sin_embedding`.
--
-- Todo son claves AGREGADAS a lo que ya devolvían las RPC. Lo único que cambia de
-- significado es `resueltos_que_vuelven` (salud) y `reincidentes` (resumen
-- diario): ahora cuentan solo los que siguen fallando de verdad. Los corregidos
-- salen aparte, en `resueltos_ya_corregidos` y `reincidentes_corregidos`.
--
-- Ejecutar UNA sola vez en el SQL Editor del proyecto Supabase.

-- ── 1. Lista de vacíos ───────────────────────────────────────────────────────
-- COPIA de la versión vigente (add_identidad_comercio_vacios.sql) + 4 claves.
drop function if exists public.analytics_bot_vacios(text, text, text, int);
create or replace function public.analytics_bot_vacios(
  p_estado    text default 'pendiente',
  p_vertical  text default null,
  p_categoria text default null,
  p_limit     int  default 100
) returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.preguntas_total desc, r.ultima_vez desc), '[]'::jsonb)
  from (
    select v.id, v.titulo, v.categoria, v.vertical, v.plataforma, v.estado,
           v.motivo_descarte, v.nota_descarte, v.leccion_id, l.titulo as leccion_titulo,
           v.preguntas_total, v.primera_vez, v.ultima_vez, v.resuelto_at, v.resuelto_por,
           (select count(*) from bot_vacios_preguntas p
             where p.vacio_id = v.id
               and v.resuelto_at is not null
               and p.created_at > v.resuelto_at) as preguntas_desde_cierre,
           -- Solo las que llegaron DESPUÉS de reindexar la lección. Si la
           -- lección no tiene fecha de embedding, coincide con la anterior.
           (select count(*) from bot_vacios_preguntas p
             where p.vacio_id = v.id
               and v.resuelto_at is not null
               and p.created_at > greatest(v.resuelto_at,
                                           coalesce(l.embedding_updated_at, v.resuelto_at))
           ) as preguntas_desde_embedding,
           l.embedding_updated_at as leccion_embedding_at,
           -- Sin vector o sin fecha: el bot no puede encontrarla (o no se sabe).
           (l.id is not null
            and (l.embedding is null or l.embedding_updated_at is null)) as leccion_sin_embedding,
           l.active as leccion_activa,
           (select count(distinct c.account_id)
              from bot_vacios_preguntas p
              join bodi_conversations c on c.id = p.conversation_id
             where p.vacio_id = v.id and c.account_id is not null) as comercios
      from bot_vacios v
      left join lecciones l on l.id = v.leccion_id
     where (p_estado    is null or v.estado = p_estado)
       and (p_vertical  is null or v.vertical = p_vertical)
       and (p_categoria is null or v.categoria = p_categoria)
     order by v.preguntas_total desc, v.ultima_vez desc
     limit p_limit
  ) r;
$$;
revoke execute on function public.analytics_bot_vacios(text, text, text, int) from public, anon;
grant  execute on function public.analytics_bot_vacios(text, text, text, int) to authenticated;

-- ── 2. Salud de la bandeja (badge e Inicio) ──────────────────────────────────
-- COPIA de la versión vigente (add_inicio_contadores.sql). `resueltos_que_vuelven`
-- pasa a contar solo los que siguen fallando tras el último embedding, o cuya
-- lección está apagada o sin embedding (ahí el bot no puede recuperarla).
drop function if exists public.analytics_vacios_salud();
create or replace function public.analytics_vacios_salud()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with reinc as (
    select v.id,
           exists (select 1 from bot_vacios_preguntas p
                    where p.vacio_id = v.id
                      and p.created_at > greatest(v.resuelto_at,
                                                  coalesce(l.embedding_updated_at, v.resuelto_at))
           ) as sigue_fallando,
           (l.id is not null and (l.embedding is null or l.embedding_updated_at is null
                                  or l.active is false)) as leccion_rota
      from bot_vacios v
      left join lecciones l on l.id = v.leccion_id
     where v.estado = 'resuelto' and v.resuelto_at is not null
       and exists (select 1 from bot_vacios_preguntas p
                    where p.vacio_id = v.id and p.created_at > v.resuelto_at)
  )
  select jsonb_build_object(
    'pendientes',  (select count(*) from bot_vacios where estado = 'pendiente'),
    'incidentes',  (select count(*) from bot_vacios where estado = 'incidente'),
    'solicitudes', (select count(*) from bot_vacios where estado = 'solicitud'),
    'descartados', (select count(*) from bot_vacios where estado = 'descartado'),
    'resueltos',   (select count(*) from bot_vacios where estado = 'resuelto'),
    'resueltos_que_vuelven',
      (select count(*) from reinc where sigue_fallando or leccion_rota),
    -- Preguntaron después de resolver, pero ya reindexaste: probablemente
    -- arreglado. Se muestra aparte para que no alarme.
    'resueltos_ya_corregidos',
      (select count(*) from reinc where not (sigue_fallando or leccion_rota)),
    'sin_clasificar', (select count(*) from bot_vacios_preguntas where vacio_id is null),
    'ultimo_gap_conversacion',
      (select max(started_at) from bodi_conversations where knowledge_gap is true),
    'ultima_pregunta_registrada',
      (select max(created_at) from bot_vacios_preguntas)
  );
$$;
revoke execute on function public.analytics_vacios_salud() from public, anon;
grant  execute on function public.analytics_vacios_salud() to authenticated;

-- ── 3. Resumen del aviso diario (n8n) ────────────────────────────────────────
-- COPIA de la versión vigente (create_analytics_vacios_resumen_diario.sql).
drop function if exists public.analytics_vacios_resumen_diario();
create or replace function public.analytics_vacios_resumen_diario()
returns jsonb
language sql stable security definer set search_path = public
as $$
  with umbral as (
    select coalesce((select value::int from app_settings
                      where key = 'gap_umbral_urgencia' and env = 'prod'
                        and value ~ '^[0-9]+$' limit 1), 5) as n
  ),
  reinc as (
    select v.id,
           exists (select 1 from bot_vacios_preguntas p
                    where p.vacio_id = v.id
                      and p.created_at > greatest(v.resuelto_at,
                                                  coalesce(l.embedding_updated_at, v.resuelto_at))
           ) as sigue_fallando,
           (l.id is not null and (l.embedding is null or l.embedding_updated_at is null
                                  or l.active is false)) as leccion_rota
      from bot_vacios v
      left join lecciones l on l.id = v.leccion_id
     where v.estado = 'resuelto' and v.resuelto_at is not null
       and exists (select 1 from bot_vacios_preguntas p
                    where p.vacio_id = v.id and p.created_at > v.resuelto_at)
  )
  select jsonb_build_object(
    'nuevos_24h', (select coalesce(jsonb_agg(jsonb_build_object(
                            'titulo', titulo, 'preguntas', preguntas_total) order by preguntas_total desc), '[]'::jsonb)
                     from bot_vacios
                    where estado = 'pendiente' and created_at > now() - interval '24 hours'),
    'urgentes',   (select coalesce(jsonb_agg(jsonb_build_object(
                            'titulo', titulo, 'preguntas', preguntas_total) order by preguntas_total desc), '[]'::jsonb)
                     from bot_vacios, umbral
                    where estado = 'pendiente' and preguntas_total >= umbral.n),
    'reincidentes',
      (select count(*) from reinc where sigue_fallando or leccion_rota),
    'reincidentes_corregidos',
      (select count(*) from reinc where not (sigue_fallando or leccion_rota)),
    'en_silencio', (select (select max(started_at) from bodi_conversations where knowledge_gap is true)
                         > coalesce((select max(created_at) from bot_vacios_preguntas), '-infinity'::timestamptz)
                           + interval '6 hours')
  );
$$;
revoke execute on function public.analytics_vacios_resumen_diario() from public, anon;
grant  execute on function public.analytics_vacios_resumen_diario() to authenticated, service_role;
