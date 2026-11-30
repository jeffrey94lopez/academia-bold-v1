import test from 'node:test'
import assert from 'node:assert/strict'
import { panelDesdeHash, vacioDesdeHash } from '../js/admin-hash.js'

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

const ID = '3f2b8c1e-9d4a-4b7e-8a61-0c5d2e9f7a10'

test('vacioDesdeHash: #gaps/<uuid> devuelve el id', () => {
  assert.equal(vacioDesdeHash(`#gaps/${ID}`), ID)
})

test('vacioDesdeHash: cualquier otra cosa devuelve null', () => {
  for (const h of ['#gaps', '#gaps/', '#gaps/abc', `#gaps/${ID}/x`, `#gaps/${ID}?q=1`,
    `#otro/${ID}`, `#GAPS/${ID}`, `gaps/${ID}`, `#gaps/${ID}"><b>`, '', undefined]) {
    assert.equal(vacioDesdeHash(h), null, String(h))
  }
})

test('panelDesdeHash: #gaps/<uuid> también abre gaps, solo con el módulo encendido', () => {
  assert.equal(panelDesdeHash(`#gaps/${ID}`, { gapsOn: true }), 'gaps')
  assert.equal(panelDesdeHash(`#gaps/${ID}`, { gapsOn: false }), null)
  assert.equal(panelDesdeHash('#gaps/abc', { gapsOn: true }), null)
})
