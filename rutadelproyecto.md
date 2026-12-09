# Ruta del proyecto — Academia Bold POS

Mapa completo del repo `jeffrey94lopez/academia-bold-v1`: qué hay, qué se publica en línea y cómo llega hasta allá.
Generado el 2026-12-09 desde `master` @ `f253512`. Lo marcado como **verificado** se comprobó contra el sitio real.

> Esto es una foto. Si cambian `vercel.json`, `.vercelignore` o `api/`, la sección "Qué está en línea" queda vieja.

---

## 1. Resumen en 30 segundos

- **Qué es:** portal "Bold POS AI Soporte": chat con **BolBot** (IA), lecciones y curso con examen, glosario y material de apoyo, **conversor de inventario**, **recorrido guiado** (simulador) y un **panel admin** con analytics.
- **Dónde corre:** https://academia.localizadoc.com (Vercel, proyecto `academia-bold-v1`). También se sirve en `academia-bold-v1.vercel.app` y el alias `…-git-master-….vercel.app`.
- **Cómo está hecho:** sitio estático (HTML + JS vanilla en módulos ES + Tailwind compilado en el build) + 3 funciones serverless (`api/`) que hacen de proxy hacia n8n. **No hay framework ni bundler**: el navegador carga los `.js` tal cual.
- **Datos:** Supabase, proyecto `academia-bold` (ref `tczcngfhuendmldafbrc`): Postgres + RLS + Auth + Storage + Realtime.
- **IA y automatización:** n8n (`n8n.mplasesores.com`). Los workflows viven **en n8n, no aquí**; el repo guarda copias.
- **Embebido en Bold POS:** el portal se abre como iframe dentro de `pos.bold.co` (y `pos.stg.bold.co` en staging).

```
 Navegador / iframe en pos.bold.co
        │  HTML + JS + CSS estáticos
        ▼
 ┌───────────────────────── Vercel (academia.localizadoc.com) ─────────────────────────┐
 │  estáticos (raíz del repo)      /api/chat   /api/embed   /api/purgar  (serverless)  │
 └───────────┬───────────────────────────┬─────────────┬───────────┬───────────────────┘
             │ supabase-js (anon + RLS)  │             │           │  x-api-key (N8N_API_KEY)
             ▼                           │             ▼           ▼
   Supabase tczcngfhuendmldafbrc         │        n8n.mplasesores.com
   Postgres · Auth · Storage · Realtime ◄┘        webhooks: bold-pos-chat · embed-lesson ·
             ▲                                     embed-text · inventario/purgar-con-ia
             │ (RPC / tablas)                      + cron: auto-eval (cada hora) y resumen diario
             └──────────── n8n también lee/escribe Supabase ───────────────────────────
```

---

## 2. Qué está en línea y cómo

### 2.1 Despliegue

| Dato | Valor |
|---|---|
| Hosting | Vercel, proyecto `academia-bold-v1` |
| Rama de producción | **`master`** — cada push despliega a producción |
| Rama de trabajo | **`sandbox`** (hoy 0 commits por delante de `master`, 6 por detrás) |
| Otras ramas remotas | `feature/bodi-chatbot`, `feature/lesson-block-editor`, `feature/v2`, `onboarding-simulador` |
| Build | `npx tailwindcss -i css/input.css -o css/tw.css --minify && node scripts/build-meta.js` |
| Carpeta publicada | `.` (la raíz del repo), filtrada por `.vercelignore` |
| Dominio propio | `academia.localizadoc.com` |
| Versión en producción | `version.json` → `f25351221d1d…` = **HEAD de `master`** (verificado 2026-12-09) |

**Qué hace el build** (`scripts/build-meta.js`), generando dos archivos que **no están en git**:

1. `version.json` con el SHA del commit. `js/live-updates.js` lo consulta (`/version.json`, sin caché) y recarga la sesión cuando hay un deploy nuevo.
2. `js/build-env.js` con `BUILD_ENV`: `"prod"` si `VERCEL_ENV=production`; en previews, el nombre de la rama. `js/env.js` lo usa para decidir en qué fila de `app_settings` se leen y escriben los toggles de módulos, así el sandbox no mueve interruptores de producción. Verificado en vivo: `BUILD_ENV = "prod"`.

