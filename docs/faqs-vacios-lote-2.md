# FAQs lote 2 — redactadas solo con lo que dicen las lecciones publicadas (2026-12-21)

> **Reclasificación (indicación de Jeffrey):** varios de estos temas tienen pasos y pantallas, así que son
> **sub-lecciones**, no FAQs. Como `lecciones` no tiene `parent_id`, cada sub-lección es una lección nueva enlazada
> desde la lección padre con un bloque `link`. Propuesta:
>
> | Sub-lección nueva | Lección padre | Origen en este borrador | Capturas |
> |---|---|---|---|
> | Anular un recibo | Venta por comprobante / factura electrónica | FAQ 10 | 01 |
> | Exportar la lista de contactos (Reportes → Lista de Contactos, Excel/PDF) | Creación de clientes y proveedores | FAQ 7 | falta |
> | Carga masiva de contactos con Excel (pestaña Instrucciones) | Creación de clientes y proveedores | FAQ 5 | falta |
> | Descuentos: configurarlos y aplicarlos (por ítem y a la venta) | Venta por factura electrónica | FAQ 1 | 03 |
> | IVA y retenciones en facturas de compra | Configurar el módulo de facturas de compra | FAQ 3 | 02 |
> | Métodos de pago: agregar Addi, Bancolombia u otro | Configuración POS | FAQ 12 | 04 |
> | Usuarios y roles | Accesos y roles | — | espera dictado |
>
> **Se quedan como FAQ corta** (una respuesta de 2–3 líneas, sin pasos): impuestos, no se crean nuevos (9, captura 05),
> hora del equipo (8), caja inicial y formato de factura no editables (11), retail no maneja mesas (13),
> cierre de caja (6, ya existe la lección; solo reemplaza la FAQ de prueba).
>
> **Notas dentro de la lección existente (no FAQ ni sub-lección):**
> - Sin abonos parciales (4): nota en «Pagar, anular y convertir en documento soporte una factura de compra».
> - Resolución al facturar (2): es un paso de la lección de venta por factura electrónica. En el POS, al elegir
>   factura electrónica debajo del cliente aparece para seleccionar la resolución asociada (como en cotizaciones,
>   solo con factura electrónica). Se agrega como paso en la lección de ventas, con una nota que remite a «Asociar la
>   resolución de facturación» si aún no hay una. Falta la captura de ese paso en el POS.

**Cómo se publican:** como bloques `bot_faq` dentro de la lección indicada (la ruta que sí permite *resolver* el vacío en la
bandeja, a diferencia de `preguntas_frecuentes`). Cada respuesta sale de la propia lección; no agrego pasos ni pantallas
que la lección no tenga. Lo que las lecciones no cubren está en la sección "No lo pude redactar".

## 1. ¿Cómo aplico un descuento a un producto o a toda la venta? — lección «Venta por medio de factura electrónica» (retail)
**Variaciones:** cómo agrego descuentos · porcentajes de descuento · descuento a un solo producto · descuento general a la factura
**Respuesta:** Hay dos formas. *Por ítem:* en la lista de productos, presiona los tres puntos del producto, elige «Editar ítem», aplica el descuento porcentual y presiona «Guardar». *A toda la venta:* en «Detalle a cobrar», busca «Descuento», haz clic en «Agregar» y elige un porcentaje creado previamente. Los porcentajes se predefinen en Ajustes (Ajustes → Otros Ajustes → Descuentos).
**Cierra:** "como agregar botones de descuento", "configurar los porcentajes de descuento en el sistema".
*(La lección de venta por comprobante dice lo mismo; se puede poner la misma FAQ allí.)*

## 2. Al hacer una factura electrónica me pide seleccionar comprobante o resolución, ¿qué hago? — lección «Venta por medio de factura electrónica» (retail)
**Variaciones:** cómo asocio la resolución · me pide resolución al facturar · qué sigue después de asociar la resolución
**Respuesta:** Debajo del cliente, selecciona la resolución (o comprobante) correspondiente a la factura electrónica y sigue con el cobro. Si todavía no tienes una resolución de facturación asociada, primero hazlo con la lección «Habilitar Facturación Electronica - Asociar la resolución de facturación».
**Cierra:** "al momento de realizar factura electrónica el sistema me dice que debo seleccionar comprobante o una resolución", "COMO ASOCIAR LA RESOLUCION".

