// Panel que pide la URL del admin. Import-safe: sin DOM.
//
// El botón del correo diario de vacíos apunta a admin.html#gaps. Esto vive
// aparte porque js/admin.js no se puede importar en pruebas.
//
// Comparación exacta, sin normalizar mayúsculas: solo existe ese enlace, y
// aceptar variantes ensancharía la superficie sin que nadie las genere.
// Con el módulo apagado devuelve null: el panel no existe para ese admin.

export function panelDesdeHash(hash, { gapsOn } = {}) {
  return hash === '#gaps' && gapsOn ? 'gaps' : null
}
