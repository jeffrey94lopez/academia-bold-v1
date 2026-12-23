// js/correo-intencion.js — ¿el usuario pregunta cuál es SU correo asociado?
// Detección local por palabras, igual que barras-intencion.js. La respuesta sale
// del contexto que Bold POS manda al portal y se pinta solo en el navegador:
// el correo NO viaja al bot ni al modelo (doc de integración §7.4).
import { normalizar } from './inv-numeros.js'

const CORREO = /\b(correo|email|e mail|mail)\b/
// Preguntas por el dato propio: «cuál es mi correo», «con qué correo estoy
// registrado», «qué correo tengo asociado».
const PROPIO = /\b(mi|mio|tengo|asociad[oa]|registrad[oa]|inscrit[oa]|uso|usuario|cuenta)\b/
const PREGUNTA = /\b(cual|cuales|que|con que|cual es)\b/
// «cambiar / validar / enviar el correo» son otras preguntas: no es el dato.
const NO_ES = /\b(cambi\w*|modific\w*|actualiz\w*|recuper\w*|valid\w*|verific\w*|envi\w*|mand\w*|factura\w*|soporte|clave|contrasena|olvid\w*|cliente|proveedor|comprobante|cotizacion|notificacion\w*)\b/

export function esIntencionCorreo(texto) {
  const t = normalizar(texto)
  if (!t || t.length > 100) return false
  if (NO_ES.test(t)) return false
  return CORREO.test(t) && PREGUNTA.test(t) && PROPIO.test(t)
}

// Texto de la respuesta. El correo va en código para que el markdown no
// reinterprete guiones bajos o arrobas.
export function textoCorreoAsociado(email) {
  return `El correo asociado a tu usuario en Bold POS es \`${email}\`.`
}
