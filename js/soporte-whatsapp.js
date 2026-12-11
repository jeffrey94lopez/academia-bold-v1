// Enlace al WhatsApp de soporte de Bold POS con los datos del comercio ya
// escritos, para que soporte no tenga que pedirlos. Módulo puro (sin DOM) para
// poder probarlo en Node.
//
// El correo sí va aquí aunque no lo guardamos en las conversaciones: este texto
// no se almacena en ningún lado, solo prellena el chat y el usuario decide si
// lo envía.

const TELEFONO_SOPORTE = '573171109500'
const SALUDO = 'Hola, necesito su ayuda en Bold POS.'

/** Texto del mensaje. `ctx` es el de getContextoBold() (o null). */
export function mensajeSoporte(ctx) {
  const lineas = [SALUDO]
  if (ctx?.accountId) lineas.push(`Mi ID de cuenta es: ${ctx.accountId}`)
  if (ctx?.user?.email) lineas.push(`Mi correo es: ${ctx.user.email}`)
  if (ctx?.businessName) lineas.push(`Empresa: ${ctx.businessName}`)
  return lineas.join('\n')
}

export function urlSoporteWhatsApp(ctx) {
  // encodeURIComponent y no URLSearchParams: este deja los espacios como "+",
  // y no todas las versiones de WhatsApp los vuelven a convertir en espacios.
  return `https://api.whatsapp.com/send?phone=${TELEFONO_SOPORTE}&text=${encodeURIComponent(mensajeSoporte(ctx))}`
}
