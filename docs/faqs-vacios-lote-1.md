# FAQs lote 1 — respuestas confirmadas por el equipo (2026-12-21)

Destino: tabla `preguntas_frecuentes` (sin lección, `vertical = ambas`), mismo formato que
"¿Con quién consulto por datáfonos, pagos QR, sonido o transacciones?".

WhatsApp Bold Pagos: https://bold.co/whatsapp?from=site_footer&subject=sales&phone=default&text=Hola%2C+necesito+ayuda+con+uno+de+sus+productos%2C+%C2%BFPueden+darme+m%C3%A1s+informaci%C3%B3n%3F&page_section=site_footer&redirect_to=Bolbot+mobile

---

## 1. ¿Bold POS se integra con Shopify, Tienda Nube, mi sitio web u otras aplicaciones?

**Respuesta:** Bold POS no tiene integraciones con aplicaciones de terceros, con tiendas en línea como Shopify o Tienda Nube, ni con sitios web personalizados. Las ventas y las facturas se hacen directamente dentro de Bold POS. La única integración de pagos disponible es con Bold Pagos (links de pago y botón de pago), que se configura en Ajustes > Integraciones.

- `link_url`: ninguno.
- Cierra: "integrar con shopify" (2×), "vinculo mi tienda en shopify", "enlazarla con Shopify", "enlazar con mitiendanube pide clave", "cambiar el rol de mi empresa… enlazarla con Shopify".
- Bandeja: `solicitud` (demanda de producto).

## 2. ¿Puedo usar links de pago o el botón de pago de Bold con Bold POS?

**Respuesta:** Sí, pero solo con los de Bold Pagos. Se activan desde Ajustes > Integraciones en Bold POS, con tus llaves de integración de Bold (los pasos están en la lección de integración con Bold Pagos). Las comisiones, los pagos con tarjetas internacionales y las dudas del servicio de links de pago las atiende Bold Pagos por WhatsApp al (+57) 318 586 5168 o en <enlace>.

- `link_url`: WhatsApp de Bold Pagos.
- Cierra: "generar un link de pago para mi página" (2×), "no puedo generar un link de pago sin item", "habilitar BOLD en mi sitio web", la consulta del plan vencido con Links de Pago.
- Bandeja: `resolver` hacia la lección del punto 4 (cuando exista).

## 3. ¿Puedo emitir facturas por webhook, n8n, API u otra automatización?

**Respuesta:** Bold POS no tiene integraciones para generar facturas por webhooks, n8n, API ni funciones similares. Las facturas electrónicas se crean directamente en Bold POS, desde la venta.

- `link_url`: ninguno.
- Cierra: "¿Bold POS permite emitir automáticamente facturas electrónicas de venta para pedidos de Shopify usando n8n?".
- Bandeja: `solicitud`.

## 4. ¿Dónde encuentro mis llaves de producción / cómo integro Bold Pagos con Bold POS? (lección o bloque `bot_faq` con pasos)

**Aclaración que debe ir primero en la respuesta:** panel.bold.co es la cuenta de Bold Pagos (la que se usa para recibir pagos o transferencias), distinta de la cuenta de Bold POS. Las llaves se sacan allá y se pegan acá.

**Respuesta (pasos que confirmaste):**

*En tu cuenta de Bold Pagos (panel.bold.co):*
1. Inicia sesión con la cuenta registrada del comercio que quieres integrar.
2. En el menú lateral, entra a "Integraciones" (en el celular, despliega el menú).
3. Elige "Llaves de integración".
4. Si es tu primera vez, selecciona "Botón de pagos" y haz clic en "Activar llaves".
5. Copia la "Llave de identidad" de la sección "Llaves de producción".

*En Bold POS (Ajustes > Integraciones):*
6. Pega la llave en el campo "Ingresa la llave de integración" para terminar la configuración.

Si no tienes cuenta de Bold Pagos, el bot manda al WhatsApp de Bold Pagos (+57 318 586 5168).

- Cierra: "donde encuentro las llaves de producción".
- Formato: por ser pasos, mejor lección corta "Integrar Bold Pagos con Bold POS" (Ajustes > Integraciones) con capturas, y la FAQ 2 enlaza a ella.

---

## Antes de publicar

- **Dos cuentas distintas:** panel.bold.co es Bold Pagos; Bold POS es otra. La FAQ 2 y la 4 lo dicen explícito.
- **Suposición que sigo sin confirmar:** que el campo "Ingresa la llave de integración" (paso 6) esté en Bold POS, Ajustes > Integraciones.
- **Nombre:** la FAQ existente usa "Bold Payments"; tú dices "Bold Pagos". Usé "Bold Pagos".
- **Sin cuenta de Bold Pagos:** supuse que se manda al WhatsApp. Confírmalo.
