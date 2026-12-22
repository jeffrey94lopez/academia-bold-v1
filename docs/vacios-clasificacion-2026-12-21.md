# Clasificación de la bandeja de vacíos — 2026-12-21

Fuente: panel admin en producción (99 pendientes, 4 "resueltos que vuelven", 1 "descartado que vuelve").
Cruzado contra las 52 lecciones y las 22 filas de `preguntas_frecuentes` publicadas hoy.

**Límite:** clasifiqué leyendo los títulos de los vacíos y de las lecciones, no el contenido de cada
lección. Antes de escribir algo, probar la pregunta en el bot: si ya responde, el vacío es de
recuperación (umbral/embedding), no de contenido.

**Sub-lección:** hoy no existe (`lecciones` es plana, sin `parent_id`). Marcada como "sub-lección" =
lección nueva, corta, enlazada desde la lección madre. Si se quiere jerarquía real, es un proyecto aparte.

## A. Lecciones nuevas (tema con varios pasos, ninguna lección lo cubre)

| # | Lección propuesta | Vacíos que cierra | Notas |
|---|---|---|---|
| ~~1~~ | ~~Integrar tu tienda online~~ | **Descartada.** Bold POS no tiene integraciones con apps de terceros ni tiendas (Shopify, Tienda Nube, webs personalizadas). | Pasa a una FAQ de respuesta "no" (sección C) y a `solicitud` de producto. |
| 2 | Integrar Bold Pagos con Bold POS (links de pago y botón de pago) | "generar link de pago para mi página" (2×), "link sin ítem", "llaves de producción", "habilitar BOLD en mi sitio web", plan vencido + links de pago | **Corrección:** sí existe, solo con Bold Pagos, desde Ajustes > Integraciones. Pasos en `docs/faqs-vacios-lote-1.md`. Más una FAQ corta que enlaza a la lección; comisiones y pagos del exterior los atiende Bold Pagos por WhatsApp. |
| 3 | Descuentos en la venta | "botones de descuento", "porcentajes de descuento", "descuentos individuales a productos" (resuelto que vuelve), "incluir 10% de servicio" | El 10% de servicio (propina) puede ser sub-lección. |
| 4 | Usuarios, roles y seguridad de la cuenta | "cambiar de usuario" (4×, lección apagada), "iniciar sesión con rol distinto", "crearlos", "cerrar sesión, me robaron el computador", "cambiar mi celular", "cambiar perfil del administrador", "clave de acceso desde la app", "Iniciar sesión" | Ya hay FAQs de crear usuario/rol Vendedor/contraseña: la lección las enlaza. Sub-lección: sesión robada/cerrar sesiones. |
| 5 | Sucursales y multi-tienda | "crear otra tienda", "nuevo punto de venta o sucursal", "vender producto de una sucursal en otra", "préstamos entre tiendas", "numeración de facturación por sucursal" | Sub-lección: numeración por sucursal; traslados entre tiendas. |
| 6 | Costeo de productos para restaurantes | "COSTEAR MIS PRODUCTOS" (2×) | Si Bold no tiene recetas/costeo, pasa a `solicitud`. |
| 7 | Comisiones y liquidación de vendedores | "asignar ventas a cada asesor", "liquidar a un vendedor", "recibo a mi vendedor 60/40", "honorarios" | Probable `solicitud` de producto; verificar qué hace hoy. |
| 8 | Contabilidad en Bold POS: qué sí y qué no | "contabiliza caja, bancos, cuentas por cobrar", "dónde veo la contabilización de una compra", "saldos de caja y bancos", "8 millones en Nequi / 6 en tarjeta, cómo entrelazo", "nómina electrónica" | Empezar por una FAQ conceptual; lección solo si hay reportes que mostrar. |

## B. Sub-lecciones (cuelgan de una lección existente)

