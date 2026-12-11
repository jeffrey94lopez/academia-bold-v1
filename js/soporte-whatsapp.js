// Enlace al WhatsApp de soporte de Bold POS con los datos del comercio ya
// escritos, para que soporte no tenga que pedirlos. Módulo puro (sin DOM) para
// poder probarlo en Node.
//
// El correo sí va aquí aunque no lo guardamos en las conversaciones: este texto
// no se almacena en ningún lado, solo prellena el chat y el usuario decide si
// lo envía.

const TELEFONO_SOPORTE = '573171109500'
const SALUDO = 'Hola, necesito su ayuda en Bold POS.'

// Tope de la consulta: alcanza para entender el caso sin que el enlace se
// vuelva enorme si el usuario pegó un texto largo.
const MAX_CONSULTA = 300

/**
 * Última pregunta que escribió el usuario en el chat. Se saltan los mensajes
 * de las herramientas (`tool`): son botones del conversor o de los códigos, no
 * la duda que lo trajo a soporte.
 */
export function ultimaPregunta(historial) {
  if (!Array.isArray(historial)) return null
  for (let i = historial.length - 1; i >= 0; i--) {
    const m = historial[i]
    if (m?.role === 'user' && !m.tool && typeof m.content === 'string' && m.content.trim()) return m.content
  }
  return null
}

function consulta(texto) {
  const s = String(texto ?? '').replace(/\s+/g, ' ').trim()
  return s.length > MAX_CONSULTA ? s.slice(0, MAX_CONSULTA - 1) + '…' : s
}

/**
 * Texto del mensaje. `ctx` es el de getContextoBold() (o null); `pregunta`, la
 * última consulta del usuario (opcional).
 */
export function mensajeSoporte(ctx, pregunta) {
  const lineas = [SALUDO]
  if (ctx?.accountId) lineas.push(`Mi ID de cuenta es: ${ctx.accountId}`)
  if (ctx?.user?.email) lineas.push(`Mi correo es: ${ctx.user.email}`)
  if (ctx?.businessName) lineas.push(`Empresa: ${ctx.businessName}`)
  const c = consulta(pregunta)
  if (c) lineas.push(`Mi consulta: ${c}`)
  return lineas.join('\n')
}

/**
 * ¿Este href lleva al WhatsApp de soporte? El bot (n8n) escribe el enlace con
 * un texto fijo dentro de su respuesta; estos son los que se reemplazan por el
 * enlace con los datos. Solo el número de soporte: otro WhatsApp (por ejemplo
 * el del comercio en un QR) no se toca.
 */
export function esEnlaceSoporte(href) {
  let u
  try { u = new URL(href) } catch { return false }
  if (u.hostname === 'api.whatsapp.com') return u.searchParams.get('phone') === TELEFONO_SOPORTE
  if (u.hostname === 'wa.me') return u.pathname === `/${TELEFONO_SOPORTE}`
  return false
}

export function urlSoporteWhatsApp(ctx, pregunta) {
  // encodeURIComponent y no URLSearchParams: este deja los espacios como "+",
  // y no todas las versiones de WhatsApp los vuelven a convertir en espacios.
  return `https://api.whatsapp.com/send?phone=${TELEFONO_SOPORTE}&text=${encodeURIComponent(mensajeSoporte(ctx, pregunta))}`
}
