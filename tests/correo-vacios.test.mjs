import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const RUTA_JSON = new URL('../n8n/resumen-diario-vacios.json', import.meta.url);
const RUTA_FUENTE = new URL('../n8n/armar-correo-vacios.js', import.meta.url);

function codigoDelNodo() {
  const wf = JSON.parse(readFileSync(RUTA_JSON, 'utf8'));
  return wf.nodes.find((n) => n.parameters && n.parameters.jsCode).parameters.jsCode;
}

function correr(payload) {
  const fn = new Function('$json', codigoDelNodo());
  return fn(payload)[0].json;
}

const normalizar = (s) => s.replace(/\r\n/g, '\n');

test('sin nada que contar no se envia', () => {
  assert.equal(correr({}).enviar, false);
  assert.equal(correr({ reincidentes_corregidos: 2 }).enviar, false);
});

test('solo vacios rotos si se envia y el asunto lo dice', () => {
  const r = correr({ rotos: [{ titulo: 'Cierre de caja', diagnostico: 'sin_leccion', preguntas_desde_cierre: 3 }] });
  assert.equal(r.enviar, true);
  assert.equal(r.subject, 'BolBot: 1 vacio roto');
});

test('el asunto resume rotos, urgentes y nuevos con plurales', () => {
  const rot = (t) => ({ titulo: t, diagnostico: 'sigue_fallando', preguntas_desde_cierre: 1 });
  const par = (t, n) => ({ titulo: t, preguntas: n });
  const a = correr({ rotos: [rot('a')], urgentes: [par('b', 4), par('c', 3)], nuevos_24h: [par('d', 1), par('e', 1), par('f', 1)] });
  assert.equal(a.subject, 'BolBot: 1 vacio roto, 2 urgentes y 3 nuevos');
  const b = correr({ rotos: [rot('a'), rot('b')], urgentes: [par('c', 5)] });
  assert.equal(b.subject, 'BolBot: 2 vacios rotos y 1 urgente');
});

test('registro roto solo', () => {
  const r = correr({ en_silencio: true });
  assert.equal(r.enviar, true);
  assert.equal(r.subject, 'BolBot: el registro de vacios parece roto');
  const rot = correr({ en_silencio: true, rotos: [{ titulo: 'ZZROTO', diagnostico: 'sin_leccion', preguntas_desde_cierre: 1 }] });
  assert.ok(r.html.includes('registro de vac'));
  assert.ok(rot.html.indexOf('registro de vac') < rot.html.indexOf('ZZROTO'));
});

test('el orden de las secciones es rotos, urgentes, nuevos, ya corregidos', () => {
  const r = correr({
    rotos: [{ titulo: 'T-roto', diagnostico: 'sin_leccion', preguntas_desde_cierre: 2 }],
    urgentes: [{ titulo: 'T-urgente', preguntas: 5 }],
    nuevos_24h: [{ titulo: 'T-nuevo', preguntas: 1 }],
    reincidentes_corregidos: 2,
  });
  const i = [
    r.html.indexOf('Resueltos que siguen fallando &middot;'),
    r.html.indexOf('Urgentes &middot;'),
    r.html.indexOf('Nuevos en las'),
    r.html.indexOf('Probablemente ya corregidos'),
  ];
  assert.ok(i.every((x) => x > -1), JSON.stringify(i));
  assert.deepEqual([...i].sort((a, b) => a - b), i);
});

test('cada diagnostico tiene su texto', () => {
  const con = (d) => correr({ rotos: [{ titulo: 'X', diagnostico: d, preguntas_desde_cierre: 1 }] }).html;
  assert.ok(con('sin_leccion').includes('lecci&oacute;n enlazada'));
  assert.ok(con('leccion_apagada').includes('apagada'));
  assert.ok(con('sin_embedding').includes('embedding'));
  assert.ok(con('sigue_fallando').includes('revisar umbral'));
  assert.ok(con('algo_raro').includes('Revisar la lecci&oacute;n'));
});

test('el html lleva los contadores, el boton y el pie', () => {
  const r = correr({ rotos: [{ titulo: 'X', diagnostico: 'sin_leccion', preguntas_desde_cierre: 1 }] });
  assert.ok(r.html.includes('Siguen fallando'));
  assert.ok(r.html.includes('Ya corregidos'));
  assert.ok(r.html.includes('href="https://academia.localizadoc.com/admin.html#gaps"'));
  assert.ok(r.html.includes('Abrir la bandeja'));
  assert.ok(r.html.includes('Solo se env'));
});

test('las secciones vacias no se pintan', () => {
  const r = correr({ rotos: [{ titulo: 'X', diagnostico: 'sin_leccion', preguntas_desde_cierre: 1 }] });
  assert.ok(!r.html.includes('Urgentes &middot;'));
  assert.ok(!r.html.includes('Nuevos en las'));
});

test('los titulos se escapan', () => {
  const titulo = '<script>a&b "x"</script>';
  const r = correr({
    rotos: [{ titulo, diagnostico: 'sin_leccion', preguntas_desde_cierre: 1 }],
    urgentes: [{ titulo, preguntas: 3 }],
    nuevos_24h: [{ titulo, preguntas: 1 }],
  });
  assert.ok(r.html.includes('&lt;script&gt;'));
  assert.ok(r.html.includes('&amp;'));
  assert.ok(!r.html.includes('<script>'));
});

test('una RPC vieja sin rotos no rompe', () => {
  const r = correr({ reincidentes: 2 });
  assert.equal(r.enviar, true);
  assert.ok(/2 vac[^<]*siguen preguntando/.test(r.html), r.html);
});

test('tolera la RPC envuelta en array o en data', () => {
  const payload = { rotos: [{ titulo: 'X', diagnostico: 'sin_leccion', preguntas_desde_cierre: 1 }], urgentes: [{ titulo: 'U', preguntas: 4 }] };
  const base = correr(payload).subject;
  assert.equal(correr([payload]).subject, base);
  assert.equal(correr({ data: payload }).subject, base);
});

test('el json y el archivo fuente no se desincronizan', () => {
  const fuente = normalizar(readFileSync(RUTA_FUENTE, 'utf8'));
  assert.equal(normalizar(codigoDelNodo()), fuente);
});
