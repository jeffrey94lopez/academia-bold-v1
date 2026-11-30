# Correo diario de vacíos — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rediseñar el correo diario de vacíos para que soporte vea primero lo roto, luego lo urgente y lo nuevo, con un botón que abre el panel Vacíos del admin.

**Architecture:** La RPC `analytics_vacios_resumen_diario` suma una lista `rotos` con diagnóstico. El código del nodo "Armar correo" de n8n vive en un archivo fuente legible (`n8n/armar-correo-vacios.js`) que un script inyecta en el JSON del workflow; las pruebas ejecutan ese código con datos de ejemplo. El admin lee `#gaps` con una función pura y abre el panel.

**Tech Stack:** SQL (Supabase), JS vanilla (módulos ES), n8n Code node, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-30-correo-diario-vacios-design.md`

## Global Constraints

- Tests: `node --test tests/*.test.mjs` (no `node --test tests/`).
- Ramas: todo en `sandbox`. Nada a `master` sin la puerta de seguridad y sin que el usuario lo pida.
- Las migraciones se aplican a mano en Supabase; el workflow se reimporta a mano en n8n. Avisar al usuario de ambas.
- Commits en español, `tipo(alcance): descripcion` en minúsculas, con el pie `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- El código del nodo de n8n y el asunto van en ASCII sin tildes; el HTML usa entidades (`&oacute;`, `&iacute;`).
- Todo texto dinámico en el HTML pasa por `esc`.
- Enlace del botón: `https://academia.localizadoc.com/admin.html#gaps`.
- Orden de secciones: rotos, urgentes, nuevos, ya corregidos. Secciones vacías no se pintan. El aviso de "registro roto" va arriba de todo.
- Se envía si hay rotos, urgentes, nuevos o registro roto. Los ya corregidos no disparan el envío.
- Sin enlaces por fila, sin cambiar horario ni destinatarios.

## Review Focus

- RPC vieja (sin `rotos`) con `reincidentes > 0`: el correo no se rompe y avisa con el conteo (Task 2).
- Títulos con `<`, `&` o comillas: salen escapados (Task 2).
- Solo "ya corregidos", sin nada más: no se envía (Task 2).
- `diagnostico` con un valor desconocido: la fila sale con un texto genérico, sin romper (Task 2).
- `#gaps` con el módulo de vacíos apagado, o hash distinto: no abre el panel (Task 3).

---

## File Structure

- `supabase/migrations/add_rotos_resumen_diario.sql` — nueva versión de la RPC (Task 1).
- `n8n/armar-correo-vacios.js` — cuerpo del nodo "Armar correo" (fuente única) (Task 2).
- `n8n/sync-correo.mjs` — inyecta ese archivo en `n8n/resumen-diario-vacios.json` (Task 2).
- `tests/correo-vacios.test.mjs` — ejecuta el código del nodo con fixtures (Task 2).
- `js/admin-hash.js` y `tests/admin-hash.test.mjs` — resolución del hash (Task 3).
- `js/admin.js` — usa la función en `init` (Task 3).

---

### Task 1: RPC con la lista `rotos`

**Files:**
- Create: `supabase/migrations/add_rotos_resumen_diario.sql`

**Interfaces:**
- Produces: `analytics_vacios_resumen_diario()` devuelve, además de lo actual, `rotos`: arreglo de `{ titulo: text, diagnostico: text, preguntas_desde_cierre: int }`. `diagnostico` es uno de `sin_leccion`, `leccion_apagada`, `sin_embedding`, `sigue_fallando`. `reincidentes` y `reincidentes_corregidos` se conservan.

- [ ] **Step 1: Escribir la migración**

Copia de la función vigente en `add_reincidencia_tras_embedding.sql` (sección 3), con el CTE `reinc` ampliado con `titulo`, `desde_cierre` (preguntas posteriores a `resuelto_at`) y `diagnostico`. El `case` sigue el orden de `diagnosticoReincidente` en `js/gap-lifecycle.js`: sin lección (`l.id is null`), lección apagada (`l.active is false`), sin embedding (`l.embedding is null or l.embedding_updated_at is null`), y si no, `sigue_fallando`. `rotos` lista los que cumplen `sigue_fallando or leccion_rota`, ordenados por `desde_cierre` descendente y luego título; `reincidentes` es el conteo de esa misma lista. Mantener `security definer`, `set search_path = public`, `revoke ... from public, anon` y `grant ... to authenticated, service_role`. Cabecera con el porqué y "Ejecutar UNA sola vez en el SQL Editor".

- [ ] **Step 2: Revisar contra la versión vigente**

Run: `git diff --no-index supabase/migrations/add_reincidencia_tras_embedding.sql supabase/migrations/add_rotos_resumen_diario.sql`
Expected: solo difieren la cabecera, el CTE `reinc` ampliado y las claves `rotos`/`reincidentes`; `nuevos_24h`, `urgentes` y `en_silencio` idénticos.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/add_rotos_resumen_diario.sql
git commit -m "feat(vacios): el resumen diario lista los vacios rotos con su diagnostico"
```

La verificación contra datos reales la corre el usuario al aplicarla (ver Task 4).

---

### Task 2: Correo nuevo (código del nodo, sincronización y pruebas)

**Files:**
- Create: `n8n/armar-correo-vacios.js`, `n8n/sync-correo.mjs`, `tests/correo-vacios.test.mjs`
- Modify: `n8n/resumen-diario-vacios.json` (solo el campo `jsCode` del nodo "Armar correo", vía el script)

**Interfaces:**
- Consumes: forma de la RPC de Task 1 (`rotos`, `reincidentes`, `reincidentes_corregidos`, `nuevos_24h`, `urgentes`, `en_silencio`).
- Produces: el código del nodo recibe `$json` y devuelve `[{ json: { enviar: boolean, subject: string, html: string } }]`. `sync-correo.mjs` reescribe el `jsCode` del JSON con el contenido del archivo, conservando indentación de 1 espacio y los saltos de línea del archivo (CRLF si los tenía).

- [ ] **Step 1: Escribir las pruebas que fallan** (`tests/correo-vacios.test.mjs`)

Helper `correr(payload)`: lee `n8n/resumen-diario-vacios.json`, toma el `jsCode` del nodo con `jsCode`, lo ejecuta con `new Function('$json', code)` y devuelve `[0].json`. Pruebas, con nombre y aserciones:
- `sin nada que contar no se envia`: payload vacío y con solo `reincidentes_corregidos: 2` → `enviar === false`.
- `solo vacios rotos si se envia y el asunto lo dice`: un `rotos` → `enviar === true`, `subject === 'BolBot: 1 vacio roto'`.
- `el asunto resume rotos, urgentes y nuevos con plurales`: 1 roto, 2 urgentes, 3 nuevos → `'BolBot: 1 vacio roto, 2 urgentes y 3 nuevos'`; 2 rotos y 1 urgente → `'BolBot: 2 vacios rotos y 1 urgente'`.
- `registro roto solo`: `en_silencio: true` sin nada más → `subject === 'BolBot: el registro de vacios parece roto'`, y el html lo trae antes de cualquier otra sección.
- `el orden de las secciones es rotos, urgentes, nuevos, ya corregidos`: con las cuatro presentes, los `indexOf` de sus títulos crecen en ese orden.
- `cada diagnostico tiene su texto`: los cuatro códigos producen respectivamente `lecci&oacute;n enlazada`, `apagada`, `embedding`, `revisar umbral` en el html; un código desconocido produce `Revisar la lecci&oacute;n` y no lanza.
- `el html lleva los contadores, el boton y el pie`: contiene `Siguen rotos`, `Ya corregidos`, `href="https://academia.localizadoc.com/admin.html#gaps"`, `Abrir la bandeja`.
- `las secciones vacias no se pintan`: sin urgentes, el html no contiene `Urgentes`.
- `los titulos se escapan`: título `<script>a&b "x"</script>` → el html contiene `&lt;script&gt;` y `&amp;` y no contiene `<script>`.
- `una RPC vieja sin rotos no rompe`: `{ reincidentes: 2 }` sin `rotos` → `enviar === true` y el html menciona `2` vacíos que siguen preguntándose, sin lanzar.
- `tolera la RPC envuelta en array o en data`: `[payload]` y `{ data: payload }` dan el mismo `subject`.
- `el json y el archivo fuente no se desincronizan`: el `jsCode` del JSON es igual al contenido de `n8n/armar-correo-vacios.js`.

- [ ] **Step 2: Correr las pruebas y ver que fallan**

Run: `node --test tests/correo-vacios.test.mjs`
Expected: FAIL (falta el archivo fuente y el JSON todavía tiene el código viejo).

- [ ] **Step 3: Escribir `n8n/armar-correo-vacios.js`**

Cuerpo de un Code node (usa `$json`, termina con `return [...]`). Parte del código actual del nodo: conserva la normalización de `r` (array / `data`) y `esc`. Textos de diagnóstico: `sin_leccion` → "Sin lecci&oacute;n enlazada: no hay nada que recuperar"; `leccion_apagada` → "La lecci&oacute;n est&aacute; apagada"; `sigue_fallando` → "Siguen preguntando tras reindexar: revisar umbral"; `sin_embedding` → "La lecci&oacute;n no tiene embedding"; cualquier otro → "Revisar la lecci&oacute;n". Asunto: parte las cantidades no nulas de rotos, urgentes y nuevos con plural correcto y las une con `, ` y ` y ` antes de la última; solo registro roto usa el asunto propio. HTML con estilos en línea, tablas para los contadores y el diseño del spec (colores: rotos rojo, urgentes ámbar, nuevos neutro, corregidos gris). Si `rotos` no viene pero `reincidentes > 0`, una línea con el conteo en lugar de la lista.

- [ ] **Step 4: Escribir `n8n/sync-correo.mjs`**

Lee el archivo fuente y el JSON, reemplaza el `jsCode` del nodo "Armar correo", y reescribe el JSON con `JSON.stringify(obj, null, 1)` respetando CRLF si el original lo usaba y sin salto final extra. Debe ser idempotente.

- [ ] **Step 5: Sincronizar y correr las pruebas**

Run: `node n8n/sync-correo.mjs && node --test tests/correo-vacios.test.mjs`
Expected: PASS. Run: `git diff --stat n8n/resumen-diario-vacios.json` → solo cambia la línea de `jsCode`.

- [ ] **Step 6: Suite completa y commit**

Run: `node --test tests/*.test.mjs`
Expected: PASS, 0 fallos.

```bash
git add n8n tests/correo-vacios.test.mjs
git commit -m "feat(vacios): correo diario rediseñado con secciones por prioridad y boton al panel"
```

---

### Task 3: El admin abre el panel Vacíos con `#gaps`

**Files:**
- Create: `js/admin-hash.js`, `tests/admin-hash.test.mjs`
- Modify: `js/admin.js` (`init`, alrededor de la línea 262)

**Interfaces:**
- Produces: `panelDesdeHash(hash: string, opciones: { gapsOn: boolean }): string | null` — devuelve `'gaps'` solo si `hash === '#gaps'` y `gapsOn` es verdadero; si no, `null`.

- [ ] **Step 1: Escribir las pruebas que fallan** (`tests/admin-hash.test.mjs`)
- `#gaps` con `gapsOn: true` → `'gaps'`.
- `#gaps` con `gapsOn: false` → `null`.
- `''`, `'#'`, `'#otro'`, `'#GAPS'`, `undefined` → `null`.

- [ ] **Step 2: Verlas fallar**

Run: `node --test tests/admin-hash.test.mjs`
Expected: FAIL (el módulo no existe).

- [ ] **Step 3: Implementar `panelDesdeHash` en `js/admin-hash.js`**

Comparación exacta, sin normalizar mayúsculas. Módulo puro, sin DOM.

- [ ] **Step 4: Verlas pasar**

Run: `node --test tests/admin-hash.test.mjs`
Expected: PASS.

- [ ] **Step 5: Usarla en `init` de `js/admin.js`**

Importar `panelDesdeHash`. Tras `aplicarModuloGaps(gapsOn)`, si `panelDesdeHash(location.hash, { gapsOn })` devuelve un panel, llamar a `switchPanel` con él (el hash gana sobre `admin_panel` guardado) y limpiar el hash con `history.replaceState(null, '', location.pathname + location.search)`; si no, conservar la lógica actual del panel guardado. El login hace `location.reload()`, que conserva el hash, así que no hace falta guardarlo antes.

- [ ] **Step 6: Suite completa y commit**

Run: `node --test tests/*.test.mjs`
Expected: PASS, 0 fallos.

```bash
git add js/admin-hash.js js/admin.js tests/admin-hash.test.mjs
git commit -m "feat(admin): admin.html#gaps abre el panel de vacios del bot"
```

---

### Task 4: Verificación en navegador y entrega

**Files:** ninguno nuevo.

- [ ] **Step 1: Probar el hash en el navegador real**

Servidor: `npx serve -l 4173 .` y abrir `http://localhost:4173/admin.html#gaps` con sesión iniciada y el módulo de vacíos encendido. Expected: abre el panel Vacíos y la URL queda sin hash. Con el módulo apagado: abre el panel guardado o Inicio.

- [ ] **Step 2: Renderizar el correo de ejemplo**

Con un script de una línea que ejecute el código del nodo con un payload de ejemplo y guarde el `html` en el directorio temporal, abrirlo en el navegador. Expected: coincide con el mockup aprobado (contadores, orden de secciones, botón, pie).

- [ ] **Step 3: Entregar al usuario**

Informar, en este orden: (1) aplicar `add_rotos_resumen_diario.sql` en Supabase y correr `select analytics_vacios_resumen_diario() -> 'rotos'` (debe listar los vacíos rotos, hoy uno: "aplicar descuentos individuales…" con `sin_leccion`); (2) reimportar `n8n/resumen-diario-vacios.json` en n8n; (3) el enlace del botón solo funciona en producción tras el merge a `master`. No hacer merge ni push a `master` sin que el usuario lo pida.
