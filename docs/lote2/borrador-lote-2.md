# Borrador lote 2 — sub-lecciones, notas y FAQs (2026-12-21)

Fuente: lo que dictó Jeffrey + pantallas verificadas en staging (`pos.stg.bold.co`, solo lectura). Las imágenes están en
`docs/lote2/img/` y se subirían al bucket `material/lote2/`. **Nada de esto está en producción.**
Notación: `step` = paso, `image` = captura, `link` = enlace a otra lección, `bot_nota` = solo la ve el bot, `bot_faq` = FAQ del bot.
Nombres de lección padre y de botones según lo visto; los nombres exactos de las lecciones padre se verifican antes de enlazar.

---

## A. Sub-lecciones nuevas (lecciones nuevas, enlazadas desde su padre con un bloque `link`)

### A1. Anular un recibo — padre: Venta por comprobante / Venta por factura electrónica (retail, web, Ingresos)
Descripción: Cómo anular un recibo de pago registrado sobre un comprobante o una factura de venta.
1. `step` Entra al menú **Ingresos** y abre **Comprobantes** o **Facturas de venta**, según el documento que generaste.
2. `step` Busca el documento y haz clic para abrirlo.
3. `step` Baja hasta la sección **Recibos**. Ahí aparece el recibo con su código, estado, total, método de pago y fecha.
4. `step` Haz clic en el **código del recibo** (el número en rojo) para abrirlo.
5. `step` En la parte superior del recibo verás los botones *Enviar por correo*, *Editar*, *Imprimir*, *Eliminar* y *Nuevo*. Presiona **Eliminar**.
6. `image` `01-recibo-boton-eliminar.jpg` — «Botones del recibo; Eliminar está entre Imprimir y Nuevo».
7. `step` **Importante:** *Eliminar* no borra el recibo del sistema: lo **anula y lo deja en cero**.
- `bot_faq` ¿Cómo anulo un recibo? · variaciones: eliminar un recibo · borrar un pago · deshacer un recibo de caja · el recibo está mal · respuesta: resumen de los pasos 1–5 y la nota de que eliminar = anular.

### A2. Exportar la lista de contactos (clientes y proveedores) — padre: Creación de clientes y proveedores
1. `step` Entra a **Reportes** y, en **Administrativos**, abre **Lista de Contactos**.
2. `step` Elige el **tipo** (clientes, proveedores o todos) y el **estado** si quieres filtrar.
3. `step` Presiona **Generar** para ver la lista en pantalla.
4. `image` `16-reporte-lista-de-contactos.jpg` — «Filtros, Generar y Excel».
5. `step` Presiona **Excel** para descargar el archivo.
6. `step` Nota: este reporte se exporta **solo a Excel** (no hay PDF).
7. `link` → «Carga masiva de contactos con Excel» (A3).
- `bot_faq` ¿Cómo exporto mis clientes o proveedores? · variaciones: descargar lista de clientes · exportar proveedores · contactos en Excel · respuesta: Reportes → Administrativos → Lista de Contactos, filtra, Generar y Excel. Solo Excel.
- Cierra los vacíos de exportar lista de clientes y de proveedores.

