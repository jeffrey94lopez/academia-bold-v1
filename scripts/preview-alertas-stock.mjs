// Regenera docs/alertas-stock/preview.html a partir de lecciones.mjs y las
// capturas de img/ (incrustadas en base64, para abrirla con doble clic).
//   node scripts/preview-alertas-stock.mjs
// Correrlo cada vez que cambie lecciones.mjs: la vista previa es una copia.
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { LECCIONES, IMAGENES } from '../docs/alertas-stock/lecciones.mjs'

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../docs/alertas-stock')

const img = {}
for (const [n, { archivo }] of Object.entries(IMAGENES)) {
  img[n] = 'data:image/jpeg;base64,' + (await readFile(path.join(DIR, 'img', archivo))).toString('base64')
}

// Todo el contenido es nuestro (lecciones.mjs), no entrada de usuarios: se
// pega tal cual, igual que block-renderer pinta los bloques step.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// En la vista previa los enlaces entre lecciones saltan a su sección.
const enlacesLocales = html => html.replace(/href="\/\?leccion=([a-z0-9-]+)"/g, 'href="#$1"')

let cuerpo = '<nav class="card"><strong>Lecciones</strong><ol>' +
  LECCIONES.map(l => `<li><a href="#${l.slug}">${esc(l.titulo)}</a></li>`).join('') + '</ol></nav>'

for (const l of LECCIONES) {
  const alumno = []
  const bot = []
  for (const b of l.bloques) {
    if (b.type === 'step') alumno.push(`<div class="card">${enlacesLocales(b.text)}</div>`)
    else if (b.type === 'image') {
      const n = /^@@(\d+)@@$/.exec(b.url)[1]
      alumno.push(`<figure><img src="${img[n]}" alt=""><figcaption>${esc(b.caption)}</figcaption></figure>`)
    } else if (b.type === 'bot_nota') bot.push(`<div class="card bot"><span class="tag">Nota solo para el bot</span><p>${esc(b.content)}</p></div>`)
    else if (b.type === 'bot_faq') bot.push(`<div class="card bot"><span class="tag">FAQ del bot</span><p><strong>${esc(b.pregunta)}</strong></p><p>${esc(b.respuesta)}</p><p class="var">Variaciones: ${esc(b.variaciones.split('\n').join(' · '))}</p></div>`)
  }
  // Lo del bot va al final de la vista previa: así se lee como lo ve el estudiante.
  cuerpo += `<section id="${l.slug}"><h1>${esc(l.titulo)}</h1><p class="desc">${esc(l.descripcion)}</p>${alumno.join('')}` +
    `<h2>Solo para el bot</h2>${bot.join('')}</section>`
}

const html = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Vista previa: Alertas de inventario</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;color:#1f2540;background:#f6f7fb}
h1{font-size:1.6rem;margin-top:3rem}h2{font-size:1.1rem;margin-top:2rem;color:#e8114b}.card{background:#fff;border-radius:12px;padding:1rem 1.3rem;margin:.9rem 0;box-shadow:0 1px 3px #0001}
figure{margin:.9rem 0}figure img{max-width:100%;border:1px solid #dde;border-radius:8px}figcaption{font-size:.85rem;color:#667;margin-top:.3rem}
.bot{border-left:4px solid #e8114b;background:#fff5f7}.tag{font-size:.7rem;font-weight:700;color:#e8114b;text-transform:uppercase}
.var{font-size:.8rem;color:#889}.desc{color:#556}</style><body>
${cuerpo}
</body></html>
`
await writeFile(path.join(DIR, 'preview.html'), html)
console.log(`preview.html: ${LECCIONES.length} lecciones, ${(html.length / 1024).toFixed(0)} KB`)
