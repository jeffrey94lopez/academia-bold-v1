// js/historial-herramienta.js — lo que las herramientas del chat (conversor de
// inventario, códigos de barras) dejan en la conversación. Import-safe: sin DOM.
//
// Las burbujas de una herramienta solo se dibujaban: al recargar o reabrir el chat
// desaparecían, y el transcripto de soporte no tenía qué decidió el cliente. Ahora
// cada burbuja queda como mensaje de texto plano con `tool: true`. Esa marca es lo
// que lo mantiene fuera de lo que se manda al modelo (historialParaBot).

const MAX_TEXTO = 2000
export const MAX_HISTORIAL = 80

const ENTIDADES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ',
  '&aacute;': 'á', '&eacute;': 'é', '&iacute;': 'í', '&oacute;': 'ó', '&uacute;': 'ú', '&ntilde;': 'ñ' }

// HTML de una burbuja → texto plano. El decode va al final y de un solo paso: el
// texto del cliente llega escapado (&lt;b&gt;) y no debe volver a ser una etiqueta.
export function textoPlano(html) {
  const sinEtiquetas = String(html ?? '')
    .replace(/<(p|div|h[1-6]|ul|ol|fieldset)[^>]*>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|li|div|h[1-6]|fieldset|label)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
  const t = sinEtiquetas
    .replace(/&(amp|lt|gt|quot|#39|nbsp|aacute|eacute|iacute|oacute|uacute|ntilde);/g, m => ENTIDADES[m])
    .split('\n').map(l => l.replace(/[ \t]+/g, ' ').trim()).join('\n')
    .replace(/\n{2,}/g, '\n').trim()
  return t.length > MAX_TEXTO ? t.slice(0, MAX_TEXTO) + '…' : t
}

// Apunta un mensaje de herramienta en el historial local y en el transcripto.
// No repite el último mensaje si es idéntico (el arranque de la herramienta ya lo
// registra quien la lanza). → true si agregó algo.
// `herramienta`: 'inventario' | 'codigos' (queda en `tool`; antes era `true`).
export function agregarMensajeHerramienta(historial, transcripto, role, contenido, herramienta = true) {
  const content = String(contenido ?? '').trim()
  if (!content) return false
  const ultimo = historial[historial.length - 1]
  if (ultimo && ultimo.role === role && ultimo.content === content) return false
  const m = { role, content, tool: herramienta || true }
  historial.push(m)
  transcripto.push({ ...m })
  return true
}

// Cuelga archivos descargables (copias locales, ver archivos-herramienta.js) del último
// mensaje, que es el del resultado. Solo guarda id, nombre y etiqueta, no los bytes.
export function adjuntarArchivos(historial, archivos) {
  const ultimo = historial[historial.length - 1]
  if (!ultimo || !ultimo.tool || !archivos?.length) return false
  ultimo.archivos = archivos.map(({ id, nombre, etiqueta, accion }) => ({ id, nombre, etiqueta, ...(accion ? { accion } : {}) }))
  return true
}

export const idsDeArchivos = historial => historial.flatMap(m => (m.archivos ?? []).map(a => a.id))

// Qué herramienta usó una conversación (para el badge del admin): la del primer
// mensaje marcado. 'herramienta' si el mensaje es anterior a que se guardara cuál.
// → null si no usó ninguna.
export function herramientaDeMensajes(mensajes) {
  const m = (Array.isArray(mensajes) ? mensajes : []).find(x => x?.tool)
  if (!m) return null
  return m.tool === 'inventario' || m.tool === 'codigos' ? m.tool : 'herramienta'
}

const ETIQUETAS_HERRAMIENTA = { inventario: 'Inventario', codigos: 'Códigos', herramienta: 'Herramienta' }
export const etiquetaHerramienta = clave => ETIQUETAS_HERRAMIENTA[clave] ?? null

// Lo que viaja al modelo: la conversación real, sin las burbujas de herramienta.
export const historialParaBot = historial => historial.filter(m => !m.tool)

export const recortarHistorial = (historial, max = MAX_HISTORIAL) => historial.slice(-max)