Además se genera `css/tw.css` (Tailwind compilado, ignorado por git).

### 2.2 Rutas públicas

| URL | Archivo | Para qué |
|---|---|---|
| `/` | `index.html` → `js/main.js` | App principal: pestañas **Asistente (BolBot)**, **Lecciones**, **Recursos** y **Curso** (la de curso aparece al registrarse) |
| `/admin` | `admin.html` → `js/admin.js` | Panel de administración (rewrite en `vercel.json`). Login con Supabase Auth. Enlaces profundos: `#gaps`, `#gaps/<uuid>` |
| `/onboarding` | `onboarding.html` → `js/onboarding.js` | Recorrido guiado / simulador del POS (rewrite) |
| `/inventario.html` | `inventario.html` → `js/inv-pagina.js` | Conversor de inventario: la misma conversación del chat en página propia. Ya **no** se enlaza desde el inicio (commit `6017b1f`), pero la URL sigue viva |
| `/embed-test.html` | `embed-test.html` → `js/embed-test.js` | Verificador del `postMessage` que Bold debe enviar (para el equipo de Bold) |
| `/api/chat` | `api/chat.js` | Proxy al webhook del chat de n8n (Edge runtime) |
| `/api/embed` | `api/embed.js` | Proxy de indexación de lecciones/FAQ/glosario (exige sesión Supabase válida) |
| `/api/purgar` | `api/purgar.js` | Proxy del purgador con IA para inventario (solo en previews y producción) |
| `/version.json`, `/js/build-env.js`, `/css/tw.css` | generados en el build | Control de versión y entorno |

Las tres rutas `/api/*` respondieron **405** a un GET (solo aceptan POST): existen y están desplegadas (verificado).

### 2.3 Qué NO se publica (`.vercelignore`)

`outputDirectory` es `.`, así que sin esta lista Vercel serviría el repo entero. Se excluyen:

`.claude/` · `.env*` · `docs/` · `n8n/` · `supabase/` · `tests/` · `CLAUDE.md` · `README.md` · `rutadelproyecto.md` · `scripts/*` (menos `scripts/build-meta.js`)

Verificado en vivo: `/n8n/…`, `/supabase/migrations/…`, `/docs/…`, `/tests/…`, `/CLAUDE.md`, `/README.md` → **404**.

**Ojo, sí se publican** (no están en la lista, y dan 200): `tailwind.config.js`, `scripts/build-meta.js`, todo `js/`, `css/`, `vendor/`, `assets/`. `package.json` y `vercel.json` dan 404 porque Vercel los trata como config. `package-lock.json` y `.gitignore` no se probaron.

### 2.4 Cabeceras de seguridad (`vercel.json`)

Para todas las rutas: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (cámara, micrófono, geolocalización y pagos desactivados), HSTS de 2 años con `preload`, y una CSP:

- Scripts: `'self'`, `cdn.jsdelivr.net`, `cdn.quilljs.com`.
- Conexiones: `'self'` y `tczcngfhuendmldafbrc.supabase.co` (https y wss).
- `frame-ancestors *` en el sitio (para poder embeberse en Bold POS) y `frame-ancestors 'self'` en `/admin*`.

### 2.5 Variables de entorno (en Vercel, no en el repo)

| Variable | La usa | Para qué |
|---|---|---|
| `N8N_WEBHOOK_URL` | `api/chat.js`, `api/embed.js` | URL base del webhook de n8n |
| `N8N_API_KEY` | las tres funciones | Clave `x-api-key` hacia n8n; en `purgar.js` también firma el HMAC de la IP |
| `N8N_PURGA_URL` | `api/purgar.js` | Webhook del purgador de inventario |
| `VERCEL_ENV`, `VERCEL`, `VERCEL_GIT_COMMIT_SHA`, `VERCEL_GIT_COMMIT_REF` | build y `purgar.js` | Las inyecta Vercel |

Los valores no se documentan aquí. Sin `N8N_*` las funciones responden 500 "Not configured".

