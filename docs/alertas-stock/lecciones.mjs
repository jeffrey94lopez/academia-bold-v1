// Lecciones de Alertas de inventario (stock mínimo), basadas en el Demo Day SaaS
// del 9 de diciembre de 2026 (módulo "Stock mínimo", equipo de retail; aplica a
// retail y restaurantes).
//
// Los bloques siguen el formato de `lecciones.contenido`: `step` (HTML), `image`
// y los `bot_*` que solo ve el bot. Las URLs de imagen son marcadores `@@<n>@@`
// que scripts/importar-alertas-stock.mjs reemplaza por la URL pública del
// bucket `material` al subirlas.
//
// Las capturas salen del video de la demo, que se hizo en el ambiente de
// desarrollo (pos.dev.bold.co). Cuando la función esté en producción conviene
// reemplazarlas por capturas de pos.bold.co (mismo nombre de archivo y
// `node scripts/importar-alertas-stock.mjs` las vuelve a subir con upsert).
//
// Dos lecciones: lo que se hace desde Bold POS (activar por ítem o por
// sucursal, ver las alertas y configurar el correo) y la configuración masiva
// con la plantilla de Excel. Se enlazan entre sí por su slug, que por eso va
// fijo aquí y el importador respeta.
//
// Los bloques del bot (nota y FAQ) van primero: lessonToEmbedText corta el
// texto del embedding en 8000 caracteres, y así la nota y las FAQ siempre
// entran aunque la lección crezca. El estudiante no los ve (los bot_* no se le
// muestran), así que el orden no le cambia nada.

const img = (n, caption) => ({ type: 'image', url: `@@${n}@@`, caption })
const step = (html) => ({ type: 'step', text: html })
const faq = (pregunta, variaciones, respuesta) => ({
  type: 'bot_faq', pregunta, variaciones: variaciones.join('\n'), respuesta, mostrar_acordeon: false,
})

const SLUG_APP = 'alertas-de-inventario-activalas-desde-bold-pos'
const SLUG_EXCEL = 'alertas-de-inventario-configuracion-masiva-con-excel'
const TITULO_APP = 'Alertas de inventario: actívalas desde Bold POS'
const TITULO_EXCEL = 'Alertas de inventario: configuración masiva con Excel'
const enlace = (slug, titulo) => `<a href="/?leccion=${slug}">${titulo}</a>`

export const IMAGENES = {
  '01': { archivo: '01-formulario-item-alerta.jpg' },
  '02': { archivo: '02-lista-alertas-inventario.jpg' },
  '03': { archivo: '03-descargar-plantilla.jpg' },
  '04': { archivo: '04-plantilla-excel.jpg' },
  '05': { archivo: '05-ajustes-alertas-correo.jpg' },
  '06': { archivo: '06-aviso-campana.jpg' },
  '07': { archivo: '07-alertas-varias-sucursales.jpg' },
  '08': { archivo: '08-alerta-por-sucursal.jpg' },
}

