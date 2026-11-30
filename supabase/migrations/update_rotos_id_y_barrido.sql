-- `rotos` del resumen diario: id del vacío y diagnóstico para los cerrados por barrido.
--
-- Por qué: (1) el correo no podía enlazar al vacío, así que corregir un roto
-- obligaba a buscarlo a mano en el panel; (2) un vacío sin lección enlazada se
-- diagnosticaba siempre como "sin lección", pero los que cerró el barrido de
-- scripts/sql/ (resuelto_por 'barrido ...') nunca tuvieron lección ligada: el bot
-- ya los respondía. Para esos la corrección es probar la pregunta en el bot, no
-- enlazar una lección.
--
-- Qué cambia: cada elemento de `rotos` suma `id` (uuid del vacío, para el enlace
-- admin.html#gaps/<id>) y `diagnostico` gana el valor `cerrado_por_barrido`:
-- sin lección y `resuelto_por` empieza por 'barrido'. El resto del orden de
-- chequeos no cambia (sin_leccion, leccion_apagada, sin_embedding,
-- sigue_fallando), y sigue siendo el mismo de `diagnosticoReincidente` en
-- js/gap-lifecycle.js. Qué cuenta como "roto" tampoco cambia.
--
-- Reemplaza la función de add_rotos_resumen_diario.sql: aplicar DESPUÉS de esa.
-- Ejecutar UNA sola vez en el SQL Editor del proyecto Supabase.

-- ── Resumen del aviso diario (n8n) ───────────────────────────────────────────
-- COPIA de la versión vigente (add_rotos_resumen_diario.sql) con `id` en `rotos`
-- y el diagnóstico `cerrado_por_barrido`.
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
           v.titulo,
           -- Preguntas posteriores al cierre (no al último embedding): es lo que
           -- muestra el correo como "preguntaron N veces desde que se resolvió".
           (select count(*) from bot_vacios_preguntas p
             where p.vacio_id = v.id
               and p.created_at > v.resuelto_at) as desde_cierre,
           exists (select 1 from bot_vacios_preguntas p
                    where p.vacio_id = v.id
                      and p.created_at > greatest(v.resuelto_at,
                                                  coalesce(l.embedding_updated_at, v.resuelto_at))
           ) as sigue_fallando,
           (l.id is not null and (l.embedding is null or l.embedding_updated_at is null
                                  or l.active is false)) as leccion_rota,
           -- Mismo orden que diagnosticoReincidente (js/gap-lifecycle.js). El barrido
           -- va antes que sin_leccion: es el mismo caso, con otra corrección.
           case
             when l.id is null and coalesce(v.resuelto_por, '') like 'barrido%' then 'cerrado_por_barrido'
             when l.id is null then 'sin_leccion'
             when l.active is false then 'leccion_apagada'
             when l.embedding is null or l.embedding_updated_at is null then 'sin_embedding'
             else 'sigue_fallando'
           end as diagnostico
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
    'rotos',
      (select coalesce(jsonb_agg(jsonb_build_object(
                'id', id,
                'titulo', titulo,
                'diagnostico', diagnostico,
                'preguntas_desde_cierre', desde_cierre)
              order by desde_cierre desc, titulo), '[]'::jsonb)
         from reinc where sigue_fallando or leccion_rota),
    'en_silencio', (select (select max(started_at) from bodi_conversations where knowledge_gap is true)
                         > coalesce((select max(created_at) from bot_vacios_preguntas), '-infinity'::timestamptz)
                           + interval '6 hours')
  );
$$;
revoke execute on function public.analytics_vacios_resumen_diario() from public, anon;
grant  execute on function public.analytics_vacios_resumen_diario() to authenticated, service_role;
