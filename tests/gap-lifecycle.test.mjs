import test from 'node:test'
import assert from 'node:assert/strict'
import { estadoMostrado, registroEnSilencio, diagnosticoReincidente, reincidenteSigueRoto } from '../js/gap-lifecycle.js'

test('estadoMostrado: un vacío abierto es pendiente', () => {
  assert.equal(estadoMostrado({ estado: 'pendiente', preguntas_desde_cierre: 0 }), 'pendiente')
  // Un pendiente nunca es "reincidente": todas sus preguntas son las suyas.
  assert.equal(estadoMostrado({ estado: 'pendiente', preguntas_desde_cierre: 9 }), 'pendiente')
})

test('estadoMostrado: resuelto con UNA pregunta nueva ya es reincidente', () => {
  assert.equal(estadoMostrado({ estado: 'resuelto', preguntas_desde_cierre: 0 }), 'resuelto')
  assert.equal(estadoMostrado({ estado: 'resuelto', preguntas_desde_cierre: 1 }), 'resuelto_reincidente')
})

test('estadoMostrado: descartado necesita cruzar el umbral para volver', () => {
  assert.equal(estadoMostrado({ estado: 'descartado', preguntas_desde_cierre: 2 }), 'descartado')
  assert.equal(estadoMostrado({ estado: 'descartado', preguntas_desde_cierre: 3 }), 'descartado_reincidente')
  assert.equal(
    estadoMostrado({ estado: 'descartado', preguntas_desde_cierre: 5 }, { umbralReincidencia: 10 }),
    'descartado')
})

test('estadoMostrado: tolera contadores ausentes o nulos', () => {
  assert.equal(estadoMostrado({ estado: 'resuelto' }), 'resuelto')
  assert.equal(estadoMostrado({ estado: 'resuelto', preguntas_desde_cierre: null }), 'resuelto')
})

test('registroEnSilencio: el bot reporta vacíos pero no se registra ninguno', () => {
  const r = registroEnSilencio({
    ultimoGapConversacion: '2026-09-19T15:00:00Z',
    ultimaPreguntaRegistrada: '2026-09-17T15:00:00Z',
  })
  assert.equal(r.enSilencio, true)
  assert.equal(r.horasSinRegistrar, 48)
})

test('registroEnSilencio: dentro de la tolerancia no alarma', () => {
  const r = registroEnSilencio({
    ultimoGapConversacion: '2026-09-19T15:00:00Z',
    ultimaPreguntaRegistrada: '2026-09-19T12:00:00Z',
  })
  assert.equal(r.enSilencio, false)
  assert.equal(r.horasSinRegistrar, 3)
})

test('registroEnSilencio: nunca se registró nada pero sí hay gaps → silencio', () => {
  const r = registroEnSilencio({
    ultimoGapConversacion: '2026-09-19T15:00:00Z',
    ultimaPreguntaRegistrada: null,
  })
  assert.equal(r.enSilencio, true)
  assert.equal(r.horasSinRegistrar, null)
})

test('registroEnSilencio: sin gaps no hay nada que alarmar', () => {
  // Un día tranquilo se ve igual que un módulo muerto SOLO si se mira el
  // registro; por eso la referencia es el gap más reciente, no el reloj.
  const r = registroEnSilencio({ ultimoGapConversacion: null, ultimaPreguntaRegistrada: null })
  assert.equal(r.enSilencio, false)
})

test('registroEnSilencio: el registro más nuevo que el gap no es silencio', () => {
  const r = registroEnSilencio({
    ultimoGapConversacion: '2026-09-19T10:00:00Z',
    ultimaPreguntaRegistrada: '2026-09-19T15:00:00Z',
  })
  assert.equal(r.enSilencio, false)
  assert.equal(r.horasSinRegistrar, 0)
})

const reinc = extra => ({ estado: 'resuelto', preguntas_desde_cierre: 2,
  preguntas_desde_embedding: 0, leccion_activa: true, leccion_sin_embedding: false, ...extra })

test('diagnosticoReincidente: preguntaron antes de reindexar → ya corregido', () => {
  assert.equal(diagnosticoReincidente(reinc()), 'ya_corregido')
  assert.equal(reincidenteSigueRoto(reinc()), false)
})

test('diagnosticoReincidente: preguntaron después de reindexar → sigue fallando', () => {
  const v = reinc({ preguntas_desde_embedding: 1 })
  assert.equal(diagnosticoReincidente(v), 'sigue_fallando')
  assert.equal(reincidenteSigueRoto(v), true)
})

test('diagnosticoReincidente: lección apagada o sin embedding gana sobre la fecha', () => {
  assert.equal(diagnosticoReincidente(reinc({ leccion_activa: false })), 'leccion_apagada')
  assert.equal(diagnosticoReincidente(reinc({ leccion_sin_embedding: true })), 'sin_embedding')
  assert.equal(reincidenteSigueRoto(reinc({ leccion_sin_embedding: true })), true)
})

test('diagnosticoReincidente: sin las columnas nuevas no inventa un veredicto', () => {
  const v = { estado: 'resuelto', preguntas_desde_cierre: 3 }
  assert.equal(diagnosticoReincidente(v), 'sin_dato')
  // Sin dato se trata como roto: es lo que el panel hacía antes.
  assert.equal(reincidenteSigueRoto(v), true)
})

test('diagnosticoReincidente: solo aplica a resueltos reincidentes', () => {
  assert.equal(diagnosticoReincidente({ estado: 'pendiente', preguntas_desde_cierre: 5 }), null)
  assert.equal(diagnosticoReincidente({ estado: 'resuelto', preguntas_desde_cierre: 0 }), null)
  assert.equal(reincidenteSigueRoto({ estado: 'descartado', preguntas_desde_cierre: 9 }), false)
})

test('diagnosticoReincidente: resuelto sin lección enlazada no es "revisar umbral"', () => {
  const v = reinc({ leccion_id: null, preguntas_desde_embedding: 1, leccion_activa: null })
  assert.equal(diagnosticoReincidente(v), 'sin_leccion')
  assert.equal(reincidenteSigueRoto(v), true)
  // Con lección enlazada, el veredicto sigue saliendo de las fechas.
  assert.equal(diagnosticoReincidente(reinc({ leccion_id: 'abc', preguntas_desde_embedding: 1 })), 'sigue_fallando')
})

test('diagnosticoReincidente: sin lección y cerrado por un barrido es otro caso', () => {
  const base = { leccion_id: null, preguntas_desde_embedding: 1 }
  assert.equal(diagnosticoReincidente(reinc({ ...base, resuelto_por: 'barrido 2026-11-01' })), 'cerrado_por_barrido')
  assert.equal(diagnosticoReincidente(reinc({ ...base, resuelto_por: 'soporte@mpl.hn' })), 'sin_leccion')
  assert.equal(diagnosticoReincidente(reinc({ ...base, resuelto_por: null })), 'sin_leccion')
  assert.equal(reincidenteSigueRoto(reinc({ ...base, resuelto_por: 'barrido 2026-11-01' })), true)
  // Con lección enlazada, quien lo cerró no cambia el veredicto.
  assert.equal(diagnosticoReincidente(reinc({ leccion_id: 'abc', resuelto_por: 'barrido x', preguntas_desde_embedding: 1 })), 'sigue_fallando')
})
