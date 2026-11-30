// Cuerpo del nodo "Armar correo" de n8n (Code node). Fuente de verdad: este archivo.
// Despues de editarlo, correr `node n8n/sync-correo.mjs` para copiarlo al JSON del workflow.
// Solo ASCII: los acentos van como entidades HTML.

// La RPC devuelve el jsonb directo. PostgREST a veces lo entrega envuelto en
// un array de un elemento, asi que se normaliza antes de leerlo.
let r = $json;
if (Array.isArray(r)) { r = r[0] || {}; }
if (r && r.data && !r.nuevos_24h && !r.urgentes) { r = r.data; }
r = r || {};
const rotos = Array.isArray(r.rotos) ? r.rotos : [];
const nuevos = Array.isArray(r.nuevos_24h) ? r.nuevos_24h : [];
const urgentes = Array.isArray(r.urgentes) ? r.urgentes : [];
const reincidentes = Number(r.reincidentes) || 0;
const corregidos = Number(r.reincidentes_corregidos) || 0;
// coalesce del lado del SQL devuelve null cuando no hay conversaciones.
const enSilencio = r.en_silencio === true;
// Una RPC vieja no trae `rotos`: se cae al conteo de reincidentes.
const hayRotos = rotos.length > 0 || reincidentes > 0;
const nRotos = rotos.length || reincidentes;

// Si no hay NADA que pida accion, no se manda correo. Un aviso diario que llega
// aunque no haya novedad se ignora en una semana. Los corregidos solo informan.
const enviar = hayRotos || urgentes.length > 0 || nuevos.length > 0 || enSilencio;

const esc = function (s) { return String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };

const DIAGNOSTICO = {
  sin_leccion: 'Sin lecci&oacute;n enlazada: no hay nada que recuperar',
  leccion_apagada: 'La lecci&oacute;n est&aacute; apagada',
  sin_embedding: 'La lecci&oacute;n no tiene embedding',
  sigue_fallando: 'Siguen preguntando tras reindexar: revisar umbral',
  cerrado_por_barrido: 'Cerrado por barrido: el bot lo respond&iacute;a sin lecci&oacute;n propia. Probar la pregunta en el bot'
};
const textoDiagnostico = function (d) {
  return Object.prototype.hasOwnProperty.call(DIAGNOSTICO, d) ? DIAGNOSTICO[d] : 'Revisar la lecci&oacute;n';
};

// El id llega de la RPC; solo se pone en el href si es un uuid, nunca tal cual.
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const enlaceVacio = function (id) {
  if (typeof id !== 'string' || !RE_UUID.test(id)) { return ''; }
  return '<br><a href="https://academia.localizadoc.com/admin.html#gaps/' + id + '" '
    + 'style="font-size:12px;font-weight:bold;color:#1d4ed8;">Abrir y probar en el bot</a>';
};

const plural = function (n, uno, varios) { return n + ' ' + (n === 1 ? uno : varios); };
const partesAsunto = [];
if (rotos.length) { partesAsunto.push(plural(rotos.length, 'vacio roto', 'vacios rotos')); }
else if (reincidentes > 0) { partesAsunto.push(plural(reincidentes, 'vacio roto', 'vacios rotos')); }
if (urgentes.length) { partesAsunto.push(plural(urgentes.length, 'urgente', 'urgentes')); }
if (nuevos.length) { partesAsunto.push(plural(nuevos.length, 'nuevo', 'nuevos')); }
let subject;
if (partesAsunto.length) {
  subject = 'BolBot: ' + (partesAsunto.length === 1
    ? partesAsunto[0]
    : partesAsunto.slice(0, -1).join(', ') + ' y ' + partesAsunto[partesAsunto.length - 1]);
} else if (enSilencio) {
  subject = 'BolBot: el registro de vacios parece roto';
} else {
  subject = 'BolBot: sin novedades';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// Honduras es UTC-6 todo el anio (sin horario de verano).
const hoy = new Date(Date.now() - 6 * 3600 * 1000);
const fecha = hoy.getUTCDate() + ' de ' + MESES[hoy.getUTCMonth()] + ' de ' + hoy.getUTCFullYear();

const FUENTE = 'font-family:Helvetica,Arial,sans-serif;';
const celda = function (n, etiqueta, color) {
  return '<td width="25%" align="center" style="padding:10px 4px;border:1px solid #e5e7eb;">'
    + '<div style="' + FUENTE + 'font-size:24px;font-weight:bold;color:' + color + ';">' + n + '</div>'
    + '<div style="' + FUENTE + 'font-size:11px;color:#6b7280;">' + etiqueta + '</div></td>';
};
const titulo = function (txt, color) {
  return '<h3 style="' + FUENTE + 'font-size:14px;margin:22px 0 8px;color:' + color + ';">' + txt + '</h3>';
};
const filaConteo = function (v) {
  return '<tr><td width="48" valign="top" style="padding:4px 0;' + FUENTE + 'font-size:14px;font-weight:bold;">'
    + esc(v.preguntas) + '&times;</td><td style="padding:4px 0;' + FUENTE + 'font-size:14px;">' + esc(v.titulo) + '</td></tr>';
};
const tablaConteo = function (arr) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + arr.map(filaConteo).join('') + '</table>';
};