## 3. ¿Cómo agrego el IVA y otros impuestos en una factura de compra? — lección «Configurar el módulo de facturas de compra»
**Variaciones:** no me deja sumar el IVA en la factura de compra · retenciones en compras · columna de impuestos
**Respuesta:** Entra a Ajustes → Facturas de compra y activa «Uso de impuestos y retenciones» en «Sí». Con «No», la factura de compra no pide impuestos ni permite retenciones; con «Sí», se habilitan la columna de impuestos y la sección de retenciones. Es una opción global: no se elige factura por factura. No depende de que el comercio facture electrónicamente.
**Cierra (parcial):** "para ingresar una factura de compra no me deja sumarle el iva… también podrían haber descuentos" (la parte de descuentos queda sin cubrir).

## 4. ¿Puedo abonar una parte de una factura de compra a crédito? — lección «Pagar, anular y convertir en documento soporte una factura de compra»
**Variaciones:** abono a una factura de compra · pagar parcialmente a un proveedor · pagar en cuotas una compra a crédito
**Respuesta:** No. En esta versión el pago de una factura de compra es siempre por el valor total: no hay abonos parciales ni cuotas.
**Cierra:** "LE VOY A DAR EL SIGUIENTE EJEMPLO… factura por 500.000, solo le voy a abonar 200.000".

## 5. ¿Cómo cargo muchos clientes o proveedores con un Excel? — lección «Creación de clientes y proveedores»
**Variaciones:** importar contactos · cargar clientes desde Excel · plantilla de contactos
**Respuesta:** En Contactos, haz clic en «Importar» (arriba a la derecha) y luego en «Iniciar creación masiva». Descarga la plantilla de Excel de contactos, llénala respetando las columnas con asterisco (obligatorias, como nombre y tipo de contacto; las demás son opcionales), guárdala, vuelve a la plataforma, elige «Ya tengo la plantilla con contactos» y haz clic en «Cargar plantilla con contactos» para subir el archivo.
**Si te sale «tipo de documento no válido»:** revisa la pestaña «Instrucciones» de la plantilla de Excel. Ahí están todos los tipos de documento que se aceptan y los valores de los campos predeterminados; copia el valor tal como aparece allí.
**Cierra:** "estoy intentando cargar el documento con los clientes… tipo de documento válido".

## 6. ¿Cómo cierro la caja del día? — lección «Cierre de turno» (retail)
**Variaciones:** cerrar turno · cómo hago el cierre de caja · cuadrar la caja
**Respuesta:** Entra a Punto de venta → Turnos (o usa «Cerrar turno» arriba a la izquierda). Revisa el resumen del turno (ventas, ingresos, gastos y saldo inicial), digita el «Efectivo contado» —el dinero físico que tienes en caja—, que debería coincidir con el «Efectivo esperado en caja». Si hay diferencia, el sistema la calcula y debes escribir el motivo en «Observaciones». Termina con «Cerrar turno».
**Esto reemplaza una FAQ de prueba** que hoy está publicada en esa lección: «PRUEBA — como cierro la caja del dia => Prueba de que podemos crear desde aca preguntas frecuentes.» El bot la puede estar leyendo.

---

## Nuevas FAQs (con los datos que dio Jeffrey el 2026-12-21)

## 7. ¿Cómo exporto mi lista de clientes o proveedores? — lección nueva/ampliada en Reportes (o en «Creación de clientes y proveedores»)
**Variaciones:** exportar contactos · descargar clientes · lista de proveedores en Excel
**Respuesta:** Entra al menú Reportes → «Lista de Contactos», elige el tipo de contacto y el estado si quieres filtrar, y genera el reporte. Puedes exportarlo a Excel o a PDF.
**Por confirmar:** en pantalla solo vi el botón EXCEL; falta confirmar el botón de PDF.

## 8. ¿Por qué la plataforma me dice que la hora no coincide? / ¿Puedo cambiar la hora del sistema?
**Variaciones:** cambiar hora del sistema · fecha incorrecta · hora desincronizada
**Respuesta:** Bold POS usa la hora de tu computador o dispositivo y la compara con la hora de nuestro servidor para validar que todo esté sincronizado. Por eso el equipo que uses debe tener siempre la fecha y la hora correctas. No se cambia desde la plataforma: corrige la hora en el equipo.