### A3. Carga masiva de contactos con Excel — padre: Creación de clientes y proveedores
1. `step` En **Clientes** (o **Proveedores**) presiona **Importar** y luego **Iniciar creación masiva**.
2. `step` Elige **Plantilla para clientes y proveedores** y confirma **Descargar plantilla** en el aviso.
3. `image` `07-carga-masiva-ten-en-cuenta.jpg` — «Aviso antes de descargar».
4. `step` El aviso recuerda: solo se crean contactos **nuevos**; se limpian los códigos duplicados; los contactos con **número de identificación duplicado se omiten** y se muestran al final; hay un límite de contactos por importación.
5. `step` Abre el Excel. Llena la hoja **Contacto**, una fila por contacto. Las columnas con asterisco (\*) son obligatorias: *Nombre*, *Tipo de contacto* (Cliente, Proveedor o Cliente/Proveedor), *Número documento/NIT*, *Correo electrónico*, *Tipo de persona* y *Tipo de documento*. Las demás son opcionales: observaciones, dirección, celular, teléfonos, régimen fiscal y responsabilidad fiscal.
6. `step` **Tipo de persona, tipo de documento, régimen fiscal y responsabilidad fiscal se deben tomar de la hoja «Instrucciones»** del mismo archivo (copia y pega el valor exacto). Si te sale *tipo de documento no válido*, revisa esa hoja: ahí están todos los tipos permitidos y los campos predeterminados.
7. `step` Valores de «Instrucciones»: *Tipo de persona*: Persona Jurídica, Persona Natural. *Tipo de documento*: Registro civil, Tarjeta de identidad, Cédula de ciudadanía, Cédula de extranjería, NIT, Pasaporte, Documento de identificación extranjero, PEP (Permiso Especial de Permanencia), PPT (Permiso Protección Temporal), NIT de otro país, NUIP. *Régimen fiscal*: IVA, INC, IVA e INC, No aplica. *Responsabilidad fiscal*: Gran contribuyente, Autorretenedor, Agente de retención IVA, Régimen simple de tributación, No aplica - Otros.
8. `step` Guarda el archivo, vuelve a la plataforma, elige **Ya tengo la plantilla con clientes y proveedores** y sube el archivo.
9. `bot_nota` Las filas de ejemplo de la plantilla escriben «Persona Juridica» sin tilde y la hoja Instrucciones dice «Persona Jurídica»; ante un error de validación, pedir al usuario que copie el valor de Instrucciones. (Sospecha sin probar con carga real; no afirmarla como causa segura.)
- `bot_faq` ¿Cómo cargo muchos clientes o proveedores con un Excel? · variaciones: importar contactos · plantilla de contactos · tipo de documento no válido · respuesta: pasos 1–2 y 8, y que los tipos válidos están en la hoja «Instrucciones».

### A4. Descuentos: configurarlos y aplicarlos — padre: Venta por factura electrónica (y la de comprobante)
1. `step` **Crear los porcentajes:** en **Ajustes → Otros Ajustes → Descuentos** verás la lista con nombre y porcentaje. Usa **Nuevo** para agregar uno, el lápiz para editarlo y el bote para eliminarlo.
2. `image` `03-ajustes-descuentos.jpg`
3. `step` **Descuento a un ítem:** en la venta, toca el ítem. En el panel elige **Descuento por item** (lista de Ajustes); el precio total se actualiza. Presiona **Guardar**.
4. `image` `10-venta-descuento-por-item.jpg`
5. `step` **Descuento a toda la factura:** en el resumen de la venta, junto a **Descuento**, presiona el botón **+**. Elige un **Descuento General %** de la lista, o escribe un **Descuento General Valor $** (monto fijo). Presiona **Guardar**.
6. `image` `11-venta-descuento-toda-la-factura.jpg`
7. `step` Nota: el descuento a toda la factura **no afecta los impuestos**.
- `bot_faq` ¿Cómo aplico un descuento a un producto o a toda la venta? · variaciones: agregar descuentos · porcentaje de descuento · descuento a un producto · descuento general · descuento en pesos · respuesta: resumen de 3 y 5; los porcentajes se crean en Ajustes → Otros Ajustes → Descuentos.
- Cierra: «cómo agregar botones de descuento», «configurar los porcentajes de descuento».
- **No verificado:** descuentos en facturas de compra (el vacío «podrían haber descuentos» queda abierto).

### A5. IVA y retenciones en facturas de compra — padre: Configurar el módulo de facturas de compra
1. `step` Entra a **Ajustes → Otros Ajustes → Facturas de compra**.
2. `image` `02-ajustes-facturas-de-compra.jpg`
3. `step` En **Uso de impuestos y retenciones** elige **Sí** para poder agregar impuestos (como el IVA) y retenciones en las facturas de compra. Con **No** no se piden.
4. `step` En la misma pantalla puedes definir también la **Afectación de inventarios** (Sí afecta / No afecta) y la **Condición de pago** (Crédito, Contado o Crédito / Contado). Presiona **Guardar**.
5. `step` Es una configuración general del comercio: aplica a todas las facturas de compra, no se elige factura por factura.
- `bot_faq` No me deja sumar el IVA en una factura de compra · variaciones: impuestos en compras · retenciones en compras · respuesta: pasos 1, 3 y 4.
- Cierra (parcial): «para ingresar una factura de compra no me deja sumarle el iva».

