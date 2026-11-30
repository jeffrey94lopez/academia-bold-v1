-- El resumen diario lista los vacíos rotos con su diagnóstico.
--
-- Por qué: el correo diario solo decía "N resueltos siguen fallando", un número
-- sin nombre. Quien lo leía tenía que entrar al panel para saber cuáles eran y
-- por qué estaban rotos (lección borrada, apagada, sin embedding o que el bot
-- no recupera).
--
-- Qué cambia: `analytics_vacios_resumen_diario()` agrega la clave `rotos`, un
-- arreglo de { titulo, diagnostico, preguntas_desde_cierre } ordenado por
-- preguntas_desde_cierre descendente y luego por título. `diagnostico` sigue el
-- mismo orden de chequeos que `diagnosticoReincidente` en js/gap-lifecycle.js:
-- sin_leccion, leccion_apagada, sin_embedding y, si no, sigue_fallando.
--
-- `reincidentes` y `reincidentes_corregidos` se conservan con el mismo
-- significado; `reincidentes` es el conteo de la misma lista `rotos`.
-- `nuevos_24h`, `urgentes` y `en_silencio` no cambian.
--
-- Ejecutar UNA sola vez en el SQL Editor del proyecto Supabase.

-- ── Resumen del aviso diario (n8n) ───────────────────────────────────────────
-- COPIA de la versión vigente (add_reincidencia_tras_embedding.sql, sección 3)
-- con el CTE `reinc` ampliado y la clave `rotos`.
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
           -- Mismo orden que diagnosticoReincidente (js/gap-lifecycle.js).
           case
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