| Lección madre | Sub-lección | Vacíos |
|---|---|---|
| Cierre de turno / Apertura de turno | Caja durante el turno: caja inicial, ingresos y retiros de efectivo, imprimir el turno | "modificar la caja inicial y meter efectivo" (2×), "imprimo mi turno", "cierre de caja por Nequi/efectivo" |
| Reportes de Bold Pos | Reportes por medio de pago y extractos | "reporte por formas de pago" (3 variantes), "descargar extractos", "filtrar de mayor ganancia a menor" |
| Cómo gestionar créditos y apartados | Abonos parciales y mayores al monto (ventas y compras a crédito) | "abono superior al monto", "abonar 200.000 a una factura de compra de 500.000", "compra después de tener créditos" |
| Creación masiva de ítems | Edición masiva de productos | "modificaciones masivas de mis productos", "editar ítems, categoría" |
| Creación de clientes y proveedores | Importación masiva de contactos y errores comunes | "cargue de clientes: tipo de documento válido", "exportar clientes", "exportar proveedores", "actualizar proveedores" |
| Impresoras térmicas | Impresión desde tableta y en red; impresora láser | "impresora de red o conectada al computador central" (restaurantes), "instalar impresora láser" |
| Creación de notas crédito | Corregir un documento ya emitido (anular recibo, cambiar medio de pago, otra fecha, devolución que afecta la venta del día) | ver FAQs de la sección C |

## C. FAQs (una duda, una respuesta; van como bloque `bot_faq` en la lección que corresponda)

| Pregunta | Lección destino |
|---|---|
| **¿Bold POS se integra con Shopify, Tienda Nube, mi sitio web u otras apps? (respuesta: no)** Cierra 8 vacíos: integrar/vincular/enlazar Shopify (3), Tienda Nube pide clave, habilitar Bold en mi sitio web, llaves de producción, facturas de Shopify con n8n, cambiar rol de la empresa a venta por internet. | FAQ general, sin lección. El bot debe decir que no existe y orientar a la alternativa (facturar/vender dentro de Bold POS). |
| **Redirección a Bold Pagos** (integraciones, links de pago, botón de pago). Respuesta fija: Bold POS no tiene esta función, Bold Pagos sí; contacto por WhatsApp (+57) 318 586 5168, enlace `https://bold.co/whatsapp?from=site_footer&subject=sales&phone=default&text=Hola%2C+necesito+ayuda+con+uno+de+sus+productos%2C+%C2%BFPueden+darme+m%C3%A1s+informaci%C3%B3n%3F&page_section=site_footer&redirect_to=Bolbot+mobile`. Cierra además de los 8 de integraciones: "generar link de pago para mi página" (2×), "link sin ítem", "plan vencido: ¿sigo usando Links de Pago? comisiones, pagos del exterior", "habilitar BOLD en mi sitio web". | Una o dos FAQs (integraciones / links y botón de pago) con el mismo cierre. Sin lección. |
| **¿Puedo emitir facturas por webhook, n8n, API u otra automatización? (respuesta: no)** Bold POS no tiene integraciones para facturar por webhooks, n8n ni funciones similares. Cierra "facturas de Shopify con n8n"; no redirige a Bold Pagos (no factura), solo dice que no existe. Marcar `solicitud`. | Misma FAQ de integraciones, con este caso explícito. |
| ¿Cómo cambio la hora/zona horaria del sistema? | Modulo ajustes |
| ¿Cómo agrego un impuesto que no está registrado? | Modulo ajustes |
| ¿Cómo edito los datos del negocio que salen en factura y pedido? | Modulo ajustes / Formato de impresión |
| ¿Por qué DIAN dice "consulta exitosa" y no avanza? | Habilitar Facturación Electrónica en Bold POS |
| ¿Cómo cambio el proveedor tecnológico de facturación? | Habilitar Facturación Electrónica |
| ¿Qué significa "seleccionar comprobante o resolución" al facturar? / ¿Cómo asocio la resolución y qué sigue? | Asociar la resolución |
| ¿Mi empresa usa certificado de firma digital propio? | Habilitar Facturación Electrónica |
| ¿Por qué el valor unitario no sale en el comprobante pero sí en la factura electrónica? | Formato de impresión |
| ¿Cómo hago la letra más grande al imprimir? | Formato de impresión |
| ¿Puedo abrir la caja sin imprimir? | Configurar papel, corte y cajón monedero |
| ¿Cuántos turnos puedo abrir al día? ¿Cuántas cajas abiertas? | Apertura de turno |
| ¿Cómo anulo un recibo? / ¿Cómo edito el tipo de pago de una factura cerrada? / ¿Cómo actualizo el valor de un comprobante? | Creación de recibos / Notas crédito |
| ¿Cómo hago una nota crédito de otra fecha? | Notas crédito |
| ¿Cómo envío una factura de días atrás? | Venta por factura electrónica |
| ¿Cómo creo mesas y zonas? | Gestión de mesas (ya existe: revisar recuperación) |
| ¿Cómo agrego una variante a un ítem ya creado? | Creación de variantes |
| ¿Qué significa "transferencia de inventario" en ajuste? | Ajuste de inventario |
| ¿Dónde ingreso el inventario inicial / cómo ingreso productos? | Ajuste de inventario / Creación de ítems |
| ¿Cómo saco un listado para hacer inventario físico? | Reportes |
| ¿Qué medida/tamaño debe tener la imagen de un ítem? | Creación de ítems |
| ¿Cómo exporto el menú a las plataformas? | Creación de ítems (o `solicitud` si no existe) |
| ¿Cómo corrijo un número de cédula mal digitado? | Creación de clientes y proveedores |
| ¿Cómo sumo IVA y descuentos al ingresar una factura de compra? | Crear una factura de compra |
| ¿Cómo registro honorarios? | Registro de gastos |
| ¿Cómo creo el método de pago Addi / por qué no aparece Bancolombia? | Modulo ajustes |
| ¿Cómo vinculo mi cuenta de ahorros para recibir pagos? (resuelto que vuelve) | Reabrir y revisar |
| ¿Cómo pido la factura de mi suscripción? ¿Cómo cancelo el POS? ¿Mi plan vencido sigue funcionando? | Cuenta/suscripción (cancelar = `solicitud`) |
| ¿Cómo envío sugerencias / dónde está la documentación? | "¿Con quién consulto…?" |

