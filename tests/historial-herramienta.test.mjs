import test from 'node:test'
import assert from 'node:assert/strict'
import { textoPlano, agregarMensajeHerramienta, historialParaBot, recortarHistorial, adjuntarArchivos, idsDeArchivos, herramientaDeMensajes, etiquetaHerramienta } from '../js/historial-herramienta.js'

test('textoPlano: quita etiquetas, decodifica entidades y conserva saltos', () => {
  assert.equal(textoPlano('<b>Hola</b> &amp; adi&oacute;s'), 'Hola & adi&oacute;s'.replace('&oacute;', 'ó'))
  assert.equal(textoPlano('<p>Uno</p><p>Dos</p>'), 'Uno\nDos')
  assert.equal(textoPlano('A<br>B'), 'A\nB')
  assert.equal(textoPlano('<ul><li>x</li><li>y</li></ul>'), '• x\n• y')
})

test('textoPlano: un párrafo pegado a una línea en negrita arranca en línea nueva', () => {
  assert.equal(textoPlano('<b>Antes de empezar:</b><p>Tu cuenta</p>'), 'Antes de empezar:\nTu cuenta')
})

test('textoPlano: lo que parece HTML en el texto del cliente queda como texto', () => {
  // El cliente escribió "<script>" y burbuja() lo escapó a &lt;script&gt; antes.
  assert.equal(textoPlano('&lt;script&gt;alert(1)&lt;/script&gt;'), '<script>alert(1)</script>')
})

test('textoPlano: recorta lo larguísimo', () => {
  const t = textoPlano('x'.repeat(5000))
  assert.ok(t.length <= 2001)
  assert.ok(t.endsWith('…'))
})

test('agregarMensajeHerramienta: apunta en historial y transcripto, marcado como de herramienta', () => {
  const h = [], s = []
  assert.equal(agregarMensajeHerramienta(h, s, 'user', 'Solo tengo esta sucursal'), true)
  assert.deepEqual(h, [{ role: 'user', content: 'Solo tengo esta sucursal', tool: true }])
  assert.deepEqual(s, [{ role: 'user', content: 'Solo tengo esta sucursal', tool: true }])
})

test('agregarMensajeHerramienta: ignora vacíos y no repite el último mensaje igual', () => {
  const h = [{ role: 'assistant', content: 'Claro, te ayudo' }], s = []
  assert.equal(agregarMensajeHerramienta(h, s, 'assistant', '   '), false)
  assert.equal(agregarMensajeHerramienta(h, s, 'assistant', 'Claro, te ayudo'), false)
  assert.equal(h.length, 1)
  assert.equal(s.length, 0)
})

test('agregarMensajeHerramienta: dos respuestas iguales del cliente seguidas sí se guardan', () => {
  const h = [], s = []
  agregarMensajeHerramienta(h, s, 'user', 'Sí')
  agregarMensajeHerramienta(h, s, 'assistant', '¿Seguro?')
  assert.equal(agregarMensajeHerramienta(h, s, 'user', 'Sí'), true)
  assert.equal(h.length, 3)
})

test('historialParaBot: no manda al modelo los mensajes de herramienta', () => {
  const h = [
    { role: 'user', content: 'quiero pasar mi inventario' },
    { role: 'assistant', content: 'Claro', tool: true },
    { role: 'user', content: 'Sí', tool: true },
    { role: 'user', content: 'otra duda' },
  ]
  assert.deepEqual(historialParaBot(h), [
    { role: 'user', content: 'quiero pasar mi inventario' },
    { role: 'user', content: 'otra duda' },
  ])
})

test('adjuntarArchivos: cuelga id, nombre y etiqueta del último mensaje de herramienta', () => {
  const h = [{ role: 'assistant', content: '¡Listo!', tool: true }]
  assert.equal(adjuntarArchivos(h, [{ id: 'a1', nombre: 'P.xlsx', etiqueta: 'Plantilla (3)', bytes: new Uint8Array(9) }]), true)
  assert.deepEqual(h[0].archivos, [{ id: 'a1', nombre: 'P.xlsx', etiqueta: 'Plantilla (3)' }])
})

test('adjuntarArchivos: conserva la acción (imprimir, zip) y varios botones sobre el mismo id', () => {
  const h = [{ role: 'assistant', content: '¡Listo!', tool: true }]
  adjuntarArchivos(h, [{ id: 'c1', etiqueta: 'Imprimir (6)', accion: 'imprimir' }, { id: 'c1', etiqueta: 'Descargar imágenes', accion: 'zip' }])
  assert.deepEqual(h[0].archivos, [
    { id: 'c1', nombre: undefined, etiqueta: 'Imprimir (6)', accion: 'imprimir' },
    { id: 'c1', nombre: undefined, etiqueta: 'Descargar imágenes', accion: 'zip' },
  ])
})

test('adjuntarArchivos: no toca un mensaje que no es de herramienta ni una lista vacía', () => {
  const real = [{ role: 'assistant', content: 'hola' }]
  assert.equal(adjuntarArchivos(real, [{ id: 'a1', nombre: 'x', etiqueta: 'y' }]), false)
  assert.equal(adjuntarArchivos([{ role: 'assistant', content: 'x', tool: true }], []), false)
  assert.equal(adjuntarArchivos([], [{ id: 'a1' }]), false)
})

test('idsDeArchivos: junta los ids de todos los mensajes', () => {
  const h = [{ archivos: [{ id: 'a' }, { id: 'b' }] }, { content: 'x' }, { archivos: [{ id: 'c' }] }]
  assert.deepEqual(idsDeArchivos(h), ['a', 'b', 'c'])
})

test('agregarMensajeHerramienta: guarda qué herramienta es', () => {
  const h = [], s = []
  agregarMensajeHerramienta(h, s, 'user', 'Sí', 'codigos')
  assert.equal(h[0].tool, 'codigos')
  assert.equal(s[0].tool, 'codigos')
})

test('herramientaDeMensajes: identifica la herramienta de una conversación', () => {
  assert.equal(herramientaDeMensajes([{ role: 'user', content: 'hola' }]), null)
  assert.equal(herramientaDeMensajes([]), null)
  assert.equal(herramientaDeMensajes(null), null)
  assert.equal(herramientaDeMensajes([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b', tool: 'inventario' }]), 'inventario')
  assert.equal(herramientaDeMensajes([{ tool: 'codigos' }]), 'codigos')
  // Mensajes guardados antes de que se registrara cuál era.
  assert.equal(herramientaDeMensajes([{ tool: true }]), 'herramienta')
  // Un valor raro no se muestra tal cual.
  assert.equal(herramientaDeMensajes([{ tool: '<b>x</b>' }]), 'herramienta')
})

test('etiquetaHerramienta: nombre legible o null', () => {
  assert.equal(etiquetaHerramienta('inventario'), 'Inventario')
  assert.equal(etiquetaHerramienta('codigos'), 'Códigos')
  assert.equal(etiquetaHerramienta('herramienta'), 'Herramienta')
  assert.equal(etiquetaHerramienta(null), null)
})

test('recortarHistorial: conserva los últimos N', () => {
  const h = Array.from({ length: 100 }, (_, i) => ({ role: 'user', content: String(i) }))
  const r = recortarHistorial(h, 80)
  assert.equal(r.length, 80)
  assert.equal(r[0].content, '20')
})