export const LECCIONES = [
  {
    titulo: TITULO_APP,
    slug: SLUG_APP,
    // Título con el que se importó la primera versión (una sola lección).
    // Con --actualizar, el importador reescribe esa fila en vez de crear otra.
    reemplaza: 'Alertas de inventario: avisos de stock mínimo',
    descripcion: 'Activa el aviso de stock mínimo en cada ítem o sucursal desde Bold POS, mira tus alertas y recíbelas por correo.',
    plataforma: 'web',
    bloques: [
      { type: 'bot_nota', content: 'Alertas de inventario = stock mínimo (retail y restaurantes). Esta lección cubre lo que se hace desde Bold POS: activar la alerta en el ítem (interruptor «Alerta de inventario» + «Unidades mínimas»), por sucursal («Ver por sucursal» en Ítems → Alertas de inventario), ver las alertas y configurar el correo (Ajustes → Inventarios → Alertas de inventario; por defecto no envía). Solo aplican a ítems inventariables. Para configurar muchos ítems a la vez con la plantilla de Excel está la lección «Alertas de inventario: configuración masiva con Excel». En móvil solo hay lista de alertas, sin gestión ni notificaciones push.' },
      faq('¿Cómo activo la alerta de stock mínimo de un ítem?',
        ['cómo configuro el stock mínimo', 'cómo pongo una alerta cuando quede poco inventario', 'avisar cuando se acabe un producto', 'activar alerta de inventario en un ítem'],
        'Abre el ítem en Ítems → Lista de ítems, verifica que «Ítem con existencias» esté activado, enciende el interruptor «Alerta de inventario» y escribe las «Unidades mínimas». Guarda el ítem. Te avisaremos cuando queden esas unidades o menos. Si son muchos ítems, puedes hacerlo de una vez con la plantilla de Excel (Configuración masiva).'),
      faq('¿Dónde veo los ítems que tienen poco stock?',
        ['dónde están las alertas de inventario', 'lista de productos por agotarse', 'qué productos debo reabastecer', 'qué es el número rojo en el icono de arriba'],
        'En Ítems → Alertas de inventario. También verás en la parte superior de la página de inicio un icono con un número rojo («Tienes ítems con alerta de Stock mínimo»); al hacer clic te lleva a los ítems por revisar. Ese aviso se actualiza cada cierto tiempo, no al instante.'),
      faq('¿Puedo poner un mínimo distinto en cada sucursal?',
        ['stock mínimo por sucursal', 'alerta diferente en cada sucursal', 'ver por sucursal alertas'],
        'Sí. Si el ítem está en varias sucursales, en la lista de alertas verás «Varias» y el botón «Ver por sucursal». Ahí activas la alerta y defines las unidades mínimas de cada sucursal, y guardas con «Guardar cambios». También puedes poner el mismo mínimo en todas.'),
      faq('¿Cómo recibo las alertas de inventario por correo?',
        ['configurar correo de alertas de stock', 'no me llegan los correos de alertas', 'cada cuánto llegan las alertas de inventario', 'agregar correos a las alertas'],
        'Ve a Ajustes → Inventarios → Alertas de inventario. El correo principal es el de tu comercio (se cambia en Perfil) y puedes agregar hasta 3 correos más en copia. Elige cuándo enviar: el primer día de cada mes, todos los lunes o de lunes a viernes. Por defecto está en «No enviar alertas», así que si no te llegan correos, revisa esa opción.'),
      faq('¿Por qué un servicio o ítem no inventariable no sale en las alertas?',
        ['no me aparece un ítem en alertas de inventario', 'alerta de inventario para un servicio', 'por qué mi producto no está en la lista de alertas'],
        'Las alertas controlan existencias, así que solo aparecen los ítems inventariables (con «Ítem con existencias» activado). Los servicios o ítems no inventariables, como un domicilio, no se incluyen. Si un producto no aparece, abre el ítem y activa esa opción.'),
      faq('¿Las alertas de inventario llegan como notificación al celular?',
        ['alertas de stock en la app móvil', 'notificación push de stock bajo', 'ver alertas de inventario en el celular'],
        'Todavía no. En la versión móvil por ahora solo se ve la lista de ítems en stock mínimo, sin poder gestionarlos. Las notificaciones al celular aún no están disponibles.'),
      step('<p><strong>Para qué sirven las alertas de inventario</strong></p><p>Antes tenías que revisar ítem por ítem para saber qué se estaba acabando. Con las alertas, tú defines el <strong>mínimo de unidades</strong> que quieres tener de cada ítem y Bold POS te avisa cuando el stock llega a ese número o baja de él.</p><p>Sirve en <strong>retail y en restaurantes</strong>, y le ayuda a cada rol:</p><ul><li><strong>Dueño:</strong> ve qué inventario está en riesgo.</li><li><strong>Encargado de compras:</strong> sabe qué debe reabastecer primero.</li><li><strong>Vendedor:</strong> sabe qué ítems están por agotarse.</li></ul>'),
      step('<p><strong>Cómo funciona, en tres pasos</strong></p><ol><li><strong>Defines el mínimo.</strong> Por ejemplo: de estos zapatos quiero tener al menos 3; de esta camisa, al menos 10.</li><li><strong>Recibes la alerta</strong> en Bold POS (lista de alertas y aviso en la parte superior) y, si lo configuras, también por correo.</li><li><strong>Reabasteces.</strong> Esta parte es tuya: Bold POS te avisa, pero no hace pedidos ni compras por ti.</li></ol>'),
      step('<p><strong>Antes de empezar: qué ítems tienen alerta</strong></p><p>Las alertas son solo para <strong>ítems inventariables</strong>, es decir, los que tienen la opción <em>Ítem con existencias</em> activada. Los ítems no inventariables o servicios (por ejemplo, un domicilio) no aparecen en la lista de alertas: no tiene sentido controlar su stock y así no te generan ruido.</p>'),
      step(`<p><strong>Dos formas de definir los mínimos</strong></p><ul><li><strong>Desde Bold POS, ítem por ítem</strong> (o sucursal por sucursal): es lo que ves en esta lección.</li><li><strong>Muchos ítems a la vez, con una plantilla de Excel:</strong> mira la lección ${enlace(SLUG_EXCEL, TITULO_EXCEL)}.</li></ul>`),
      step('<p><strong>Activar la alerta desde el ítem</strong></p><ol><li>Ve a <strong>Ítems → Lista de ítems</strong> y abre el ítem.</li><li>Verifica que <strong>Ítem con existencias</strong> esté activado. Ahí aparece la sección de existencias por sucursal.</li><li>En el panel derecho, activa el interruptor <strong>Alerta de inventario</strong>.</li><li>Escribe las <strong>Unidades mínimas</strong>. Debajo del campo verás el mensaje «Te avisaremos cuando queden X unidades o menos».</li><li>Guarda el ítem.</li></ol>'),
      img('01', 'Formulario del ítem: con la alerta activada aparece el campo Unidades mínimas.'),
      step('<p><strong>Dónde ves todas tus alertas</strong></p><p>Entra a <strong>Ítems → Alertas de inventario</strong>. Ahí se centralizan los ítems con seguimiento: código, nombre, categoría, existencias actuales, sucursales, unidades mínimas y el interruptor de alerta. Puedes buscar por nombre o código y filtrar por sucursal, categoría y estado.</p><p>El interruptor <strong>Alerta</strong> de cada fila indica si el ítem tiene el aviso activo.</p>'),
      img('02', 'Ítems → Alertas de inventario: la lista de ítems con alerta y sus unidades mínimas.'),
      step('<p><strong>Si tienes varias sucursales</strong></p><p>Cada sucursal puede tener su propio mínimo para el mismo ítem. Por ejemplo, 5 unidades en la sucursal principal y 7 en otra, o el mismo número en ambas. Cuando un ítem está en más de una sucursal, la lista muestra <strong>Varias</strong> en Unidades mínimas y un botón <strong>Ver por sucursal</strong>.</p><ol><li>Haz clic en <strong>Ver por sucursal</strong>.</li><li>En cada sucursal, activa <strong>Alerta activa</strong> y escribe sus <strong>Unidades mínimas</strong>.</li><li>Haz clic en <strong>Guardar cambios</strong>.</li></ol>'),
      img('07', 'Con más de una sucursal, la lista muestra «Varias» y el botón Ver por sucursal.'),
      img('08', 'Alertas por sucursal: cada sucursal con su propio mínimo y sus existencias.'),
      step('<p><strong>Cómo te enteras de las alertas</strong></p><ul><li><strong>En la página de inicio:</strong> aparece un icono con un número rojo y el mensaje «Tienes ítems con alerta de Stock mínimo». El número indica cuántos ítems están en alerta. Al hacer clic te lleva directo a la lista de ítems por revisar. Este aviso <strong>no se actualiza al instante</strong>, sino cada cierto tiempo.</li><li><strong>En Ítems → Alertas de inventario:</strong> la lista con todos los ítems con seguimiento.</li><li><strong>Por correo:</strong> un resumen con tus alertas, si lo configuras (siguiente paso).</li></ul>'),
      img('06', 'El aviso en la parte superior de la página de inicio.'),
      step('<p><strong>Configurar el correo de alertas</strong></p><ol><li>Ve a <strong>Ajustes → Inventarios → Alertas de inventario</strong>.</li><li>El <strong>Correo principal</strong> es el correo de tu comercio. Si quieres cambiarlo, hazlo en Perfil.</li><li>Con <strong>Agregar correo</strong> puedes poner hasta <strong>3 correos adicionales</strong> en copia.</li><li>En <strong>¿Cuándo enviamos las alertas?</strong> elige una opción: <em>No enviar alertas</em> (valor por defecto), <em>El primer día de cada mes</em>, <em>Todos los lunes</em> o <em>Todos los días, de lunes a viernes</em>.</li><li>Haz clic en <strong>Guardar</strong>.</li></ol><p>Cada comercio elige lo que le conviene: si prefieres no recibir correos, solo entra a la lista de alertas cuando quieras revisar.</p>'),
      img('05', 'Ajustes de alertas de inventario: correos y frecuencia del resumen.'),
      step('<p><strong>Cosas que conviene saber</strong></p><ul><li><strong>No hay bloqueos.</strong> Si el mínimo de un ítem es 4 y lo dejas en 3 (por ejemplo, al editar sus existencias o después de una venta), el sistema te deja y el ítem simplemente entra en estado de alerta. La alerta sigue mientras el stock esté en el mínimo o por debajo.</li><li><strong>Inventario negativo.</strong> Si tu cuenta permite vender con inventario negativo, también puedes poner el mínimo en 1 o en 0. Los ítems en negativo aparecen entre las alertas del correo.</li><li><strong>Ventas y alertas.</strong> Cada venta descuenta existencias; cuando un ítem llega a su mínimo, entra en alerta.</li><li><strong>Bold POS Móvil.</strong> Por ahora solo muestra la <strong>lista</strong> de alertas, sin poder gestionarlas. Todavía no envía notificaciones al celular.</li></ul>'),
    ],
  },
  {
    titulo: TITULO_EXCEL,
    slug: SLUG_EXCEL,
    descripcion: 'Define el stock mínimo y activa las alertas de muchos ítems a la vez con la plantilla de Excel de Bold POS.',
    plataforma: 'web',
    bloques: [
      { type: 'bot_nota', content: 'Configuración masiva de alertas de inventario (stock mínimo) con Excel. Ruta: Ítems → Alertas de inventario → «Configuración masiva» → «Descargar plantilla» (eligiendo sucursales: todas o una, y tipo de ítems: todos o solo los que ya tienen alerta). En la plantilla se llenan «Stock mínimo» y «Alerta» (SI activa, NO o vacío no avisa); «Existencia» es informativa. Se carga en el paso 2 y el paso 3 muestra el resultado. La carga NO cambia las existencias: para eso está Ajuste de inventario. Para activar una alerta suelta, verlas o configurar el correo está la lección «Alertas de inventario: actívalas desde Bold POS».' },
      faq('¿Puedo configurar las alertas de muchos ítems al mismo tiempo?',
        ['alertas de inventario por Excel', 'carga masiva de stock mínimo', 'configuración masiva de alertas', 'plantilla de alertas de inventario'],
        'Sí. En Ítems → Alertas de inventario haz clic en «Configuración masiva», descarga la plantilla de Excel (eligiendo sucursales y tipo de ítems), llena las columnas «Stock mínimo» y «Alerta» (SI o NO) y cárgala de nuevo. No cambies la columna «Existencia»: es solo informativa y esta carga no modifica el inventario.'),
      faq('¿Qué pongo en la columna «Alerta» de la plantilla?',
        ['cómo lleno la plantilla de alertas', 'columna alerta SI o NO', 'qué significa stock mínimo en la plantilla', 'puedo cambiar la columna existencia'],
        'Escribe SI para activar las notificaciones de bajo stock de ese ítem en esa sucursal; escribe NO, o deja la celda vacía, para no recibir avisos. En «Stock mínimo» pones la cantidad mínima que quieres mantener. La columna «Existencia» es solo informativa: no la modifiques.'),
      faq('¿Subir la plantilla de alertas cambia mis existencias?',
        ['la plantilla de alertas modifica el inventario', 'actualizar existencias con la plantilla de alertas'],
        'No. La plantilla de alertas solo modifica la alerta y el stock mínimo. Para cambiar cuánto inventario tienes usa Ajuste de inventario.'),
      faq('¿Puedo descargar la plantilla de alertas de una sola sucursal?',
        ['plantilla de alertas por sucursal', 'descargar solo los ítems con alerta', 'elegir sucursal en configuración masiva'],
        'Sí. Al hacer clic en «Descargar plantilla» eliges las sucursales (todas o una) y el tipo de ítems (todos, o solo los que ya tienen la alerta activa). En la plantilla, cada fila es un producto en una sucursal.'),
      step(`<p><strong>Cuándo usar la configuración masiva</strong></p><p>Si tienes muchos ítems, no tienes que ir formulario por formulario: con una plantilla de Excel defines el <strong>stock mínimo</strong> y activas la <strong>alerta</strong> de todos a la vez, en una o en todas tus sucursales.</p><p>Si es tu primera vez con las alertas, o quieres saber cómo verlas y recibirlas por correo, empieza por ${enlace(SLUG_APP, TITULO_APP)}.</p>`),
      step('<p><strong>Antes de empezar</strong></p><ul><li>Las alertas son solo para <strong>ítems inventariables</strong> (con <em>Ítem con existencias</em> activado). Los servicios, como un domicilio, no salen en la plantilla.</li><li>Esta carga solo cambia las alertas, <strong>no las existencias</strong>. Para corregir cuánto inventario tienes usa <strong>Ajuste de inventario</strong>.</li></ul>'),
      step('<p><strong>Paso a paso</strong></p><ol><li>Entra a <strong>Ítems → Alertas de inventario</strong> y haz clic en <strong>Configuración masiva</strong>.</li><li>Haz clic en <strong>Descargar plantilla</strong> y elige las <strong>sucursales</strong> (todas o una) y el <strong>tipo de ítems</strong> (todos, o solo los que ya tienen la alerta activa).</li><li>Abre el Excel y llena las columnas <strong>Stock mínimo</strong> y <strong>Alerta</strong>.</li><li>Vuelve a Bold POS y carga la plantilla (paso 2: <em>Carga la plantilla</em>).</li><li>El paso 3 te muestra el <strong>resultado de la carga</strong>.</li></ol>'),
      img('03', 'Configuración masiva: elige sucursales y tipo de ítems antes de descargar la plantilla.'),
      step('<p><strong>Cómo llenar la plantilla</strong></p><p>Cada fila es un producto en una sucursal. La propia plantilla trae estas instrucciones:</p><ul><li><strong>Existencia:</strong> es solo informativa. No la modifiques.</li><li><strong>Stock mínimo:</strong> escribe la cantidad mínima que quieres mantener en tu inventario.</li><li><strong>Alerta:</strong> escribe <strong>SI</strong> para activar las notificaciones de bajo stock. Escribe <strong>NO</strong>, o deja la celda vacía, para no recibir avisos.</li></ul>'),
      img('04', 'La plantilla de Excel: Stock mínimo y Alerta son las columnas que tú llenas.'),
      step(`<p><strong>Después de la carga</strong></p><p>Revisa el resultado en <strong>Ítems → Alertas de inventario</strong>: ahí verás los ítems con su stock mínimo y el interruptor de alerta. Para recibir el resumen por correo y saber dónde aparecen los avisos, mira ${enlace(SLUG_APP, TITULO_APP)}.</p>`),
    ],
  },
]
