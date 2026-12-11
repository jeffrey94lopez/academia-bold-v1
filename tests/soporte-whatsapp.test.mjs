import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mensajeSoporte, urlSoporteWhatsApp } from '../js/soporte-whatsapp.js'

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