## 9. ¿Puedo crear un impuesto nuevo?
**Variaciones:** impuesto no registrado · agregar impuesto · no aparece mi impuesto
**Respuesta:** No. Los impuestos ya vienen predeterminados en Ajustes → Impuestos y no se pueden crear nuevos. Si el que necesitas no aparece ahí, por ahora no se puede manejar en Bold POS.

## 10. ¿Cómo anulo un recibo? — lección sugerida: «Anular un recibo» (retail)
**Variaciones:** eliminar recibo · borrar un pago · deshacer un recibo de caja
**Respuesta:** Ve a Ingresos → Comprobantes (o Facturas de venta, según el documento que generaste) y abre el documento. Abajo, en la sección «Recibos», haz clic en el código del recibo. Dentro del recibo verás el botón «Eliminar». Eliminar no borra el recibo: lo anula y deja el saldo en cero.
**Captura:** `docs/lote2/img/01-recibo-boton-eliminar.jpg` (botones del recibo, recortada; no se pulsó Eliminar).

## 11. ¿Puedo editar la caja inicial, o cambiar la letra, el tamaño o la información de la factura?
**Variaciones:** editar caja inicial · cambiar tipografía de factura · reducir información del recibo · personalizar factura
**Respuesta:** No. La caja inicial no se puede editar una vez registrada, y tampoco se puede cambiar la letra, la composición ni el tamaño de la factura, ni quitar información de ella. El formato es fijo.

## 12. ¿Cómo agrego Addi, Bancolombia u otro método de pago?
**Variaciones:** nuevo método de pago · agregar medio de pago
**Respuesta:** Entra a Ajustes → Otros Ajustes → Métodos de pago y agrégalo desde ahí.

## 13. ¿Puedo crear mesas y zonas en retail?
**Respuesta:** No. La cuenta retail no maneja mesas; esa función (Ajustes → Otros Ajustes → Gestión de mesas) es solo de restaurantes.
**Bandeja:** el vacío "como puedo crear mesas y zonas" (retail) se cierra con esta aclaración: como FAQ en la lección de mesas, o descartarlo como `no_aplica`.

---

## Sigue sin redactar

| Vacío | Qué falta |
|---|---|
| usuarios, roles, cambiar de usuario | Jeffrey ofreció dictar la lección completa de usuarios y roles. |
| reportes por forma/medio de pago, extractos | Explorar Reportes → Cierre de Caja / Comprobantes. |
| editar tipo de pago de factura cerrada, nota crédito de otra fecha | Sin respuesta verificada. |
| ingresar efectivo durante el turno, cuántos turnos o cajas | La lección solo cubre abrir y cerrar. |
| abrir caja sin imprimir | Sin respuesta verificada. |

## Capturas (staging, solo lectura) en `docs/lote2/img/`
| Archivo | Para |
|---|---|
| `01-recibo-boton-eliminar.jpg` | FAQ 10, anular recibo |
| `02-ajustes-facturas-de-compra.jpg` | FAQ 3, «Uso de impuestos y retenciones» |
| `03-ajustes-descuentos.jpg` | FAQ 1, porcentajes de descuento |
| `04-ajustes-metodos-de-pago.jpg` | FAQ 12, métodos de pago (botón Nuevo) |
| `05-ajustes-impuestos.jpg` | FAQ 9, impuestos predeterminados |
| `06-turno-resumen-cerrar-turno.jpg` | FAQ 6, resumen del turno y botón «Cerrar turno» (nombre de usuario tapado) |
| `07-carga-masiva-ten-en-cuenta.jpg` | Carga masiva, aviso previo a la descarga |
| `08-venta-selector-resolucion.jpg`, `09-venta-resolucion-y-descuento.jpg` | Paso de resolución en la lección de ventas |
| `10-venta-descuento-por-item.jpg`, `11-venta-descuento-toda-la-factura.jpg` | Sub-lección de descuentos |