### 2.5b Secretos y claves públicas

- La **anon key** de Supabase va en `js/supabase.js` y se duplica en `api/embed.js`. Es pública por diseño; la seguridad real es **RLS**.
- La **service key** solo aparece como `SUPABASE_SERVICE_KEY` en `scripts/importar-guia-impresoras.mjs` (script local, no se publica, se lee de la variable de entorno).
- `.env*` está en `.gitignore`.

### 2.6 Dependencias externas en el navegador

- Fuente Montserrat (Google Fonts).
- `@supabase/supabase-js@2` desde `cdn.jsdelivr.net` (importado en `js/supabase.js`).
- Solo en `/admin`: Quill 1.3.7 y SortableJS 1.15.6 (jsDelivr; Quill también de `cdn.quilljs.com` en la CSP).
- Servido localmente desde `vendor/` (sin CDN): Lucide, SheetJS (`xlsx.full.min.js`), JsBarcode, qrcode-generator, JSZip y dos plantillas base `.xlsx` de Bold. Ver `vendor/README.md` (hashes y cómo rotar).

---

## 3. Mapa del repo

Tamaños al 2026-12-09: 118 módulos en `js/`, 74 archivos de prueba, 423 archivos en total.

```
academia-bold-v1/
├── index.html · admin.html · onboarding.html · inventario.html · embed-test.html   ← páginas
├── api/            chat.js · embed.js · purgar.js                                 ← serverless (Vercel)
├── css/            input.css (fuente de Tailwind) · style.css · inventario.css · onboarding.css
│                   tw.css (GENERADO, no versionado)
├── js/             118 módulos ES (detalle en §4)
├── vendor/         librerías locales + plantillas .xlsx de Bold + README
├── assets/         logos de BolBot y Bold POS (.png)
├── n8n/            copias de los workflows y sus nodos Code (la fuente real está en n8n)
├── supabase/       migrations/ (SQL del esquema) · seeds/ (datos y clasificaciones)
├── scripts/        build-meta.js (build) · utilidades locales · sql/ (diagnósticos manuales)
├── tests/          74 pruebas `node --test` + fixtures .xlsx
├── docs/           specs y planes · integración con Bold · n8n · guía de impresoras
├── package.json · package-lock.json · tailwind.config.js · vercel.json · .vercelignore
├── CLAUDE.md · README.md · .claude/launch.json · .gitignore
└── (generados en build, fuera de git) version.json · js/build-env.js · css/tw.css
```

### 3.1 `api/` — funciones serverless

| Archivo | Runtime | Qué hace |
|---|---|---|
| `chat.js` | Edge | Recibe el POST del chat, lo reenvía a n8n con `x-api-key` y devuelve el JSON. Nunca expone URL ni clave |
| `embed.js` | Node | Valida el pedido (`lessonId`, `text`, límites de tamaño), verifica el token Bearer contra Supabase y reenvía a `/webhook/embed-lesson`. Cualquier usuario autenticado es admin por diseño |
| `purgar.js` | Node | Valida modos (`categorias`/`unidades`/`simplificar`), limita elementos y tamaño, manda un HMAC de la IP (nunca la IP cruda) y reenvía a n8n. Responde 404 fuera de previews y producción |

### 3.2 `n8n/` — automatizaciones (copias)

| Archivo | Workflow en n8n | Disparador |
|---|---|---|
| `bold-pos-chat-con-registro-vacios.json` | **Bold POS Chat** (21 nodos) | webhook `bold-pos-chat` |
| `bold-pos-chat/` | transcripción de sus dos nodos Code (`construir-prompt.js`, `formatear-respuesta.js`) + README con la regla del cruce entre verticales | — |
| `embeber-texto-vacios.json` | Embeber Texto (bandeja de vacíos) | webhook `embed-text` |
| `inventario-purgar-con-ia.json` + `prompts/purgar-v1.md` | Inventario – Purgar con IA (30 nodos) | webhook `inventario/purgar-con-ia` |
| `auto-eval-calidad-bot.json` | Auto-eval calidad del bot | cron cada hora |
| `resumen-diario-vacios.json` + `armar-correo-vacios.js` + `sync-correo.mjs` | Resumen diario de vacíos (correo) | cron cada mañana |

