# Borrador — lección "Creación de cotizaciones" (web, retail) — 2026-12-21 (v2)

Lección viva (activa) id `2a2592da-90f5-450d-9f54-7bd3d3d86902`. Se conservan sus pasos y enlaces; se agregan
imágenes y pasos nuevos; se quita la nota de variantes.

Capturas (de pos.stg.bold.co, en `docs/cotizaciones/img/`; se subirían a `material/cotizaciones/`):
1. `01-lista-cotizaciones.jpg` — Ingresos > Cotizaciones: botón «Nueva cotización» y columna «Link de pago» (Activo / Inactivo).
2. `02-cotizacion-con-link-de-pago.jpg` — panel «Configura tu cotización con Link de pago Bold»: interruptor activado, «Pasará a Factura electrónica» y resolución elegida.
3. `03-formulario-comprobante.jpg` — formulario cuando la cotización pasará a comprobante de venta (tabla de ítems sin columna Impuesto).
4. `04-factura-electronica-resolucion.jpg` — al elegir «Pasará a Factura electrónica» aparece «Resolución para Facturación electrónica» (obligatoria).
5. `05-lista-de-resoluciones.jpg` — el desplegable «Seleccione una resolución» con las resoluciones disponibles.
6. `06-formulario-factura-electronica.jpg` — formulario cuando pasará a factura electrónica: la tabla de ítems añade la columna **Impuesto**; abajo, «Cotización con link de pago» en Configuraciones adicionales.

## Pasos resultantes

1. Ingresa al menú principal y selecciona **Ingresos**. *(sin cambios)* + enlace «Módulo de Cotizaciones».
2. Presiona **«Nueva cotización»**, arriba a la derecha. *(+ imagen 1)*
3. En el panel que aparece, elige en qué se convertirá la cotización cuando tu cliente la pague: **Pasará a Factura electrónica** o **Pasará a Comprobante de venta**. *(+ imagen 2)*
   - **Si eliges factura electrónica**, debes elegir también la **resolución**: aparece el campo «Resolución para Facturación electrónica» (obligatorio) con el botón «Seleccione una resolución». Solo aparece con factura electrónica. Al abrirlo, se listan las resoluciones disponibles y eliges la que quieres asociar. *(+ imágenes 4 y 5)*
   - Si eliges comprobante de venta, no te pide resolución.
4. **NUEVO. Si tienes el link de pago integrado**, activa **«Cotización con Link de pago Bold»**. Tu cotización incluirá un link para que el cliente realice el pago, y cuando lo haga, **la cotización se convierte automáticamente** en factura electrónica o en comprobante de venta, según lo que elegiste en el paso anterior.
   - **Vencimiento:** el link de pago vence en la misma fecha de vencimiento que pongas en la cotización.
   - **Si el link vence:** edita la cotización y vuelve a enviarla para generar un link nuevo. El link anterior deja de funcionar.
   - ¿Aún no lo tienes integrado? Enlace a la lección **«Integrar Link de pago de Bold Pagos en Bold POS»** (`https://academia.localizadoc.com/?leccion=integrar-link-de-pago-de-bold-pagos-en-bold-pos`).
5. Confirma y llena el formulario: contacto (cliente), fechas de emisión y vencimiento, vendedor, descuento, lista de precios e ítems. Presiona **Guardar**. *(+ imagen 3 si es comprobante, imagen 6 si es factura electrónica; el interruptor del link también está en «Configuraciones adicionales»)*
   - Si es factura electrónica, la tabla de ítems incluye además la columna **Impuesto**.
   - **Nota:** el campo «Agrega un documento a la cotización» (pdf, jpeg, jpg, xlsx, xls) es solo de **control interno**. El archivo no se envía por correo ni por ningún otro medio al cliente; solo se visualiza dentro de Bold POS.
   - La fecha de vencimiento aparece sugerida un mes después de la fecha de emisión; puedes cambiarla (y con ella cambia el vencimiento del link de pago).
   - ~~Nota importante: no se pueden seleccionar ítems con variantes.~~ **Se elimina** (ya se pueden usar variantes).
6. Enlace al video «Como crear una Cotización». *(sin cambios)*

Cambios respecto a la v1: el paso 3 antes decía "si tienes la facturación electrónica activa, elige comprobante o factura"; ahora refleja lo que vi (la elección y la resolución van juntas en el panel) y añade la resolución y la conversión automática al pagar.

## Dudas que dejo abiertas

- **El panel con la elección factura/comprobante** salió siempre en la cuenta de staging, con el link integrado. No sé si quien no tiene el link integrado ve el mismo panel o solo la elección. Si es distinto, hay que separarlo.
- **«Volver a enviarla»:** lo dejé como lo dictaste; no vi el botón o canal.
- **Resolución:** no abrí el desplegable para no seleccionar nada. No sé qué muestra cada opción (prefijo, rango, vigencia).
- La lección móvil «Creación de cotizaciones desde la App Bold Pos» no se toca.
