import test from 'node:test'
import assert from 'node:assert/strict'
import { panelDesdeHash } from '../js/admin-hash.js'

test('panelDesdeHash: #gaps con el módulo encendido abre gaps', () => {
  assert.equal(panelDesdeHash('#gaps', { gapsOn: true }), 'gaps')
})

test('panelDesdeHash: #gaps con el módulo apagado no abre nada', () => {
  assert.equal(panelDesdeHash('#gaps', { gapsOn: false }), null)
})

test('panelDesdeHash: cualquier otro hash (o ninguno) devuelve null', () => {
  for (const h of ['', '#', '#otro', '#GAPS', undefined]) {
    assert.equal(panelDesdeHash(h, { gapsOn: true }), null)
  }
})

test('panelDesdeHash: tolera que falten las opciones', () => {
  assert.equal(panelDesdeHash('#gaps'), null)
})