`sync-correo.mjs` copia `armar-correo-vacios.js` al nodo "Armar correo" del JSON. **Las copias pueden quedar viejas**: si alguien edita en la UI de n8n, hay que comparar por la API antes de razonar sobre el bot.

El webhook `embed-lesson` lo llama `api/embed.js`, pero no hay JSON suyo en `n8n/` (solo se documenta en `docs/n8n/embed-text-webhook.md`).

### 3.3 `supabase/` — base de datos

**No hay migración automática.** Los `.sql` se aplican a mano en el proyecto remoto; avisar cuando un cambio necesite una.

- **Tablas base** (del README y las primeras migraciones): `categorias`, `lecciones`, `glosario`, `material_apoyo`, `bot_sugerencias`, `progreso_estudiantes`, `analytics_events`, `bodi_conversations`, `app_settings`.
- **Tablas creadas en `migrations/`**: `analytics_events`, `bodi_conversations`, `bot_vacios`, `bot_vacios_preguntas`, `bot_cruces_vertical`, `leccion_visibilidad`, `lecciones_contenido_historial`, `inventario_ia_uso`, `inventario_purga_cache`.
- **Funciones / RPC**:
  - Analytics: `analytics_bot_summary`, `_trend`, `_conversations`, `_vacios`, `_vacio_detalle`, `_comercios`, `analytics_content_gaps`, `_lessons_summary`, `_zombie_lessons`, `_course_funnel`, `_off_hours`, `_herramientas`, `_herramientas_ia`, `_herramientas_ia_topes`, `_vacios_resumen_diario`, `_vacios_salud`, `_conversations_to_evaluate`.
  - Vacíos del bot: `registrar_pregunta_sin_respuesta`, `resolver_vacio`, `descartar_vacio`, `fusionar_vacios`, `dividir_vacio`, `marcar_incidente`, `marcar_solicitud`, `responder_cruce`.
  - Búsqueda e IA: `match_lessons` (embeddings, 768 dim Gemini), `update_lesson_embedding` (solo service role), `inventario_ia_cupo`, `inventario_ia_reservar_cupo`.
  - Utilidades: `close_stale_conversations`, `registrar_cambio_contenido`, `slugify`, `es_array_json`.
- **Realtime** habilitado para contenido y `app_settings` (`enable_realtime_*`).
- **RLS**: toda tabla nueva necesita políticas explícitas. El acceso "propio" de estudiantes y conversaciones se valida con el header `x-student-id`.
- **`seeds/`**: orden del curso y exámenes, clasificación de lecciones como "ambas" verticales, control del cruce, FAQ de facturación.
- **Storage**: bucket `material` (según el README) para PDFs y archivos del admin; la lógica de URLs está en `js/bucket-urls.js`.

### 3.4 `scripts/`

| Archivo | Uso |
|---|---|
| `build-meta.js` | **Parte del build de Vercel**: genera `version.json` y `js/build-env.js` |
| `qa-inventario.mjs` | `npm run qa:inventario` — QA del conversor con Playwright |
| `importar-guia-impresoras.mjs` | Carga la guía de impresoras (`docs/guia-impresoras/`) a Supabase (usa `SUPABASE_SERVICE_KEY`) |
| `calibrar-umbral-vacios.mjs` | Calibración del umbral de la bandeja de vacíos |
| `sniff-bold-context.mjs` | Sniffer de `postMessage` del POS (perfil persistente de Playwright) |
| `sql/*.sql` | Diagnósticos y limpiezas manuales de vacíos, identidad de comercio, nombres de usuario |

### 3.5 `docs/`

- `superpowers/specs/` y `superpowers/plans/` — diseños y planes por fecha (jun–nov 2026), formato superpowers.
- `integracion-bold/` — requerimientos para el equipo de Bold: contexto por `postMessage` (v1 y v2 en `.docx` y `.md`), JWT, abrir lección, recorrido guiado; `md2docx.js` los convierte.
- `n8n/` — contrato del webhook de embeddings y la regla de no mostrar JSON crudo al cliente.
- `guia-impresoras/` — 12 capturas y `lecciones.mjs`.
- `analisis-bot-n8n.txt`.

