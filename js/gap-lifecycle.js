// Estado mostrado de un vacío y veredicto del detector de silencio del
// registro. Import-safe: sin DOM y sin supabase.
//
// El estado GUARDADO son tres valores (pendiente/resuelto/descartado). El
// estado MOSTRADO agrega la reincidencia, que no es una columna sino una
// lectura de los contadores: un vacío cerrado que sigue recibiendo preguntas.
//
// Por qué importa la distinción: un resuelto reincidente NO dice "falta
// contenido" — dice que el contenido existe y el bot no lo está recuperando
// (umbral de match_lessons, embedding sin regenerar, lección apagada). Es un
// problema distinto y más barato de arreglar.

export function estadoMostrado(vacio, { umbralReincidencia = 3 } = {}) {
  const estado = vacio?.estado
  const desde = Number(vacio?.preguntas_desde_cierre ?? 0) || 0

  // Un resuelto reincide con UNA sola pregunta: escribiste la respuesta y aun
  // así alguien volvió a quedarse sin ella. No hay que esperar a que se repita.
  if (estado === 'resuelto') return desde > 0 ? 'resuelto_reincidente' : 'resuelto'

  // Un descartado sí necesita insistencia: lo cerraste a propósito, y una
  // pregunta suelta más no invalida ese juicio.
  if (estado === 'descartado') {
    return desde >= umbralReincidencia ? 'descartado_reincidente' : 'descartado'
  }

  return 'pendiente'
}

// Qué le pasa a un resuelto que volvió a recibir preguntas. Distingue lo que ya
// está corregido (preguntaron antes de que reindexaras) de lo que sigue roto:
//   cerrado_por_barrido — sin lección porque lo cerró un barrido (el bot ya lo respondía)
//   sin_leccion      — el vacío se resolvió sin lección enlazada (o se borró)
//   leccion_apagada  — la lección está inactiva, el bot no la ve
//   sin_embedding    — no tiene vector o fecha de embedding
//   sigue_fallando   — preguntaron DESPUÉS del último embedding
//   ya_corregido     — todas las preguntas son anteriores al embedding
//   sin_dato         — la RPC aún no trae las columnas (migración sin aplicar)
// null si no es un resuelto reincidente. Mismo criterio que la RPC de salud
// (add_reincidencia_tras_embedding.sql): sigue roto = todo menos ya_corregido.
export function diagnosticoReincidente(vacio) {
  if (estadoMostrado(vacio) !== 'resuelto_reincidente') return null
  if (vacio.preguntas_desde_embedding == null) return 'sin_dato'
  // `in`: la lista siempre trae leccion_id; un objeto sin la clave es un dato
  // ausente, no un vacío sin lección.
  if ('leccion_id' in vacio && vacio.leccion_id == null) {
    // Los cierra el barrido de scripts/sql/ sin ligar lección: no es un vínculo
    // perdido, y la corrección es probar la pregunta en el bot, no enlazar.
    return String(vacio.resuelto_por ?? '').startsWith('barrido') ? 'cerrado_por_barrido' : 'sin_leccion'
  }
  if (vacio.leccion_activa === false) return 'leccion_apagada'
  if (vacio.leccion_sin_embedding === true) return 'sin_embedding'
  if (Number(vacio.preguntas_desde_embedding) > 0) return 'sigue_fallando'
  return 'ya_corregido'
}

export function reincidenteSigueRoto(vacio) {
  const d = diagnosticoReincidente(vacio)
  return d !== null && d !== 'ya_corregido'
}

const HORA_MS = 3600_000

export function registroEnSilencio({
  ultimoGapConversacion,
  ultimaPreguntaRegistrada,
  horasTolerancia = 6,
} = {}) {
  // Sin gaps recientes no hay nada que registrar: un día tranquilo no es una
  // avería. La referencia es el último gap reportado, no el reloj.
  if (!ultimoGapConversacion) return { enSilencio: false, horasSinRegistrar: null }

  const gap = Date.parse(ultimoGapConversacion)
  if (Number.isNaN(gap)) return { enSilencio: false, horasSinRegistrar: null }

  if (!ultimaPreguntaRegistrada) return { enSilencio: true, horasSinRegistrar: null }

  const reg = Date.parse(ultimaPreguntaRegistrada)
  if (Number.isNaN(reg)) return { enSilencio: true, horasSinRegistrar: null }

  const horas = Math.max(0, Math.round((gap - reg) / HORA_MS))
  return { enSilencio: horas > horasTolerancia, horasSinRegistrar: horas }
}
