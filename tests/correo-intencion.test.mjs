import test from 'node:test'
import assert from 'node:assert/strict'
import { esIntencionCorreo, textoCorreoAsociado } from '../js/correo-intencion.js'

test('detecta preguntas por el correo propio', () => {
  for (const q of [
    'CUAL ES MI CORREO ASOCIADO',
    'cuál es mi correo',
    '¿Con qué correo estoy registrado?',
    'que correo tengo asociado a la cuenta',
    'cual es el correo de mi usuario',
  ]) assert.equal(esIntencionCorreo(q), true, q)
})

test('no intercepta otras preguntas que mencionan el correo', () => {
  for (const q of [
    'como cambio mi correo',
    'cómo valido mi correo',
    'como envio la factura por correo',
    'cual es el correo de soporte',
    'quiero recuperar mi correo y contraseña',
    'el cliente no recibe el correo',
    'como creo un item',
    '',
  ]) assert.equal(esIntencionCorreo(q), false, q)
})

test('no intercepta mensajes largos', () => {
  assert.equal(esIntencionCorreo('cual es mi correo ' + 'asociado '.repeat(20)), false)
})

test('el texto lleva el correo en código', () => {
  assert.equal(textoCorreoAsociado('ana_1@comercio.com'),
    'El correo asociado a tu usuario en Bold POS es `ana_1@comercio.com`.')
})
