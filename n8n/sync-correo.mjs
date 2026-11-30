// Copia n8n/armar-correo-vacios.js al campo jsCode del nodo "Armar correo" en
// n8n/resumen-diario-vacios.json. Conserva indentacion de 1 espacio, el estilo de
// saltos de linea del JSON (CRLF o LF) y la ausencia de salto final. Idempotente.
import { readFileSync, writeFileSync } from 'node:fs';

const rutaJson = new URL('./resumen-diario-vacios.json', import.meta.url);
const rutaFuente = new URL('./armar-correo-vacios.js', import.meta.url);

const original = readFileSync(rutaJson, 'utf8');
const crlf = original.includes('\r\n');
const terminaEnSalto = /\r?\n$/.test(original);
const fuente = readFileSync(rutaFuente, 'utf8').replace(/\r\n/g, '\n');

const wf = JSON.parse(original);
const nodo = wf.nodes.find((n) => n.name === 'Armar correo' && n.parameters && 'jsCode' in n.parameters);
if (!nodo) throw new Error('No se encontro el nodo "Armar correo" con jsCode');
nodo.parameters.jsCode = fuente;

let salida = JSON.stringify(wf, null, 1);
if (crlf) salida = salida.replace(/\n/g, '\r\n');
if (terminaEnSalto) salida += crlf ? '\r\n' : '\n';
writeFileSync(rutaJson, salida);
console.log('jsCode sincronizado en', rutaJson.pathname);