const secciones = [];
if (enSilencio) {
  secciones.push('<div style="' + FUENTE + 'font-size:14px;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;padding:10px 12px;margin:16px 0 0;">'
    + '<b>El registro de vac&iacute;os parece roto.</b> El bot report&oacute; preguntas sin respuesta pero no se registr&oacute; ninguna. '
    + 'Revisa la rama de registro del workflow de n8n.</div>');
}
if (rotos.length) {
  secciones.push(titulo('Resueltos que siguen fallando &middot; ' + rotos.length, '#b91c1c')
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
    + rotos.map(function (v) {
      return '<tr><td style="padding:8px 10px;border-left:3px solid #b91c1c;background:#fef2f2;' + FUENTE + 'font-size:14px;">'
        + '<b>' + esc(v.titulo) + '</b><br><span style="font-size:12px;color:#7f1d1d;">' + textoDiagnostico(v.diagnostico) + '</span>' + enlaceVacio(v.id) + '</td></tr>'
        + '<tr><td height="6" style="font-size:0;line-height:0;">&nbsp;</td></tr>';
    }).join('') + '</table>');
} else if (reincidentes > 0) {
  secciones.push(titulo('Resueltos que siguen fallando &middot; ' + reincidentes, '#b91c1c')
    + '<p style="' + FUENTE + 'font-size:14px;margin:0;">' + reincidentes + ' vac&iacute;o(s) resueltos que siguen preguntando '
    + 'despu&eacute;s del &uacute;ltimo embedding: el contenido existe y el bot no lo est&aacute; recuperando.</p>');
}
if (urgentes.length) {
  secciones.push(titulo('Urgentes &middot; cruzaron el umbral', '#b45309') + tablaConteo(urgentes));
}
if (nuevos.length) {
  secciones.push(titulo('Nuevos en las &uacute;ltimas 24 horas', '#374151') + tablaConteo(nuevos));
}
if (corregidos > 0) {
  secciones.push('<p style="' + FUENTE + 'font-size:12px;color:#6b7280;margin:22px 0 0;">'
    + '<b>Probablemente ya corregidos &middot; ' + corregidos + '</b><br>'
    + 'Tienen preguntas anteriores a la reindexaci&oacute;n. Vuelve a Resolverlos en el admin para apagar el aviso.</p>');
}

const html = '<div style="max-width:560px;margin:0 auto;padding:16px;' + FUENTE + 'font-size:14px;color:#111827;">'
  + '<h2 style="margin:0;font-size:20px;">Bandeja de vac&iacute;os</h2>'
  + '<div style="font-size:12px;color:#6b7280;margin:2px 0 14px;">' + fecha + '</div>'
  + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>'
  + celda(nRotos, 'Siguen fallando', '#b91c1c')
  + celda(urgentes.length, 'Urgentes', '#b45309')
  + celda(nuevos.length, 'Nuevos', '#374151')
  + celda(corregidos, 'Ya corregidos', '#9ca3af')
  + '</tr></table>'
  + secciones.join('')
  + '<p style="margin:26px 0 0;"><a href="https://academia.localizadoc.com/admin.html#gaps" '
  + 'style="display:inline-block;background:#111827;color:#ffffff;text-decoration:none;font-weight:bold;padding:10px 18px;border-radius:6px;">Abrir la bandeja</a></p>'
  + '<p style="font-size:11px;color:#9ca3af;margin:18px 0 0;">Solo se env&iacute;a cuando hay novedades.</p></div>';

return [{ json: { enviar: enviar, subject: subject, html: html } }];