## Plantilla de contactos (leída del Excel descargado de staging)
- Hoja «Contacto», fila 3: **Nombre\***, **Tipo de contacto\*** (Cliente / Proveedor / Cliente/Proveedor), **Numero Documento/NIT\***, Observaciones, Direccion, **Correo electronico\***, Celular, Tel 1, Tel 2, **Tipo de Persona\***, **Tipo de Documento\***, Regimen Fiscal, Responsabilidad Fiscal (\* = obligatorio; las demás son opcionales).
- La fila 1 avisa: «Revisa la hoja 'Instrucciones'… Copia y pega los campos que necesites».
- Hoja «Instrucciones» (valores aceptados):
  - **Tipo de Persona:** Persona Jurídica, Persona Natural.
  - **Tipo de Documento:** Registro civil, Tarjeta de identidad, Cédula de ciudadanía, Cédula de extranjería, NIT, Pasaporte, Documento de identificación extranjero, PEP (Permiso Especial de Permanencia), PPT (Permiso Protección Temporal), NIT de otro país, NUIP.
  - **Régimen fiscal:** IVA, INC, IVA e INC, No aplica.
  - **Responsabilidad fiscal:** Gran contribuyente, Autorretenedor, Agente de retención IVA, Régimen simple de tributación, No aplica - Otros.
- Ojo: las filas de ejemplo de la plantilla escriben «Persona Juridica» (sin tilde) y la hoja Instrucciones dice «Persona Jurídica». Probable causa de errores de "tipo no válido"; no lo probé subiendo un archivo.
- El aviso previo a la descarga (captura 07) dice: solo clientes y proveedores nuevos; se omiten duplicados por número de identificación; hay un límite de filas por importación.

## Hallazgos en el POS de staging (venta, sin cobrar) — corrigen el texto de arriba
- **Resolución:** el selector «Resolución \*» está **arriba del panel de la venta** (junto a «Lista de precios»), no debajo del cliente. Ofrece «Comprobante» o cada resolución de factura electrónica (nombre + número). Captura 08/09.
- **Descuento por ítem:** tocar el ítem en la venta abre «Descuento por item» («Elige un descuento», de la lista de Ajustes), con Precio base + Impuesto = Precio total, Referencia y «Guardar». Captura 10.
- **Descuento a toda la factura:** en el resumen, «Descuento» con el botón «+» abre «Descuento aplicado a toda la factura»: «Descuento General %» (lista de Ajustes) **o** «Descuento General Valor $» (monto fijo). Aviso: «Este descuento no afecta impuestos». Captura 11.
- Por tanto la FAQ 1 debe mencionar también el descuento por valor en $ y el aviso de impuestos.

## Cierre de turno y facturas de compra (staging, sin confirmar nada)
- **Cerrar turno (captura 12):** el formulario muestra el resumen (ventas, ingresos, ingresos no relacionados, gastos con «Agregar», facturas de compra, saldo inicial), «Efectivo esperado en caja», «Efectivo contado», «Diferencia de caja» (se calcula al escribir: con 100,000 contados y 120,000 esperados dio -20,000), campo obligatorio «Efectivo contado», «Observaciones (opcional)» y botón «Cerrar turno». Ojo: las Observaciones son **opcionales**; la FAQ 6 decía que había que escribir el motivo si hay diferencia, y no es obligatorio. Corregir.
- **Factura de compra (captura 13):** al abrirla hay botones Descargar, Imprimir, Enviar por correo, Duplicar, Crear doc. soporte, Anular y, arriba a la derecha, «Realizar pago» (solo si está No Pagada).
- **Realizar pago (captura 14):** muestra «Valor a pagar» fijo (el total, $80,000 en el ejemplo), fecha de vencimiento, «Método de pago» obligatorio, interruptor «Asociar este pago al turno No. N», observaciones y «Pagar». **No hay campo de monto**: confirma que no hay abonos parciales (FAQ 4).
- **Anular (captura 15):** pide observaciones opcionales y «Anular»; si algún ítem quedaría con inventario negativo, avisa «Esta factura no se puede anular porque algunos ítems quedarían con inventario negativo. Revisa el inventario antes de anular.» y bloquea el botón. Va como nota en la lección de pagar/anular.
- No se pagó ni anuló ninguna factura: no hizo falta para ver las pantallas.
- **Lista de Contactos:** Jeffrey confirmó que no existe botón PDF; solo Excel. Corregir FAQ 7 y la sub-lección (decir solo Excel).

## Capturas que faltan
- Ninguna de las pedidas. Opcional: listado de facturas de compra y la lista de Reportes → Lista de Contactos con filtros.