### A6. Agregar un método de pago (Addi, Bancolombia u otro) — padre: Configuración POS
1. `step` Entra a **Ajustes → Otros Ajustes → Métodos de pago**.
2. `image` `04-ajustes-metodos-de-pago.jpg`
3. `step` La lista trae los métodos predeterminados (Bold, Efectivo, Nequi, Daviplata, Transferencia bancaria, datáfonos, etc.). Cada uno tiene un **interruptor** para activarlo o desactivarlo; los predeterminados no se editan ni se eliminan.
4. `step` Para agregar uno propio, como **Addi** o **Bancolombia**, presiona **Nuevo**. Los métodos que creas tú sí se pueden editar y eliminar.
5. `bot_nota` Pendiente: no se vio el formulario de «Nuevo» (campos). No inventar campos.
- `bot_faq` ¿Cómo agrego Addi o Bancolombia como método de pago? · variaciones: nuevo método de pago · agregar medio de pago · respuesta: Ajustes → Otros Ajustes → Métodos de pago → Nuevo.

### A7. Usuarios y roles — padre: Accesos y roles
**Pendiente del dictado de Jeffrey.** En Ajustes → Accesos y roles existen *Vendedores*, *Usuarios* y *Roles*. No redacto pasos sin el dictado. Cubre: «cambiar de usuario», «cambiar rol».

---

## B. Notas y pasos dentro de lecciones existentes

### B1. Paso de resolución — lección «Venta por medio de factura electrónica» (y la de comprobante)
- `step` (antes de cobrar) En la parte superior del panel de la venta, junto a **Lista de precios**, elige en **Resolución** el tipo de documento: **Comprobante** o la resolución de factura electrónica con la que quieres facturar.
- `image` `08-venta-selector-resolucion.jpg` (y `09-venta-resolucion-y-descuento.jpg`)
- `step` Si aún no tienes una resolución asociada, primero sigue «Habilitar Facturación Electronica – Asociar la resolución de facturación». `link` a esa lección.
- `bot_faq` Al hacer una factura electrónica me pide seleccionar comprobante o resolución, ¿qué hago? · respuesta: en el campo «Resolución», arriba del panel de la venta, elige la resolución de factura electrónica; «Comprobante» es el documento no electrónico.
- Cierra: «al momento de realizar factura electrónica el sistema me dice que debo seleccionar comprobante o una resolución», «COMO ASOCIAR LA RESOLUCION».

### B2. Pagar, anular y convertir en documento soporte — lección «Pagar, anular y convertir en documento soporte una factura de compra»
- `step` Para pagar, abre la factura (debe estar *No pagada*) y presiona **Realizar pago**. Elige el **método de pago**; puedes dejar activo el interruptor que asocia el pago al turno abierto, y agregar observaciones. Presiona **Pagar**.
- `image` `14-factura-compra-realizar-pago.jpg`
- `step` **Nota — no hay abonos parciales:** el pago de una factura de compra es siempre por el **valor total** (el «Valor a pagar» no se edita). No se puede abonar una parte ni pagar en cuotas.
- `step` Para anular, presiona **Anular** (arriba, con Descargar, Imprimir, Enviar por correo, Duplicar y Crear doc. soporte), agrega una observación si quieres y confirma.
- `image` `13-factura-compra-acciones.jpg`, `15-factura-compra-anular.jpg`
- `step` **Nota:** si al anular algún ítem quedara con **inventario negativo**, el sistema no deja anular y avisa «Revisa el inventario antes de anular». Ajusta el inventario y vuelve a intentar.
- `bot_faq` ¿Puedo abonar una parte de una factura de compra a crédito? · variaciones: abono a factura de compra · pagar parcialmente a un proveedor · cuotas · respuesta: No. El pago es por el valor total.
- Cierra: «factura por 500.000, solo le voy a abonar 200.000».