## D. No son contenido

- **Solicitudes de producto:** integraciones con apps de terceros y tiendas online (marcar `solicitud` además
  de la FAQ, para medir la demanda). Probables además: bloquear clientes por mora o topes de crédito, nómina electrónica,
  comisiones por vendedor (si no existe), cancelar cuenta, exportar menú, costeo (si no existe).
- **Incidente de Soporte:** el enlace del Centro de Ayuda (docs.superhuman.com) "no funciona".
- **Descartar (sin contexto, seguimiento de otra conversación):** "como comerciante", "Es una pantalla",
  "como hago eso", "ya que son honorarios", "estoy en pos para restaurante?", "reunion para anclar la
  facturación de consecutivo", "Pero con eso logro que la transacción se reverse…".

## E. Los que ya tenían contenido pero fallan (arreglo técnico, no escribir)

- **"cambiar de usuario"** (4×): la lección está apagada. Encenderla o completar la del punto A4.
- **"crear una factura electrónica"** (7×, 5 comercios, descartado como Ruido): reabrir. Hay lección de venta
  por factura electrónica; es un fallo de recuperación, revisar umbral de `match_lessons`.
- **Resueltos que siguen:** descuentos individuales (cerrado por barrido); Shopify pasa a la FAQ de integraciones, cuenta de ahorros,
  caja registradora, revisar inventario: probar en el bot y reindexar.

## Orden sugerido

1. Sección E (barato, quita volumen real).
2. FAQs de la sección C (≈28 bloques, sin cambios al modelo).
3. Lecciones A4, A2, A3, A5 (más preguntas por comercio distinto). Integraciones y links de pago ya no son lecciones: van como FAQ con redirección a Bold Pagos.
4. Sub-lecciones B.
5. Confirmar con Producto A6–A8 y la sección D.