### 3.6 `tests/`

74 archivos `*.test.mjs` más `fixtures/` (4 `.xlsx` de ejemplo: Alegra, Siigo y dos de Bold). Se ejecutan con:

```
node --test tests/*.test.mjs
```

(No `node --test tests/`: no encuentra los archivos.) Cubren utilidades, vacíos del bot, curso, onboarding, lecciones, inventario, analytics y las funciones `api/`.

---

## 4. `js/` por área (118 módulos)

| Área | Módulos |
|---|---|
| **Arranque y entorno** | `main.js` (punto de entrada de `/`), `supabase.js` (cliente + `studentClient`), `env.js`, `build-env.js`*, `settings.js` (toggles de módulos), `live-updates.js`, `realtime-lifecycle.js`, `reload-policy.js`, `theme-init.js`, `tailwind-config.js`, `storage.js`, `utils.js` (`escapeHtml`) |
| **Chat / BolBot** | `assistant.js`, `chat-base.js`, `bot-attention.js`, `bot-origin.js`, `bot-respuesta-segura.js` (`textoSeguroDelBot`), `bot-verticales.js`, `clarify.js`, `cruce-vertical.js`, `vertical.js`, `markdown.js`, `typewriter.js`, `faq-suggest.js`, `off-hours.js`, `inactivity.js`, `home-model.js` |
| **Integración con Bold POS** | `bold-context.js` (`postMessage`, orígenes `pos.bold.co` y `pos.stg.bold.co`), `embed-test.js`, `usuario-nombre.js`, `nav-hint.js` |
| **Lecciones y curso** | `lessons.js`, `block-renderer.js`, `lesson-blocks.js`, `lesson-draft.js`, `lesson-duplicate.js`, `lesson-embed.js`, `lesson-embed-text.js`, `lesson-visibility.js`, `content-url.js`, `html-policy.js`, `step-formatter.js`, `course.js`, `course-tab.js`, `course-lessons.js`, `course-order.js`, `course-progress.js`, `certificate.js`, `reading-helpers.js`, `reading-tracker.js`, `resources.js`, `whatsapp-copy.js` |
| **Onboarding / simulador** | `onboarding.js`, `onboarding-flow.js`, `-state.js`, `-steps.js`, `-guide.js`, `-bridge.js`, `-progress.js`, `-resume.js`, `-telemetry.js`, `-screens.js`, `-screens-historial.js`, `-screens-items.js`, `-screens-ui.js`, `-screens-venta.js` |
| **Conversor de inventario** | `inv-pagina.js`, `inv-chat.js`, `inv-sesion.js`, `inv-intencion.js`, `inv-camino.js`, `inv-origen.js`, `inv-excel.js`, `inv-plantilla.js`, `inv-plantilla-sintetica.js`, `inv-convertir.js`, `inv-numeros.js`, `inv-codigos.js`, `inv-saneamiento.js`, `inv-correcciones.js`, `inv-correcciones-ui.js`, `inv-purgador.js`, `inv-ia.js`, `inv-ia-cliente.js`, `inv-lista-copiable.js` |
| **Códigos de barras / QR** | `barras.js`, `barras-chat.js`, `barras-intencion.js`, `barras-render.js`, `archivos-herramienta.js`, `historial-herramienta.js` |
| **Admin** | `admin.js`, `auth.js`, `upload.js`, `bucket-urls.js`, `category-guard.js`, `activity.js`, `admin-hash.js` |
| **Analytics (admin)** | `analytics.js` (tracking de eventos), `analytics-api.js`, `analytics-shell.js`, `analytics-ui.js`, `admin-analytics.js`, `admin-bot-analytics.js`, `admin-comercios-analytics.js`, `admin-exec-analytics.js`, `admin-herramientas-analytics.js`, `herramientas-telemetria.js`, `herramientas-vista.js`, `biz-time.js` |
| **Vacíos del bot (gaps)** | `admin-gaps.js`, `gaps-api.js`, `gap-comercio.js`, `gap-faq-block.js`, `gap-grouping.js`, `gap-lifecycle.js`, `gap-merge.js`, `gap-probar-bot.js`, `gap-split.js` |