### B3. Cierre de turno (retail) — **reemplaza la FAQ de prueba**
- `image` `06-turno-resumen-cerrar-turno.jpg`, `12-cerrar-turno-formulario.jpg`
- `bot_faq` ¿Cómo cierro la caja del día? · variaciones: cerrar turno · cierre de caja · cuadrar la caja · respuesta: Punto de venta → Turnos, abre el turno y presiona **Cerrar turno** (arriba a la derecha). Revisa el resumen y el **Efectivo esperado en caja**, digita el **Efectivo contado** (obligatorio); el sistema calcula la **Diferencia de caja**. Puedes escribir observaciones (opcional). Presiona **Cerrar turno**.
- **Acción:** eliminar el bloque `bot_faq` de prueba «PRUEBA — como cierro la caja del dia …». Antes, leer el contenido actual de la lección (la versión activa se modifica solo con tu OK).
- `bot_nota` La caja inicial no se edita (ver C3).

---

## C. FAQs cortas (tabla `preguntas_frecuentes`, vertical según indique; sin pasos)

### C1. ¿Puedo crear un impuesto nuevo? · ambas
**Variaciones:** impuesto no registrado · agregar impuesto · no aparece mi impuesto
**Respuesta:** No. Los impuestos ya vienen predeterminados en **Ajustes → Impuestos** (IVA exento, 5%, 19%, excluido e INC 8%) y no se pueden crear nuevos. Si el que necesitas no aparece ahí, por ahora no se puede manejar en Bold POS.
Captura de apoyo: `05-ajustes-impuestos.jpg` (la FAQ no lleva imagen; se puede enlazar).

### C2. ¿Por qué la plataforma pide que la hora esté correcta? / ¿Puedo cambiar la hora del sistema? · ambas
**Respuesta:** Bold POS usa la hora de tu computador o dispositivo y la compara con la hora de nuestro servidor para validar que todo esté sincronizado. Por eso el equipo debe tener siempre la fecha y la hora correctas. La hora no se cambia desde la plataforma: corrígela en tu equipo.

### C3. ¿Puedo editar la caja inicial, o cambiar la letra, el tamaño o la información de la factura? · ambas
**Respuesta:** No. La caja inicial no se puede editar una vez registrada, y tampoco se puede cambiar la letra, la composición ni el tamaño de la factura, ni reducir la información que muestra. El formato es fijo.
**Cierra:** editar datos del negocio que salen en factura y pedido; letra grande al imprimir; caja inicial. (Los *datos del negocio* sí vienen del perfil: **no verificado**, no afirmarlo.)

### C4. ¿Puedo crear mesas y zonas en retail? · retail
**Respuesta:** No. La cuenta retail no maneja mesas; esa función es solo para restaurantes.
**Bandeja:** cerrar «como puedo crear mesas y zonas» (retail) apuntándolo a esta respuesta o descartarlo como `no_aplica`.

---

## D. Vacíos que se cierran con esto (bandeja)
Se resuelven contra la **lección** que lleva el `bot_faq` (las FAQs sueltas no permiten resolver):
- descuentos (2) → A4 · resolución al facturar (2) → B1 · IVA en compras → A5 · abonos → B2 · carga masiva → A3 · exportar contactos → A2 · cierre de caja → B3 · anular recibo → A1 · métodos de pago Addi/Bancolombia → A6.
- Descartar o responder con FAQ: mesas en retail (C4), hora (C2), impuesto nuevo (C1), caja inicial/formato (C3).

## E. Sigue sin cubrir
- Usuarios, roles, cambiar de usuario (A7, espera dictado) — ver también el arreglo técnico de «cambiar de usuario» (lección apagada).
- Reportes por forma/medio de pago y extractos (explorar Reportes → Cierre de Caja / Comprobantes).
- Editar el tipo de pago de una factura cerrada; nota crédito de otra fecha; ingresar efectivo durante el turno; cuántos turnos o cajas; abrir caja sin imprimir.

## F. Antes de publicar (necesito tu OK en cada uno)
1. Subir las 16 imágenes al bucket `material/lote2/` (ninguna lleva nombre de usuario ni llaves; en 12 y 06 el nombre de usuario está tapado).
2. Crear las lecciones A1–A6 (primero **inactivas**), enlazarlas desde los padres, activarlas e indexarlas (`embedLesson`).
3. Editar las lecciones activas B1–B3 (guardando antes el contenido anterior como respaldo).
4. Crear las FAQs C1–C4 en `preguntas_frecuentes`.
5. Resolver/descartar los vacíos de D.
