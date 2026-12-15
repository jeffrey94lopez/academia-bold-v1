# Traspaso: lección «Alertas de inventario» (stock mínimo)

Documento para retomar el trabajo en otra sesión o equipo (uno con Node). Estado al 2026-12-11.

## Qué se pidió
Crear una lección de Academia Bold sobre las **alertas de stock** (módulo «Stock mínimo»), a partir de la grabación del Demo Day SaaS del 2026-12-09. Si hacían falta capturas de una cuenta de BoldPOS, avisar.

## Qué está hecho
Todo en `docs/alertas-stock/` y `scripts/`, **sin commit** (el repo estaba en `master`; por CLAUDE.md el trabajo va en `sandbox`).

| Archivo | Qué es |
|---|---|
| `docs/alertas-stock/lecciones.mjs` | Las lecciones: **2**, categoría `Inventario`, vertical `ambas`, plataforma `web`. «Actívalas desde Bold POS» (ítem, sucursal, lista, avisos, correo; 6 imágenes, 1 `bot_nota`, 6 `bot_faq`) y «Configuración masiva con Excel» (2 imágenes, 1 `bot_nota`, 4 `bot_faq`). Se enlazan entre sí por slug fijo. Mismo formato que `docs/guia-impresoras/lecciones.mjs`. |
| `docs/alertas-stock/img/01…08-*.jpg` | 8 capturas recortadas del video (ver tabla abajo). |
| `docs/alertas-stock/preview.html` | Vista previa estática (imágenes incrustadas). Abrir con doble clic. Es generada: después de editar `lecciones.mjs`, correr `node scripts/preview-alertas-stock.mjs`. |
| `docs/alertas-stock/fuente/transcripcion-demo-day-2026-12-09.txt` | Transcripción de la reunión (la lección sale de los minutos 02:38–26:21). **Solo local, fuera de git** (`.gitignore`): es material interno de Bold y el repo es público. |
| `scripts/importar-alertas-stock.mjs` | Copia adaptada de `scripts/importar-guia-impresoras.mjs`: sube las imágenes al bucket `material/alertas-stock/` y crea la lección con `active=false`, sin embedding. Idempotente por título. |

## Qué NO se pudo hacer (la máquina no tenía Node)
1. `node scripts/importar-alertas-stock.mjs --dry` (valida el módulo y las imágenes sin red).
2. `node --test tests/*.test.mjs` (suite completa).
3. Importar a Supabase (necesita `SUPABASE_SERVICE_KEY`, nunca escribirla en un archivo).
4. Revisar la lección en el admin, activarla y «regenerar embedding» (`js/lesson-embed.js`); hasta entonces ni el portal ni el bot la ven.

## Pasos para terminar
```powershell
git checkout sandbox            # o una rama propia; no trabajar en master
node scripts/importar-alertas-stock.mjs --dry
node --test tests/*.test.mjs
# Con la service key en la variable de entorno de esa sesión:
$env:SUPABASE_SERVICE_KEY = '<la key>'; node scripts/importar-alertas-stock.mjs
```
Luego, en el admin: revisar la lección, activarla y regenerar el embedding. Commit en español, estilo `feat(lecciones): ...` (ver CLAUDE.md). No hay migraciones SQL nuevas. Para llegar a `master` aplica la puerta de seguridad de CLAUDE.md (y solo si el usuario lo pide).

## Decisiones tomadas
- **Dos lecciones, app y Excel** (2026-12-15, pedido del usuario): al principio era una sola, pero pasaba de los 8000 caracteres del embedding y mezclaba dos tareas distintas. Ahora la de la app ocupa ~7700 y la de Excel ~4000, así que todo entra. La fila importada como «Alertas de inventario: avisos de stock mínimo» se reescribió con `--actualizar` como la lección de la app.
- Todo el contenido sale de la transcripción; nada inventado. Se quitó la frase «puedes cambiar las unidades mínimas directamente en la lista» porque el video no lo confirma.
- «Las notificaciones al celular aún no están disponibles»: en la demo el moderador dijo que móvil no las tendrá en este lanzamiento (solo lista, sin gestión) y que sugerencia de push «la revisan».

## Riesgos y pendientes de contenido
- **Las capturas son del ambiente de desarrollo** (`pos.dev.bold.co`, datos de prueba) y pueden cambiar antes del lanzamiento. Reemplazarlas con capturas de producción cuando la función salga (mismos nombres de archivo; el importador las sube con upsert). Para eso hace falta una **cuenta de BoldPOS de pruebas con alertas configuradas**.
- Confirmar con el equipo de producto: fecha de lanzamiento, y que los textos de la UI (p. ej. «Configuración masiva», «Ver por sucursal», opciones de frecuencia del correo) sean los definitivos.
- Las capturas contienen nombres de la cuenta demo (BOLD.CO S.A.S, iniciales SB). Es una cuenta de pruebas; revisar si se quiere recortar más.

## Capturas: de dónde salen
Video: `Demo Day SaaS - 2026_12_09 14_54 GMT-05_00 - Recording.mp4` (45 min, 1920×1080; la pantalla compartida ocupa el recuadro de 1440×810 con origen en y=135). Segundo del video → archivo:

| Seg. | Archivo | Qué muestra |
|---|---|---|
| 470 | 01 | Formulario del ítem con «Alerta de inventario» y «Unidades mínimas» |
| 510 | 02 | Ítems → Alertas de inventario |
| 520 | 03 | Configuración masiva: elegir sucursales y tipo de ítems |
| 565 | 04 | Plantilla de Excel con sus instrucciones |
| 670 | 05 | Ajustes de alertas de inventario (correos y frecuencia) |
| 950 | 06 | Aviso con número rojo en la página de inicio |
| 970 | 07 | Lista con varias sucursales («Varias» / Ver por sucursal) |
| 1000 | 08 | Alertas por sucursal (modal) |

Se extrajeron con ffmpeg (`-ss <seg> -i video -frames:v 1 -vf crop=…`). El video pesa 372 MB y **no está en el repo**; si se necesita otra captura hay que tener el archivo.

## Notas del entorno de esta sesión
- ffmpeg se instaló con `winget install Gyan.FFmpeg` (fuera del repo). El modelo whisper no se pudo bajar (Hugging Face daba 403), por eso la transcripción vino del usuario.
- El audio extraído quedó en la carpeta Descargas de la máquina donde se hizo la lección (fuera del repo).

## Prompt sugerido para la nueva sesión
> Lee `docs/alertas-stock/HANDOFF.md`. Estás en el repo academia-bold-v1 con Node disponible. Cambia a `sandbox`, valida con `node scripts/importar-alertas-stock.mjs --dry`, corre la suite completa (`node --test tests/*.test.mjs`), corrige lo que falle en `docs/alertas-stock/lecciones.mjs` y prepara el commit `feat(lecciones): alertas de inventario (stock mínimo)`. No importes a Supabase hasta que yo te dé la service key.
