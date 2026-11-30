// Panel y vacío que pide la URL del admin. Import-safe: sin DOM.
//
// El correo diario de vacíos enlaza a admin.html#gaps (el panel) y, en cada
// vacío resuelto que sigue fallando, a admin.html#gaps/<uuid> (el detalle, donde
// está "Probar en el bot"). Esto vive aparte porque js/admin.js no se puede
// importar en pruebas.
//
// Comparación exacta, sin normalizar mayúsculas: solo existen esos enlaces, y
// aceptar variantes ensancharía la superficie sin que nadie las genere. El id
// se valida como uuid antes de usarse: viene de la URL y acaba en una consulta.

// Sin la bandera `i`: pondría también el prefijo `#gaps` en mayúsculas como válido.
const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
const RE_VACIO = new RegExp(`^#gaps/(${UUID})$`)

export function vacioDesdeHash(hash) {
  return typeof hash === 'string' ? (RE_VACIO.exec(hash)?.[1] ?? null) : null
}

// Con el módulo apagado devuelve null: el panel no existe para ese admin.
export function panelDesdeHash(hash, { gapsOn } = {}) {
  return (hash === '#gaps' || vacioDesdeHash(hash)) && gapsOn ? 'gaps' : null
}
