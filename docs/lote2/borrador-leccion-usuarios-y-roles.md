# Borrador: Usuarios, vendedores y roles (2026-12-21)

Fuente: audio de Jeffrey (transcripción pegada) + pantallas verificadas en staging, retail, solo lectura (nada se guardó).
**Nada está en producción.** Capturas en `docs/lote2/img/`: `20-vendedor-nuevo.jpg`, `21-usuario-nuevo.jpg`, `23-rol-nuevo-permisos.jpg`.

> **Aviso sobre la transcripción:** el texto dice «Volt POS» en varios lugares. Lo trato como error de transcripción de **Bold POS**.
> Si no es así, avísame.

## Cómo se divide (propuesta)
Una **lección padre** («Accesos y roles: vendedores, usuarios y roles») que explica la diferencia entre las tres cosas y
enlaza a tres **sub-lecciones**. `lecciones` no tiene `parent_id`, así que cada una es lección nueva con bloque `link`.
- U1 Vendedores · U2 Usuarios · U3 Roles y permisos.
- **Retail y restaurantes:** son los mismos pasos. Una sola versión (`vertical = ambas`) con las diferencias señaladas:
  el rol **Mesero** solo existe en restaurantes (ver U3). **No pude verificar la cuenta de restaurantes en pantalla**: la
  diferencia sale solo del audio.

---

## Lección padre — Accesos y roles (categoría Configuración, vertical ambas, web)
1. `step` Entra a **Ajustes** y baja hasta **Accesos y roles**. Ahí hay tres opciones: **Vendedores**, **Usuarios** y **Roles**.
2. `step` **Vendedores:** lista de personas que puedes asignar como responsables de una venta o cotización. **No ingresan a la plataforma.**
3. `step` **Usuarios:** personas que sí inician sesión en Bold POS, con su correo y contraseña.
4. `step` **Roles:** conjuntos de permisos que defines por secciones y asignas a los usuarios.
5. `link` → Vendedores (U1) · Usuarios (U2) · Roles y permisos (U3).
- `bot_nota` Si la persona responsable de una venta ya tiene usuario, no hace falta crearla como vendedor.

## U1. Vendedores
1. `step` Ve a **Ajustes → Accesos y roles → Vendedores**.
2. `step` Un vendedor es una persona **externa que no usa Bold POS**, pero de la que necesitas saber que fue la responsable de una venta o cotización. Si esa persona ya tiene un usuario, no hace falta crearla aquí.
3. `step` Presiona **Nuevo**.
4. `step` Completa los dos campos obligatorios: **Id** (puede ser un código como 01 o el número de cédula) y **Nombre completo** (nombre y apellido, solo el nombre, o incluso una empresa; como prefieras manejarlo).
5. `image` `20-vendedor-nuevo.jpg`
6. `step` Presiona **Guardar**. Cada vendedor de la lista tiene un lápiz para editarlo y un bote para eliminarlo.
- `bot_faq` ¿Cuál es la diferencia entre un vendedor y un usuario? · variaciones: para qué sirve vendedores · crear vendedor · respuesta: el vendedor no ingresa a Bold POS, solo se asigna a ventas y cotizaciones como responsable; el usuario inicia sesión.

## U2. Usuarios
**Usuario administrador**
1. `step` Al crear la cuenta ya existe un **usuario administrador**. **No se puede eliminar** (la plataforma no permite quedarse sin usuarios), pero sí puedes cambiarle el **nombre**, la **contraseña** y el **correo electrónico** si necesitas restablecer o cambiar los datos del administrador.
2. `step` En la lista de usuarios, el administrador principal solo muestra el lápiz de editar (sin bote).

**Crear un usuario**
3. `step` Ve a **Ajustes → Accesos y roles → Usuarios** y presiona **Nuevo** (arriba a la derecha).
4. `image` `21-usuario-nuevo.jpg`
5. `step` **Sucursal\*:** elige la sucursal a la que se asigna. Si tu cuenta tiene **más de una sucursal**, esa primera selección es la sucursal en la que **siempre se abrirá la sesión** del usuario.
6. `step` **Acceso a inventarios de\*:** marca los inventarios de las sucursales que este usuario puede **vender o consultar**. Si tu cuenta tiene una sola sucursal, se habilita de forma automática.
7. `step` **Nombre\*** y **Apellido** (el apellido es opcional). Puedes usar nombres genéricos como *Cajero*, *Vendedor* o *Bodeguero*, siempre que **no uses números**.
8. `step` **Correo\*:** es el **identificador del usuario**, por eso **no se puede repetir**. Si ya está registrado en esta cuenta **o en cualquier otra cuenta de Bold POS**, te avisa que el correo ya está registrado y debes usar otro. Te recomendamos un **correo real**: si el usuario pierde la contraseña, Bold POS envía ahí un código de recuperación; con un correo falso, el administrador tendrá que restablecerla. Bold POS **no envía ninguna otra información** por correo al usuario.
9. `step` **Contraseña y confirmación:** mínimo **8 caracteres**, con **un carácter especial, una mayúscula y un número** (como se indica bajo el campo).
10. `step` **Rol\*:** elige el rol (ver U3). Por defecto existen **Administrador** y **Vendedor**; en **restaurantes** también **Mesero**. Puedes tener más de un administrador.
11. `step` **Activo:** déjalo marcado para que el usuario pueda ingresar. Presiona **Guardar**.