\* `build-env.js` lo genera el build; el que hay en el repo es el de `sandbox`.

---

## 5. Puntos sensibles

- **`master` = producción.** No hacer push sin pasar la puerta de seguridad y sin que se pida (ver `CLAUDE.md`).
- `api/chat.js` no debe exponer la URL ni el secreto del webhook al cliente.
- Toda tabla nueva necesita RLS explícita; la anon key es pública.
- Nunca mostrar al cliente JSON interno del bot (`textoSeguroDelBot`).
- Escapar siempre el HTML dinámico con `escapeHtml`.
- `api/embed.js` duplica la URL y la anon key de Supabase: si cambian en `js/supabase.js`, cambiarlas también allá.
- Al agregar un archivo interno nuevo en la raíz, revisar `.vercelignore`: de lo contrario queda publicado.

## 6. Comandos útiles

```
node --test tests/*.test.mjs        # suite completa
npx serve -l 4173 .                 # servidor local → http://localhost:4173
npx tailwindcss -i css/input.css -o css/tw.css --minify   # compilar estilos (requerido para ver el CSS)
npm run qa:inventario               # QA del conversor (Playwright)
```

Los módulos ES no funcionan con `file://`. Para ver estilos en local hay que correr Tailwind primero, porque `css/tw.css` no está en git.

## 7. Discrepancias detectadas

- **El `README.md` está desactualizado**: habla de "Bodi", de 8 tablas y de un repo con ~20 archivos en `js/`. Hoy hay BolBot, 118 módulos, conversor de inventario, onboarding y analytics. Para el estado real mandan `CLAUDE.md` y este documento.
- El README dice "no se requieren variables de entorno"; hoy las funciones de `api/` necesitan `N8N_WEBHOOK_URL`, `N8N_API_KEY` y `N8N_PURGA_URL`.
- El README dice "Tailwind (CDN)"; hoy se compila en el build a `css/tw.css`.
- `.claude/launch.json` sirve `.` con `npx serve` sin compilar Tailwind, así que en local faltaría `css/tw.css` hasta correr el comando de §6.

---

## 8. Cambios en n8n del 2026-12-09 (workflow "Bold POS Chat")

Motivo: el bot no respondía preguntas que sí tenía cubiertas (p. ej. facturas de compra). El reembebido estaba sano (51 lecciones con embedding, último 2026-12-07); las fallas estaban en cómo se arma la búsqueda y en la regla de cruce. Medido sobre 200 ejecuciones (26-nov a 9-dic).

| Nodo | Cambio | Por qué |
|---|---|---|
| `Embeber pregunta` | El mensaje anterior del usuario se agrega a mensajes de hasta 8 palabras (antes 3) | Seguimientos como "ya que son honorarios" se buscaban sin contexto |
| `Buscar lecciones` | `match_count` 5 → 8 | "dame el paso a paso para generar una factura de compra" dejaba fuera "Crear una factura de compra" |
| `Formatear respuesta` | El cruce entre verticales exige `knowledge_gap === true` | 14 de 16 cruces ofrecidos descartaban una respuesta válida del modelo |
| `Formatear respuesta` | Candidata de otra categoría solo si le gana a la mejor propia por ≥ 0.08 | "facturas de compra" → "Creación de pedido" tenía margen 0.013; "crear mesas y zonas" → "Gestión de mesas" tiene 0.176 |

- Respaldos del workflow antes de cada cambio en `backups/` (no versionado).
- `n8n/bold-pos-chat/formatear-respuesta.js` quedó sincronizado con el nodo en vivo. El resto de `n8n/*.json` sigue siendo una copia que puede estar vieja.
- Regla de `CLAUDE.md`: en n8n solo se toca el flujo del proyecto.
- Vacíos reales de contenido que siguen abiertos: bloquear clientes por mora / topes de crédito, links de pago, Shopify, llaves de producción.
