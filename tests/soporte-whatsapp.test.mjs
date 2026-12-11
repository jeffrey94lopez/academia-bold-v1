import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mensajeSoporte, urlSoporteWhatsApp, ultimaPregunta, esEnlaceSoporte } from '../js/soporte-whatsapp.js'

const ctx = {
  accountId: 'a3f9-123',
  businessName: 'Tienda La Esquina',
  user: { id: 'u1', name: 'Ana', email: 'ana@tienda.hn' },
}

test('sin contexto de Bold queda solo el saludo', () => {
  assert.equal(mensajeSoporte(null), 'Hola, necesito su ayuda en Bold POS.')
})

test('con contexto agrega cuenta, correo y empresa', () => {
  assert.equal(
    mensajeSoporte(ctx),
    'Hola, necesito su ayuda en Bold POS.\n' +
      'Mi ID de cuenta es: a3f9-123\n' +
      'Mi correo es: ana@tienda.hn\n' +
      'Empresa: Tienda La Esquina'
  )
})

test('omite las líneas de los datos que no vinieron', () => {
  assert.equal(
    mensajeSoporte({ accountId: 'a3f9-123', businessName: null, user: { email: null } }),
    'Hola, necesito su ayuda en Bold POS.\nMi ID de cuenta es: a3f9-123'
  )
})

test('la URL lleva el número de soporte y el texto codificado', () => {
  const url = new URL(urlSoporteWhatsApp(ctx))
  assert.equal(url.origin + url.pathname, 'https://api.whatsapp.com/send')
  assert.equal(url.searchParams.get('phone'), '573171109500')
  assert.equal(url.searchParams.get('text'), mensajeSoporte(ctx))
})

test('un nombre con & o # no rompe la URL', () => {
  const raro = { ...ctx, businessName: 'Pollos & Co #1' }
  const url = new URL(urlSoporteWhatsApp(raro))
  assert.equal(url.searchParams.get('phone'), '573171109500')
  assert.match(url.searchParams.get('text'), /Empresa: Pollos & Co #1$/)
})

test('la consulta va al final, en una sola línea', () => {
  assert.equal(
    mensajeSoporte(null, '  ¿Cómo  anulo\nuna factura?  '),
    'Hola, necesito su ayuda en Bold POS.\nMi consulta: ¿Cómo anulo una factura?'
  )
  assert.match(mensajeSoporte(ctx, '¿Cómo anulo una factura?'), /Empresa: Tienda La Esquina\nMi consulta: ¿Cómo anulo una factura\?$/)
})

test('una consulta muy larga se recorta', () => {
  const texto = mensajeSoporte(null, 'a'.repeat(1000))
  const consulta = texto.split('Mi consulta: ')[1]
  assert.equal(consulta.length, 300)
  assert.ok(consulta.endsWith('…'))
})

test('sin consulta o vacía no agrega la línea', () => {
  assert.equal(mensajeSoporte(null, '   '), 'Hola, necesito su ayuda en Bold POS.')
  assert.equal(mensajeSoporte(null, undefined), 'Hola, necesito su ayuda en Bold POS.')
})

test('ultimaPregunta toma el último mensaje del usuario, no los de herramientas', () => {
  const historial = [
    { role: 'user', content: 'primera' },
    { role: 'assistant', content: 'r1' },
    { role: 'user', content: '¿Cómo cargo productos?' },
    { role: 'user', content: 'Con la herramienta', tool: 'inventario' },
    { role: 'assistant', content: 'r2' },
  ]
  assert.equal(ultimaPregunta(historial), '¿Cómo cargo productos?')
  assert.equal(ultimaPregunta([]), null)
  assert.equal(ultimaPregunta(undefined), null)
})

test('la URL incluye la consulta', () => {
  const url = new URL(urlSoporteWhatsApp(ctx, '¿Precio con ISV?'))
  assert.match(url.searchParams.get('text'), /Mi consulta: ¿Precio con ISV\?$/)
})

test('esEnlaceSoporte reconoce solo los enlaces al número de soporte', () => {
  assert.ok(esEnlaceSoporte('https://api.whatsapp.com/send?phone=573171109500&text=Hola%20,%20necesito%20su%20ayuda%20en%20Bold%20POS.'))
  assert.ok(esEnlaceSoporte('https://api.whatsapp.com/send?phone=573171109500'))
  assert.ok(esEnlaceSoporte('https://wa.me/573171109500?text=hola'))
  assert.ok(!esEnlaceSoporte('https://wa.me/50499999999'))
  assert.ok(!esEnlaceSoporte('https://academia.localizadoc.com/?phone=573171109500'))
  assert.ok(!esEnlaceSoporte('no es url'))
  assert.ok(!esEnlaceSoporte(undefined))
})