**Desactivar o cambiar un usuario**
12. `step` Para **impedir que un usuario ingrese**, entra a Usuarios, edita ese usuario, **desmarca Activo** y presiona **Guardar**.
13. `step` Si **restableces la contraseña** de un usuario, se **cierra su sesión** en todos los demás navegadores o dispositivos donde la tenga abierta.
14. `step` Para **cambiar el rol** de un usuario, edítalo, elige el nuevo rol y presiona **Guardar**.
- `bot_faq` ¿Cómo creo un usuario? · variaciones: agregar cajero · nuevo usuario · crear vendedor con acceso · respuesta: pasos 3–11 resumidos.
- `bot_faq` ¿Cómo deshabilito un usuario? · variaciones: quitar acceso · dar de baja un usuario · respuesta: paso 12.
- `bot_faq` ¿Por qué me dice que el correo ya está registrado? · respuesta: el correo identifica al usuario y no se puede repetir, ni en esta cuenta ni en otra de Bold POS; usa otro.
- `bot_faq` ¿Puedo eliminar al usuario administrador? · respuesta: No; no puede quedarse la cuenta sin usuarios. Sí puedes cambiarle nombre, contraseña y correo.
- `bot_faq` ¿Cómo cambio de rol a un usuario? · respuesta: paso 14. Cierra «cambiar rol».

## U3. Roles y permisos
1. `step` Ve a **Ajustes → Accesos y roles → Roles**. Verás la lista de roles. Por defecto: **Administrador** y **Vendedor**, y en **restaurantes** también **Mesero**.
2. `step` **Administrador:** siempre tiene **todos los permisos** y **no se puede modificar**.
3. `step` **Vendedor:** sí se puede editar (lápiz) para dar o quitar permisos.
4. `step` **Mesero** (solo restaurantes): viene **preestablecido** y **no se le pueden agregar ni quitar permisos**.
5. `step` **Crear un rol nuevo:** presiona **Nuevo** (abajo), escribe un **Nombre** (por ejemplo *Personal de bodega* o *Personal de facturación*) y activa o desactiva los permisos que necesite. Todos los usuarios que tengan ese rol compartirán exactamente esos permisos.
6. `image` `23-rol-nuevo-permisos.jpg`
7. `step` Los permisos están organizados en cuatro secciones: **Ajustes**, **Productos**, **General** (los módulos generales de la plataforma) y **Reportes** (qué reportes puede ver y cuáles no). Cada permiso es un interruptor (por ejemplo *Ver, Crear, Editar* y *Eliminar* Usuarios, Roles, Descuentos o Métodos de pago). El interruptor **Todos los accesos** (arriba a la derecha) los activa todos.
8. `step` Presiona **Guardar**. Después asígnalo: en **Usuarios**, edita el usuario, cambia su rol y guarda.
- `bot_faq` ¿Cómo creo un rol con permisos personalizados? · variaciones: permisos de usuario · rol de bodega · restringir qué ve un usuario · respuesta: pasos 5–8.
- `bot_faq` ¿Puedo editar el rol Administrador o Mesero? · respuesta: No. Administrador siempre tiene todos los permisos; Mesero (restaurantes) viene preestablecido. Vendedor sí se puede editar.
- `bot_nota` Verificado en pantalla: formulario «Crear rol» con las secciones Ajustes, Productos, General y Reportes. No se revisó cada permiso de Productos, General y Reportes: no listar permisos que no se vieron.

---

## Vacíos que cierra (bandeja)
«cambiar de usuario» (4×, hoy lección apagada), «cambiar rol», usuarios, roles, y los que pidan crear cajeros/vendedores. Se resuelven
contra la lección que lleva el `bot_faq`.

## Decisiones y dudas para Jeffrey
1. **Decidido (2026-12-21):** una lección padre + 3 sub-lecciones (Vendedores, Usuarios, Roles y permisos).
2. ¿Una versión para ambas verticales (mesero solo en restaurantes) o dos lecciones separadas?
3. Contraseña: en pantalla dice «mínimo 8 caracteres, un carácter especial, una mayúscula y un número»; en el audio añadiste minúscula. Usé lo que dice la pantalla.
4. «Cambiar de usuario» (cerrar sesión e iniciar con otro usuario): ¿lo agrego como paso o ya tiene lección propia?
