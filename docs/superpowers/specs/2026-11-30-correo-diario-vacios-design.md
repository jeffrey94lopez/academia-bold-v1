# Correo diario de vacíos del bot — rediseño

Fecha: 2026-11-30 · Estado: aprobado

## Intención

Lo lee el equipo de soporte cada mañana para decidir qué atender hoy. El correo actual
cuenta lo que pasó pero no dice qué hacer primero ni por qué: los reincidentes salen
como un número suelto, no se nombran, y nunca disparan el envío por sí solos. Quien lo
abre tiene que entrar al admin y buscar a mano.

## Objetivos

- En dos segundos se sabe si hay que abrir el correo (contadores arriba).
- Lo que requiere acción va primero: **rotos → urgentes → nuevos**; los ya corregidos
  van al final, en gris.
- Cada vacío roto se nombra con su diagnóstico (sin lección enlazada, lección apagada,
  sin embedding, siguen preguntando tras reindexar), con los mismos textos del panel.
- Un botón lleva al panel Vacíos del admin.
- El asunto resume lo que hay: "BolBot: 1 vacío roto y 2 urgentes".

## No objetivos

- Enlaces por fila en urgentes y nuevos: no se pueden atender a ciegas y son
  pendientes, no correcciones. (Los resueltos que siguen fallando sí llevan enlace;
  ver "Actualización 2026-11-30" al final.)
- Cambiar horario (8:00), destinatarios o la cuenta de Gmail.
- Cambiar el criterio de qué es "roto" (ya definido en `add_reincidencia_tras_embedding.sql`).

## Anti-objetivos

- Un correo que se envíe todos los días sin novedades (se ignora en una semana).
- Que los "ya corregidos" disparen el envío o alarmen: informan, no piden acción.

## Enfoques considerados (enlaces)

- **A.** Un enlace a `admin.html`. No toca el admin; soporte navega cada día.
- **B. (elegido)** Enlace a `admin.html#gaps`; el admin abre el panel Vacíos al leer el hash.
  Ahorra casi todos los clics con un cambio mínimo.
- **C.** Un enlace por fila (`#gaps/<id>`). Necesita ids en la RPC y abrir el detalle por id;
  el más caro y el que más puede fallar. Se puede añadir luego sobre B.

## Diseño

**Contenido del correo** (mockup aprobado en la conversación):
1. Cabecera: "Bandeja de vacíos" y la fecha.
2. Cuatro contadores: siguen fallando, urgentes, nuevos, ya corregidos.
3. "Resueltos que siguen fallando": una fila por vacío con título y diagnóstico.
4. "Urgentes · cruzaron el umbral": `N× título`.
5. "Nuevos en las últimas 24 horas": `N× título`.
6. "Probablemente ya corregidos · N": una línea gris que explica que hay que volver a
   Resolverlos para apagar el aviso.
7. Botón "Abrir la bandeja" y el pie "Solo se envía cuando hay novedades".
Las secciones vacías no se pintan. El aviso de "registro roto" sigue arriba de todo.

**RPC** `analytics_vacios_resumen_diario` (migración nueva): se agrega `rotos`, un arreglo con
`titulo`, `diagnostico` y `preguntas_desde_cierre` de cada resuelto que sigue roto. Se
conservan `reincidentes` y `reincidentes_corregidos` (compatibilidad con el workflow
actual). El diagnóstico se calcula en SQL con el mismo orden que `diagnosticoReincidente`
en `js/gap-lifecycle.js`: sin lección, lección apagada, sin embedding, sigue fallando.

**Workflow n8n** (`n8n/resumen-diario-vacios.json`, nodo "Armar correo"):
- Se envía si hay rotos, urgentes, nuevos o registro roto.
- Asunto por prioridad, con plurales correctos.
- HTML con estilos en línea (los clientes de correo no leen CSS externo).
- Todo texto dinámico pasa por `esc`.

**Admin**: al cargar, si el hash es `#gaps` y el módulo de vacíos está activo, abre el
panel Vacíos. La resolución del hash vive en una función pura con prueba.

## Restricciones

- Las migraciones se aplican a mano en Supabase; el workflow se reimporta a mano en n8n.
- El código del nodo de n8n evita tildes en el JSON actual; usar entidades HTML.
- Textos en español neutro; sentence case.

## Lo que queda al implementador

- Textos exactos de los diagnósticos en el correo (partir de los del panel).
- Colores y espaciado del HTML (seguir el mockup aprobado).
- Verificar que el hash `#gaps` sobreviva al inicio de sesión del admin si el usuario no
  tenía sesión abierta; si no sobrevive, guardarlo antes de redirigir.

## Verificación

- Prueba que ejecuta el código del nodo contra datos de ejemplo: solo rotos envía; sin
  nada no envía; asunto y secciones correctos; texto dinámico escapado.
- Prueba de la función pura del hash.
- Revisar el correo real de ejemplo antes de activar el workflow.

## Actualización 2026-11-30: enlace por vacío roto y cerrados por barrido

Pedido del usuario tras ver el primer correo real.

- **Enlace en cada resuelto que sigue fallando:** "Abrir y probar en el bot" lleva a
  `admin.html#gaps/<uuid>`, que abre el detalle del vacío (donde está "Probar en el
  bot" y "Resolver de nuevo…"). Solo los rotos; urgentes y nuevos siguen sin enlace
  propio. El id se valida como uuid tanto al armar el correo como al leer el hash.
- **Diagnóstico `cerrado_por_barrido`:** un vacío sin lección cuyo `resuelto_por`
  empieza por `barrido` no tiene un vínculo perdido; el bot ya lo respondía sin
  lección propia. Su corrección es probar la pregunta en el bot, no enlazar. Se
  separa de `sin_leccion` en la RPC (`update_rotos_id_y_barrido.sql`), el panel y el
  correo, con el mismo orden de chequeos.
- **Nombre de la sección:** "Resueltos que siguen fallando" (antes "Siguen rotos").
- **Admin:** `panelDesdeHash` acepta `#gaps/<uuid>`; `vacioDesdeHash` devuelve el id;
  la bandeja abre el detalle al terminar de pintar la lista, para que el render
  asíncrono no lo pise.
