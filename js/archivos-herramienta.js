// js/archivos-herramienta.js — copia LOCAL de los archivos que arma una herramienta del
// chat (la plantilla de inventario lista), para poder descargarlos otra vez al
// reabrir el chat. Viven en IndexedDB del navegador: nunca se suben a ningún
// servidor (el chat le promete al cliente que sus archivos no salen de su equipo).
// Todo falla en silencio: sin IndexedDB (modo privado, iframe sin permiso) el chat
// funciona igual, solo que el botón no vuelve a aparecer.

const DB = 'bold_archivos'
const STORE = 'archivos'

function abrir() {
  return new Promise((ok, fallo) => {
    if (typeof indexedDB === 'undefined') return fallo(new Error('sin_indexeddb'))
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fallo(r.error)
  })
}

// Ejecuta `fn(store)` (que devuelve un IDBRequest) y resuelve con su resultado.
async function operar(modo, fn) {
  const db = await abrir()
  try {
    return await new Promise((ok, fallo) => {
      const t = db.transaction(STORE, modo)
      const req = fn(t.objectStore(STORE))
      t.oncomplete = () => ok(req?.result)
      t.onerror = t.onabort = () => fallo(t.error)
    })
  } finally { db.close() }
}

// → true si quedó guardado.
export async function guardarArchivo(id, nombre, bytes) {
  try { await operar('readwrite', s => s.put({ id, nombre, bytes })); return true } catch { return false }
}

export async function leerArchivo(id) {
  try { return (await operar('readonly', s => s.get(id))) ?? null } catch { return null }
}

// Borra lo que ya no aparece en el historial (los ids que siguen vigentes se conservan).
export async function podarArchivos(idsVigentes) {
  try {
    const vigentes = new Set(idsVigentes)
    const claves = await operar('readonly', s => s.getAllKeys())
    const sobran = (claves ?? []).filter(k => !vigentes.has(k))
    if (sobran.length) await operar('readwrite', s => { sobran.forEach(k => s.delete(k)); return null })
  } catch {}
}

export async function borrarArchivos() {
  try { await operar('readwrite', s => s.clear()) } catch {}
}

// Etiquetas ya dibujadas (SVG) de una tanda de códigos de barras/QR. Guardar los SVG
// y no el zip evita armar cientos de PNG en cada resultado: el zip y la impresión se
// rehacen al pulsar el botón. → true si quedó guardado.
export async function guardarPiezas(id, { piezas, papel, copias }) {
  try { await operar('readwrite', s => s.put({ id, nombre: 'codigos', piezas, papel, copias })); return true } catch { return false }
}

// La lista (código + nombre) de los códigos creados en el chat; el Excel se arma al pulsar.
export async function guardarLista(id, items) {
  try {
    const lista = items.map(i => ({ codigo: i.codigo, texto: i.texto }))
    await operar('readwrite', s => s.put({ id, nombre: 'lista', lista }))
    return true
  } catch { return false }
}

// Ejecuta la acción de un botón del historial sobre lo guardado: 'imprimir', 'zip'
// o (por defecto) bajar el archivo. → false si ya no está.
export async function ejecutarGuardado(id, accion) {
  const a = await leerArchivo(id)
  if (!a) return false
  if (accion === 'lista') {
    if (!a.lista) return false
    await (await import('./barras-render.js')).descargarListaCodigos(a.lista)
    return true
  }
  if (accion === 'imprimir' || accion === 'zip') {
    if (!a.piezas) return false
    const r = await import('./barras-render.js')
    if (accion === 'zip') await r.descargarZip(a.piezas)
    else r.imprimir(a.piezas.flatMap(p => Array(a.copias || 1).fill(p.svg)), a.papel)
    return true
  }
  const url = URL.createObjectURL(new Blob([a.bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const enlace = document.createElement('a')
  enlace.href = url; enlace.download = a.nombre
  document.body.appendChild(enlace); enlace.click(); enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return true
}
