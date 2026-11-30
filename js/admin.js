import { supabase } from './supabase.js'
import { requireAuth, logout } from './auth.js'
import { uploadFile, listFiles, listAllFiles, fileExists, deleteFile, renameFile, createFolder, moveFile, publicUrlPrefix, publicUrlFor } from './upload.js'
import { renderBlocks } from './block-renderer.js'
import { copyLessonToWhatsApp } from './whatsapp-copy.js'
import { escapeHtml, slugify } from './utils.js'
import { renderResultsPanel } from './admin-analytics.js'
import { renderAnalytics } from './analytics-shell.js'
import { bizStartOfDay } from './biz-time.js'
import { logActivity } from './activity.js'
import { remapContentUrl } from './content-url.js'
import { parseLessonBlocks } from './lesson-blocks.js'
import { extractBucketUrls, countReferences, diffBrokenUrls, pathFromBucketUrl } from './bucket-urls.js'
import { evaluarBorradoCategoria } from './category-guard.js'
import { loadSettings, loadSettingsResult, saveSetting, loadVisibilityOverrides, saveLessonVisibility } from './settings.js'
import { aplicarVisibilidad, visibles } from './lesson-visibility.js'
import { APP_ENV } from './env.js'
import { embedLesson, embedTexto } from './lesson-embed.js'
import { dedupeQuestions, firstUserMessage } from './faq-suggest.js'
import { draftKey, buildDraft, shouldOfferRestore, relTime } from './lesson-draft.js'
import { construirCopia, otraVertical, puedeDuplicarse, prepararPayload } from './lesson-duplicate.js'
import { aplicaA, etiqueta, labelVertical, VERTICALES_CONTENIDO } from './vertical.js'
import { renderGapsPanel, refreshGapsBadge, pedirAbrirVacio } from './admin-gaps.js'
import { modeloAtencion, modeloUso, filasVerticales } from './home-model.js'
import { fetchVaciosSalud } from './gaps-api.js'
import { panelDesdeHash, vacioDesdeHash } from './admin-hash.js'
import { fetchLessonsSummary, fetchBotSummary } from './analytics-api.js'
import { computeRange } from './analytics-ui.js'

// Re-embebe las lecciones VISIBLES, mostrando en vivo cuáles se embebieron (✓)
// y cuáles fallaron (✗). Secuencial a propósito para no saturar el webhook.
// Saltarse las ocultas es lo que sostiene el "nace sin IA" de una copia:
// match_lessons solo mira `embedding is not null`, así que embeber una lección
// oculta la publica en el bot por la puerta de atrás.
// Estado de frescura de los embeddings: cuántas lecciones están al día (con
// embedding_updated_at) vs pendientes (sin embedding o sin fecha). Valida que
// todo quedó bien tras un re-embed, sin depender de un simple conteo de nulos.
// Las lecciones ocultas quedan fuera del conteo: una copia recién duplicada, o
// cualquier borrador que el equipo escondió, no debería pedir a gritos un
// embedding que la pondría en boca del bot con el texto sin terminar.
async function updateEmbeddingStatus() {
  const el = document.getElementById('embStatus')
  if (!el) return
  try {
    const { count: total } = await supabase.from('lecciones')
      .select('*', { count: 'exact', head: true })
      .not('active', 'is', false)
    const { count: pend, error } = await supabase.from('lecciones')
      .select('*', { count: 'exact', head: true })
      .not('active', 'is', false)
      .or('embedding.is.null,embedding_updated_at.is.null')
    if (error) throw error
    if (!pend) el.innerHTML = `<span class="text-[var(--success-150)] font-bold">✓ Embeddings al día (${total}/${total})</span>`
    else el.innerHTML = `<span class="text-[var(--warning-150)] font-bold">⚠️ ${pend} de ${total} lecciones sin embedding actualizado</span> — pulsa “Re-embeber todo”.`
  } catch (_) {
    el.innerHTML = `<span class="text-[var(--black-40)]">Aplica <code>add_embedding_updated_at.sql</code> para ver el estado de los embeddings.</span>`
  }
}

async function reembedAllLessons() {
  const btn = document.getElementById('reembedAllLessons')
  const box = document.getElementById('reembedResults')
  if (!btn || !box) return
  const original = btn.innerHTML
  btn.disabled = true
  btn.innerHTML = '<i data-lucide="loader" class="w-3.5 h-3.5 animate-spin"></i> Embebiendo…'
  lucide.createIcons()

  const { data: lessons, error } = await supabase
    .from('lecciones')
    .select('id, titulo, categoria, contenido, notas')
    .not('active', 'is', false)
    .order('orden')

  box.classList.remove('hidden')
  if (error || !lessons) {
    box.innerHTML = '<p class="text-xs font-bold text-[var(--error-100)]">No se pudieron cargar las lecciones.</p>'
    btn.disabled = false; btn.innerHTML = original; lucide.createIcons()
    return
  }

  box.innerHTML = `<p id="reembedProg" class="text-xs font-bold mb-2">Re-embebiendo 0/${lessons.length}…</p><div id="reembedLog" class="flex flex-col gap-0.5 max-h-48 overflow-y-auto text-[11px]"></div>`
  const prog = box.querySelector('#reembedProg')
  const log = box.querySelector('#reembedLog')

  const sleep = ms => new Promise(r => setTimeout(r, ms))
  const addLine = (done, titulo) => {
    const line = document.createElement('div')
    line.className = done ? 'text-[var(--success-150)]' : 'text-[var(--error-100)]'
    line.textContent = `${done ? '✓' : '✗'} ${titulo}`  // textContent evita inyección del título
    log.appendChild(line)
  }
  const embedOne = l => embedLesson(l.id, l.titulo, l.categoria, parseLessonBlocks(l.contenido), l.notas)

  // Backoff adaptativo: Vertex tiene una cuota baja de embeddings por minuto en
  // proyectos nuevos. Cuando una lección topa la cuota, esperamos cada vez más y
  // reintentamos ESA misma hasta que pase, así el proceso se ajusta al límite real.
  let ok = 0
  const fallidas = []
  const BACKOFF = [10000, 20000, 40000, 60000]
  for (let i = 0; i < lessons.length; i++) {
    const l = lessons[i]
    let done = await embedOne(l)
    for (let a = 0; !done && a < BACKOFF.length; a++) {
      prog.textContent = `Cuota de Vertex llena en "${l.titulo}" — espero ${Math.round(BACKOFF[a] / 1000)}s y reintento (${a + 1}/${BACKOFF.length})…`
      await sleep(BACKOFF[a])
      done = await embedOne(l)
    }
    if (done) { ok++; addLine(true, l.titulo) } else { fallidas.push(l); addLine(false, l.titulo) }
    prog.textContent = `Re-embebiendo ${i + 1}/${lessons.length} — ${ok} ✓…`
    await sleep(2000)  // ritmo base entre lecciones
  }
  const fail = fallidas.length
  prog.innerHTML = `Listo — <span class="text-[var(--success-150)] font-bold">${ok} embebidas ✓</span>${fail ? ` · <span class="text-[var(--error-100)] font-bold">${fail} con error ✗</span> (vuelve a pulsar para reintentarlas)` : ''}`
  btn.disabled = false; btn.innerHTML = original; lucide.createIcons()
  updateEmbeddingStatus()
}

let currentBlocks = []
let sortableInstance = null
let currentQuestions = []
let questionsSortable = null

// --- Autoguardado de borradores del editor (localStorage). Ver js/lesson-draft.js ---
let draftModalOpen = false   // el modal de lección está abierto
let draftReady = false       // ya terminó la carga inicial; recién ahí se autoguarda
let draftTimer = null        // debounce del autoguardado

function readDraft(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') } catch (_) { return null }
}
function writeDraft(key, obj) {
  try { localStorage.setItem(key, JSON.stringify(obj)) } catch (_) {}
}
function clearDraft(key) {
  try { localStorage.removeItem(key) } catch (_) {}
}
function currentDraftKey() {
  return draftKey(document.getElementById('lessonId').value)
}
// Foto del estado actual del editor (campos + bloques + preguntas en memoria).
function collectDraftState() {
  return {
    titulo: document.getElementById('lessonTitulo').value,
    descripcion: document.getElementById('lessonDescripcion').value,
    notas: document.getElementById('lessonNotas').value,
    orden: document.getElementById('lessonOrden').value,
    curso_orden: document.getElementById('lessonCursoOrden').value,
    categoria: document.getElementById('lessonCategoria').value,
    vertical: getChoice('lessonVertical') || 'retail',
    plataforma: getChoice('lessonPlataforma') || 'web',
    blocks: currentBlocks,
    questions: currentQuestions,
  }
}
function saveDraftNow() {
  if (!draftModalOpen || !draftReady) return
  writeDraft(currentDraftKey(), buildDraft(collectDraftState(), Date.now()))
  const ind = document.getElementById('lessonDraftStatus')
  if (ind) ind.textContent = 'Borrador guardado ✓'
}
function scheduleDraftSave() {
  if (!draftModalOpen || !draftReady) return
  clearTimeout(draftTimer)
  draftTimer = setTimeout(saveDraftNow, 1200)
}
// Vuelca un borrador restaurado sobre el formulario.
function applyDraftToForm(d) {
  document.getElementById('lessonTitulo').value = d.titulo || ''
  document.getElementById('lessonDescripcion').value = d.descripcion || ''
  document.getElementById('lessonNotas').value = d.notas || ''
  document.getElementById('lessonOrden').value = d.orden ?? ''
  document.getElementById('lessonCursoOrden').value = d.curso_orden ?? ''
  const cat = document.getElementById('lessonCategoria')
  if (d.categoria) cat.value = d.categoria
  setChoice('lessonVertical', d.vertical || 'retail')
  setChoice('lessonPlataforma', d.plataforma || 'web')
  currentBlocks = Array.isArray(d.blocks) ? d.blocks : []
  currentQuestions = Array.isArray(d.questions) ? d.questions : []
  renderBlockList()
  renderQuestionList()
  updatePreview()
}
// Red de seguridad: si refrescan o cierran la pestaña con el editor abierto,
// guarda el borrador de forma síncrona antes de salir.
window.addEventListener('beforeunload', () => { if (draftModalOpen && draftReady) saveDraftNow() })
let quillInstances = {}
let currentCategories = []
let materialView = localStorage.getItem('admin_material_view') || 'grid'
let _materialCurrentFiles = []
let lessonListView = localStorage.getItem('admin_lesson_list_view') || 'list'
let adminVertical = 'retail'      // filtro de vertical del panel de lecciones
// El editor abierto viene de "Duplicar": la lección nace oculta y sin embedding.
let formEsDuplicado = false
let adminPlataforma = 'all'       // 'all' | 'web' | 'mobile'
let currentFolderPath = ''
let lessonPreviewVisible = localStorage.getItem('admin_lesson_preview') !== 'false'

async function init() {
  const ok = await requireAuth()
  if (!ok) return

  document.getElementById('loginScreen').classList.add('hidden')
  document.getElementById('adminApp').classList.remove('hidden')
  document.getElementById('logoutBtn').addEventListener('click', logout)

  // Los toggles de modulos se guardan por entorno (ver js/settings.js): desde
  // aca solo se escribe la fila de APP_ENV. El badge existe porque el admin del
  // sandbox y el de produccion son identicos, y confundirlos era justamente el
  // problema. Ojo: esto NO aisla lecciones, categorias ni material, que siguen
  // siendo compartidos.
  if (APP_ENV !== 'prod') {
    const badge = document.getElementById('envBadge')
    badge.textContent = APP_ENV
    badge.title = 'Los switches de modulos que muevas aca no tocan produccion'
    badge.classList.remove('hidden')
  }

  lucide.createIcons()

  // Avatar + dropdown
  const { data: { user } } = await supabase.auth.getUser()
  const initial = (user?.user_metadata?.name || user?.email || '?')[0].toUpperCase()
  document.getElementById('avatarInitial').textContent = initial

  const avatarBtn = document.getElementById('avatarBtn')
  const dropdown  = document.getElementById('avatarDropdown')
  avatarBtn.addEventListener('click', (e) => {
    e.stopPropagation()
    dropdown.classList.toggle('hidden')
  })
  document.addEventListener('click', () => dropdown.classList.add('hidden'))
  document.getElementById('dropdownProfile').addEventListener('click', () => {
    dropdown.classList.add('hidden')
    switchPanel('profile')
  })

  initMediaLibraryModal()
  initPasteHandler()
  initFilePreviewModal()
  initRenameModal()

  // Sidebar como cajón en móvil: hamburguesa abre, backdrop/elección de panel cierra.
  const sidebar = document.querySelector('.admin-sidebar')
  const backdrop = document.getElementById('navBackdrop')
  const closeNav = () => { sidebar?.classList.remove('sidebar-open'); backdrop?.classList.add('hidden') }
  document.getElementById('navToggle')?.addEventListener('click', () => {
    sidebar?.classList.add('sidebar-open'); backdrop?.classList.remove('hidden')
  })
  backdrop?.addEventListener('click', closeNav)

  document.querySelectorAll('.admin-nav').forEach(btn => {
    btn.addEventListener('click', () => { switchPanel(btn.dataset.panel); closeNav() })
  })

  // Vacíos del bot: opt-in, igual que Curso. Apagado hasta que alguien lo
  // enciende en Mi perfil → módulos (clave `gaps_enabled`, por entorno). Sin esto
  // el panel salía para todos desde el primer día, con la tabla de preguntas
  // vacía, y `registroEnSilencio` daba true: un "el registro parece roto" para
  // una función que nunca se encendió. Si la lectura falla, loadSettings da {} y
  // el módulo queda apagado, que es el lado seguro de un opt-in.
  const gapsOn = (await loadSettings(['gaps_enabled'])).gaps_enabled === 'true'
  aplicarModuloGaps(gapsOn)

  // Los enlaces del correo diario (admin.html#gaps y #gaps/<id>) ganan sobre el panel guardado.
  // Se limpia el hash para que un refresh posterior respete el panel elegido.
  const panelHash = panelDesdeHash(location.hash, { gapsOn })
  if (panelHash) {
    // #gaps/<id>: la bandeja abre ese vacío al terminar de pintar.
    const vacioId = vacioDesdeHash(location.hash)
    if (vacioId) pedirAbrirVacio(vacioId)
    switchPanel(panelHash)
    history.replaceState(null, '', location.pathname + location.search)
  } else {
    const savedPanel = localStorage.getItem('admin_panel') || 'home'
    switchPanel(savedPanel === 'gaps' && !gapsOn ? 'home' : savedPanel)
  }
  if (gapsOn) refreshGapsBadge()
}

// Muestra u oculta el botón del sidebar. style.display y no la clase `hidden`:
// el botón ya trae `flex` y no hay que depender de cuál de las dos gane.
function aplicarModuloGaps(on) {
  const btn = document.querySelector('.admin-nav[data-panel="gaps"]')
  if (btn) btn.style.display = on ? '' : 'none'
}

async function renderHomePanel() {
  const el = document.getElementById('panel-home')
  el.innerHTML = `<p class="text-sm text-[var(--black-40)] p-6">Cargando...</p>`

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches'
  const { data: { user } } = await supabase.auth.getUser()
  const name = user?.user_metadata?.name || user?.email?.split('@')[0] || ''

  const { from, to } = computeRange('30d', new Date())
  const prev = computeRange('30d', from)
  const gapsOn = (await loadSettings(['gaps_enabled'])).gaps_enabled === 'true'

  // Cada fuente se pide por separado y se tolera que falle SOLA: si se cae la
  // del bot, las lecciones propias igual se ven. Nada de `?? 0` — lo que no
  // llega vale null y la pantalla pinta "—".
  const [salud, lecciones, bot, { data: leccionesRows }] = await Promise.all([
    gapsOn ? fetchVaciosSalud().catch(() => null) : Promise.resolve(null),
    fetchLessonsSummary(from, to, prev.from, prev.to).catch(() => null),
    fetchBotSummary(from, to).catch(() => null),
    supabase.from('lecciones').select('vertical'),
  ])

  const atencion = modeloAtencion(salud)
  const uso = modeloUso(lecciones, bot)
  const filas = filasVerticales(bot, leccionesRows)

  const v = x => (x === null || x === undefined) ? '—' : x
  const pct = x => (x === null || x === undefined) ? '—' : `${x}%`

  const tarjetaAtencion = (label, valor, alarma) => `
    <button data-ir="gaps" class="text-left ${alarma ? 'bg-[var(--coral-10)]' : 'bg-white'} border border-[var(--blue-10)] rounded-2xl p-4 hover:border-[var(--blue-100)] transition-colors">
      <p class="text-2xl font-black ${alarma ? 'text-[var(--error-100)]' : 'text-[var(--blue-100)]'}">${v(valor)}</p>
      <p class="text-[10px] font-bold text-[var(--black-60)] mt-0.5">${label}</p>
    </button>`

  const tarjetaUso = (label, valor, nota) => `
    <div class="bg-white border border-[var(--blue-10)] rounded-2xl p-4">
      <p class="text-2xl font-black text-[var(--blue-100)]">${v(valor)}</p>
      <p class="text-[10px] font-bold text-[var(--black-60)] mt-0.5">${label}</p>
      ${nota ? `<p class="text-[10px] text-[var(--black-40)] mt-1">${nota}</p>` : ''}
    </div>`

  const filasTabla = [
    ['Conversaciones',    f => v(f.conversaciones)],
    ['Resueltas',         f => pct(f.pctResueltas)],
    ['Sin contenido',     f => v(f.sinContenido)],
    ['Lecciones propias', f => v(f.propias)],
  ]

  el.innerHTML = `
    <div class="max-w-4xl">
      <div class="mb-6">
        <p class="text-lg font-black text-[var(--black-100)]">${greeting}${name ? ', ' + escapeHtml(name) : ''} 👋</p>
        <p class="text-sm text-[var(--black-40)] mt-0.5">Esto es lo que está pasando en Bold POS AI Soporte.</p>
      </div>

      ${gapsOn ? `
      <p class="text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-2">Atender ahora</p>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        ${tarjetaAtencion('vacíos pendientes', atencion.pendientes, true)}
        ${tarjetaAtencion('incidentes · Soporte', atencion.incidentes)}
        ${tarjetaAtencion('solicitudes · Producto', atencion.solicitudes)}
        ${tarjetaAtencion('resueltos que vuelven', atencion.vuelven)}
      </div>` : ''}

      <p class="text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-2">
        Por dónde entra la gente · últimos 30 días
      </p>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-1">
        ${tarjetaUso('clics en el botón de ayuda en Bold POS', uso.aperturas)}
        ${tarjetaUso('hablaron con el bot', uso.conversaciones)}
        ${tarjetaUso('lecciones abiertas', uso.lecciones)}
        ${tarjetaUso('usaron el conversor', null, 'cuando salga de sandbox')}
      </div>
      ${(uso.aperturas && uso.lecciones !== null)
        ? `<p class="text-[11px] text-[var(--black-40)] mb-6">${Math.round(100 * uso.lecciones / uso.aperturas)} de cada 100 que entran abren una lección.</p>`
        : '<div class="mb-6"></div>'}

      <p class="text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-2">Retail contra Restaurantes</p>
      <div class="bg-white border border-[var(--blue-10)] rounded-2xl overflow-hidden mb-6">
        <table class="w-full text-xs">
          <tbody>
            <tr class="text-[var(--black-40)]">
              <td class="p-2.5"></td>
              ${filas.map(f => `<td class="p-2.5 text-right font-bold">${escapeHtml(f.nombre)}</td>`).join('')}
            </tr>
            ${filasTabla.map(([label, get]) => `
              <tr class="border-t border-[var(--blue-10)]">
                <td class="p-2.5 text-[var(--black-60)]">${label}</td>
                ${filas.map(f => `<td class="p-2.5 text-right font-bold text-[var(--black-100)]">${get(f)}</td>`).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <div class="flex gap-2 flex-wrap">
        <button id="quickNewLesson" class="px-4 py-2.5 bg-white border border-[var(--blue-10)] rounded-xl text-sm font-bold text-[var(--blue-100)] hover:border-[var(--blue-100)] transition-colors">+ Nueva lección</button>
        <button id="quickNewFaq" class="px-4 py-2.5 bg-white border border-[var(--blue-10)] rounded-xl text-sm font-bold text-[var(--blue-100)] hover:border-[var(--blue-100)] transition-colors">+ Nueva pregunta frecuente</button>
        <button id="quickAnalytics" class="px-4 py-2.5 bg-white border border-[var(--blue-10)] rounded-xl text-sm font-bold text-[var(--blue-100)] hover:border-[var(--blue-100)] transition-colors">Ver Analytics</button>
      </div>
    </div>`

  el.querySelectorAll('[data-ir]').forEach(b =>
    b.addEventListener('click', () => switchPanel(b.dataset.ir)))
  document.getElementById('quickNewLesson').addEventListener('click', () => {
    switchPanel('lessons')
    setTimeout(() => document.getElementById('lessonFormModal') && openLessonForm(), 500)
  })
  document.getElementById('quickNewFaq').addEventListener('click', () => {
    switchPanel('faq')
    setTimeout(() => document.getElementById('addFaq')?.click(), 300)
  })
  document.getElementById('quickAnalytics').addEventListener('click', () => switchPanel('analytics'))
}

function switchPanel(panel) {
  localStorage.setItem('admin_panel', panel)
  document.querySelectorAll('[id^="panel-"]').forEach(p => p.classList.add('hidden'))
  document.getElementById(`panel-${panel}`).classList.remove('hidden')
  document.querySelectorAll('.admin-nav').forEach(b => {
    const active = b.dataset.panel === panel
    b.classList.toggle('bg-[var(--blue-100)]', active)
    b.classList.toggle('text-white', active)
    b.classList.toggle('text-[var(--blue-100)]', !active && b.dataset.panel !== 'profile')
    b.classList.toggle('hover:bg-[var(--black-10)]', !active)
  })
  // breadcrumb
  const labels = {
    home: 'Inicio', lessons: 'Lecciones', faq: 'P. Frecuentes',
    glossary: 'Glosario', material: 'Material', 'material-apoyo': 'Mat. de apoyo',
    suggestions: 'Sugerencias', gaps: 'Vacíos del bot', results: 'Resultados', analytics: 'Analytics',
    activity: 'Registro', profile: 'Mi perfil'
  }
  const bc = document.getElementById('adminBreadcrumb')
  if (bc) bc.textContent = labels[panel] || panel

  if (panel === 'home') renderHomePanel()
  if (panel === 'lessons') { renderLessonsPanel(); maybePrefillNewLesson(); maybeEditLessonByCategory() }
  if (panel === 'faq') renderFaqPanel()
  if (panel === 'glossary') renderGlossaryPanel()
  if (panel === 'material') { currentFolderPath = ''; renderMaterialPanel() }
  if (panel === 'material-apoyo') renderMaterialApoyoPanel()
  if (panel === 'suggestions') renderSuggestionsPanel()
  if (panel === 'gaps') renderGapsPanel()
  if (panel === 'results') renderResultsPanel()
  if (panel === 'analytics') renderAnalytics()
  if (panel === 'activity') renderActivityLogPanel()
  if (panel === 'profile') renderProfilePanel()
}

// Puente bot→lección: si el dashboard del BolBot pidió crear una lección para
// un tema (localStorage 'prefill_lesson_categoria'), abre el editor de lección
// nueva y preselecciona esa categoría si ya existe como opción.
function maybePrefillNewLesson() {
  const cat = localStorage.getItem('prefill_lesson_categoria')
  if (!cat) return
  localStorage.removeItem('prefill_lesson_categoria')
  setTimeout(() => {
    if (!document.getElementById('lessonFormModal')) return
    openLessonForm()
    const sel = document.getElementById('lessonCategoria')
    if (sel && [...sel.options].some(o => o.value === cat)) sel.value = cat
  }, 400)
}

// Puente bot→lección (revisar/reforzar): abre la lección existente de una
// categoría para editarla. Lo dispara "Revisar respuesta" / "Reforzar contenido"
// del dashboard BolBot vía localStorage 'edit_lesson_categoria'.
async function maybeEditLessonByCategory() {
  const cat = localStorage.getItem('edit_lesson_categoria')
  if (!cat) return
  localStorage.removeItem('edit_lesson_categoria')
  const { data } = await supabase.from('lecciones').select('*').eq('categoria', cat).order('orden').limit(1)
  const lesson = data && data[0]
  setTimeout(() => {
    if (!document.getElementById('lessonFormModal')) return
    if (lesson) openLessonForm(lesson)
    else openLessonForm()
  }, 400)
}

async function renderLessonsPanel() {
  if (sortableInstance) { sortableInstance.destroy(); sortableInstance = null }
  quillInstances = {}
  const el = document.getElementById('panel-lessons')

  const [{ data: cats }, { data: lessons }, portalSettings, visOverrides] = await Promise.all([
    supabase.from('categorias').select('*').order('orden'),
    supabase.from('lecciones').select('*').order('orden'),
    loadSettings(),
    loadVisibilityOverrides(),
  ])
  currentCategories = cats || []
  // aplicarVisibilidad, NO visibles(): el admin pinta las ocultas en gris con
  // su etiqueta, no las quita de la lista.
  const allLessons = aplicarVisibilidad(lessons, visOverrides, APP_ENV)
  const verticalLabels = { retail: 'Retail', restaurantes: 'Restaurantes' }
  const plataformaLabels = { web: 'Web', mobile: 'Mobile' }

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h2 class="text-lg font-black">Lecciones</h2>
      <div class="flex gap-2">
        <button id="manageCatsBtn" class="px-3 py-2 rounded-xl text-xs font-bold text-[var(--black-60)] border border-[var(--blue-20)] hover:bg-[var(--background-page)] flex items-center gap-1.5">
          <i data-lucide="tag" class="w-3.5 h-3.5"></i> Categorías
        </button>
        <button id="reembedAllLessons" class="px-3 py-2 rounded-xl text-xs font-bold text-[var(--black-60)] border border-[var(--blue-20)] hover:bg-[var(--background-page)] flex items-center gap-1.5" title="Regenerar el embedding IA de las lecciones visibles (las ocultas se saltan)">
          <i data-lucide="brain" class="w-3.5 h-3.5"></i> Re-embeber todo
        </button>
        <button id="addLesson" class="bg-[var(--blue-100)] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:scale-105 transition-transform">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nueva lección
        </button>
      </div>
    </div>

    <div id="reembedResults" class="hidden mb-3 p-3 rounded-xl border border-[var(--blue-10)] bg-white"></div>
    <p id="embStatus" class="text-[11px] mb-3"></p>

    <div class="flex items-center gap-3 mb-4">
      <div class="relative flex-1">
        <i data-lucide="search" class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--black-40)] pointer-events-none"></i>
        <input id="lessonSearch" type="text" placeholder="Buscar lección..."
          class="w-full pl-9 pr-4 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] bg-white">
      </div>
      <div class="flex gap-0.5 border border-[var(--blue-20)] rounded-lg p-0.5 shrink-0">
        <button id="lessonViewList" class="p-1.5 rounded-md transition-colors ${lessonListView === 'list' ? 'bg-[var(--black-10)] text-[var(--black-100)]' : 'text-[var(--black-40)] hover:text-[var(--black-60)]'}" aria-label="Vista lista">
          <i data-lucide="list" class="w-4 h-4"></i>
        </button>
        <button id="lessonViewGrid" class="p-1.5 rounded-md transition-colors ${lessonListView === 'grid' ? 'bg-[var(--black-10)] text-[var(--black-100)]' : 'text-[var(--black-40)] hover:text-[var(--black-60)]'}" aria-label="Vista cuadrícula">
          <i data-lucide="grid-3x3" class="w-4 h-4"></i>
        </button>
      </div>
    </div>

    <div class="flex items-center gap-2 mb-4 flex-wrap">
      <div class="flex gap-1.5">
        <button data-adm-vertical="retail" class="adm-vertical flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-[1.5px] text-xs font-bold transition-colors">
          <i data-lucide="store" class="w-3.5 h-3.5"></i>
          <span class="adm-vertical-label transition-opacity">Retail</span>
          <span data-vertical-switch="retail" role="switch" aria-checked="true" tabindex="0" class="vert-switch ml-0.5 w-7 h-4 rounded-full relative transition-colors shrink-0" aria-label="Habilitar vertical Retail en el portal">
            <span class="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform"></span>
          </span>
        </button>
        <button data-adm-vertical="restaurantes" class="adm-vertical flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-[1.5px] text-xs font-bold transition-colors">
          <i data-lucide="utensils" class="w-3.5 h-3.5"></i>
          <span class="adm-vertical-label transition-opacity">Restaurantes</span>
          <span data-vertical-switch="restaurantes" role="switch" aria-checked="true" tabindex="0" class="vert-switch ml-0.5 w-7 h-4 rounded-full relative transition-colors shrink-0" aria-label="Habilitar vertical Restaurantes en el portal">
            <span class="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform"></span>
          </span>
        </button>
      </div>
      <div class="w-px h-5 bg-[var(--blue-20)]"></div>
      <div class="flex gap-1.5">
        <button data-adm-plataforma="all" class="adm-plataforma px-3 py-1.5 rounded-full border text-xs font-bold transition-colors">Todas</button>
        <button data-adm-plataforma="web" class="adm-plataforma flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors">
          <span class="adm-plataforma-label transition-opacity">Web</span>
          <span data-plataforma-switch="web" role="switch" aria-checked="true" tabindex="0" class="plat-switch w-7 h-4 rounded-full relative transition-colors shrink-0" aria-label="Habilitar plataforma Web en el portal">
            <span class="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform"></span>
          </span>
        </button>
        <button data-adm-plataforma="mobile" class="adm-plataforma flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-colors">
          <span class="adm-plataforma-label transition-opacity">Mobile</span>
          <span data-plataforma-switch="mobile" role="switch" aria-checked="true" tabindex="0" class="plat-switch w-7 h-4 rounded-full relative transition-colors shrink-0" aria-label="Habilitar plataforma Mobile en el portal">
            <span class="absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform"></span>
          </span>
        </button>
      </div>
    </div>

    <div id="catManager" class="hidden mb-4 bg-white rounded-2xl border border-[var(--blue-20)] p-4">
      <div class="flex items-center justify-between mb-3">
        <p class="text-[10px] font-black uppercase text-[var(--black-40)] tracking-wide">Categorías</p>
        <button id="addCatBtn" class="text-[10px] font-bold text-[var(--blue-100)] hover:underline">+ Nueva</button>
      </div>
      <div id="catList" class="space-y-1.5 mb-2">
        ${currentCategories.map(c => `
          <div class="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[var(--background-page)]">
            <span>${escapeHtml(c.emoji)}</span>
            <span class="flex-1 text-sm font-medium text-[var(--black-100)]">${escapeHtml(c.nombre)}</span>
            <button class="edit-cat text-[var(--black-40)] hover:text-[var(--black-60)] p-1" data-id="${c.id}" data-nombre="${escapeHtml(c.nombre)}" data-emoji="${escapeHtml(c.emoji)}" title="Editar" aria-label="Editar categoría ${escapeHtml(c.nombre)}">
              <i data-lucide="edit-2" class="w-3.5 h-3.5"></i>
            </button>
            <button class="del-cat text-[var(--black-40)] hover:text-[var(--blue-100)] p-1" data-id="${c.id}" data-nombre="${escapeHtml(c.nombre)}" title="Eliminar" aria-label="Eliminar categoría ${escapeHtml(c.nombre)}">
              <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        `).join('')}
      </div>
      <div id="catInlineForm" class="hidden border-t border-[var(--blue-10)] pt-3">
        <input type="hidden" id="catFormId">
        <div class="flex gap-2 mb-2">
          <input id="catFormEmoji" maxlength="2" placeholder="📁"
            class="w-12 px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-sm text-center outline-none focus:border-[var(--blue-100)]">
          <input id="catFormNombre" placeholder="Nombre de categoría"
            class="flex-1 px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
        </div>
        <div class="flex gap-2">
          <button id="cancelCatForm" class="flex-1 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs font-bold text-[var(--black-60)]">Cancelar</button>
          <button id="saveCatForm" class="flex-1 py-1.5 rounded-lg bg-[var(--blue-100)] text-white text-xs font-bold">Guardar</button>
        </div>
      </div>
    </div>

    <div id="lessonsList"></div>

    <div id="lessonFormModal" class="hidden fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-5xl flex flex-col" style="max-height:90vh">
        <div class="flex items-center justify-between px-5 py-4 border-b border-[var(--blue-10)] shrink-0">
          <h3 id="lessonFormTitle" class="font-black text-base">Nueva lección</h3>
          <div class="flex items-center gap-2">
            <button id="togglePreview" class="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-bold text-[var(--black-40)] hover:text-[var(--black-100)] hover:bg-[var(--background-page)] transition-colors" aria-label="Alternar vista previa">
              <i data-lucide="eye" class="w-3.5 h-3.5"></i>
              <span class="hidden sm:inline">Vista previa</span>
            </button>
            <button id="cancelLessonForm" class="text-[var(--black-40)] hover:text-[var(--black-100)] text-lg leading-none px-1">&#x2715;</button>
          </div>
        </div>
        <div id="lessonDraftBanner" class="hidden flex items-center gap-2 px-5 py-2 bg-[var(--warning-10)] border-b border-[var(--warning-100)] text-xs shrink-0">
          <i data-lucide="save" class="w-3.5 h-3.5 text-[var(--warning-150)]"></i>
          <span class="text-[var(--black-100)]">Tienes un borrador sin guardar (<span id="lessonDraftAge"></span>).</span>
          <button id="restoreDraftBtn" class="ml-auto px-2.5 py-1 rounded-lg bg-[var(--blue-100)] text-white font-bold">Restaurar</button>
          <button id="discardDraftBtn" class="px-2.5 py-1 rounded-lg text-[var(--black-60)] hover:bg-[var(--black-10)] font-bold">Descartar</button>
        </div>
        <div id="lessonFormGrid" class="flex-1 overflow-hidden grid" style="grid-template-columns:1fr 1fr;min-height:0">
          <div class="overflow-y-auto p-5 border-r border-[var(--blue-10)]">
            <input type="hidden" id="lessonId">
            <div class="space-y-3 mb-4">
              <div>
                <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Título</label>
                <input id="lessonTitulo" placeholder="Nombre de la lección" required
                  class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
              </div>
              <div>
                <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Descripción</label>
                <input id="lessonDescripcion" placeholder="Descripción corta visible al alumno" required
                  class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
              </div>
              <div>
                <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Categoría</label>
                <select id="lessonCategoria"
                  class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] bg-white">
                </select>
              </div>
              <div>
                <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Vertical</label>
                <div id="lessonVertical" class="flex gap-2">
                  <button type="button" data-value="retail" class="choice-opt flex-1 rounded-xl border-[1.5px] border-[var(--blue-20)] px-2 py-2 text-center text-[var(--black-60)] transition-colors">
                    <i data-lucide="store" class="w-4 h-4 mx-auto mb-0.5"></i>
                    <span class="block text-[11px] font-black">Retail</span>
                  </button>
                  <button type="button" data-value="restaurantes" class="choice-opt flex-1 rounded-xl border-[1.5px] border-[var(--blue-20)] px-2 py-2 text-center text-[var(--black-60)] transition-colors">
                    <i data-lucide="utensils" class="w-4 h-4 mx-auto mb-0.5"></i>
                    <span class="block text-[11px] font-black">Restaurantes</span>
                  </button>
                  <button type="button" data-value="ambas" class="choice-opt flex-1 rounded-xl border-[1.5px] border-[var(--blue-20)] px-2 py-2 text-center text-[var(--black-60)] transition-colors">
                    <i data-lucide="layers" class="w-4 h-4 mx-auto mb-0.5"></i>
                    <span class="block text-[11px] font-black">Ambas</span>
                  </button>
                </div>
              </div>
              <div>
                <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Plataforma</label>
                <div id="lessonPlataforma" class="flex gap-2">
                  <button type="button" data-value="web" class="choice-opt px-4 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-20)] text-[var(--black-60)] transition-colors">Web</button>
                  <button type="button" data-value="mobile" class="choice-opt px-4 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-20)] text-[var(--black-60)] transition-colors">Mobile</button>
                </div>
              </div>
            </div>
            <p class="text-[10px] font-black uppercase text-[var(--black-40)] tracking-wide mb-2">Contenido</p>
            <div id="blockList" class="space-y-2 mb-3"></div>
            <div class="border border-dashed border-[var(--blue-20)] rounded-xl p-3 mb-4 space-y-2">
              <div>
                <p class="text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-2">Agregar bloque de contenido</p>
                <div class="flex flex-wrap gap-1.5">
                  <button data-type="step"  class="add-block bg-[var(--blue-10)] text-[var(--blue-100)] text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-[var(--blue-20)]">Paso</button>
                  <button data-type="image" class="add-block bg-[var(--blue-10)] text-[var(--blue-100)] text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-[var(--blue-20)]">Imagen</button>
                  <button data-type="video" class="add-block bg-[var(--blue-10)] text-[var(--blue-100)] text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-[var(--blue-20)]">Video</button>
                  <button data-type="link"  class="add-block bg-[var(--blue-10)] text-[var(--blue-100)] text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-[var(--blue-20)]">Link</button>
                </div>
              </div>
              <div class="border-t border-dashed border-amber-200 pt-2">
                <p class="text-[9px] font-black uppercase tracking-widest text-amber-500 mb-2">Solo para bolbot POS</p>
                <div class="flex flex-wrap gap-1.5">
                  <button data-type="bot_nota"        class="add-block bg-amber-50 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-amber-100">Nota</button>
                  <button data-type="bot_advertencia" class="add-block bg-amber-50 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-amber-100">Advertencia</button>
                  <button data-type="bot_pasos"       class="add-block bg-amber-50 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-amber-100">Pasos internos</button>
                  <button data-type="bot_relacionado" class="add-block bg-amber-50 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-amber-100">Relacionado</button>
                  <button data-type="bot_faq"         class="add-block bg-amber-50 text-amber-700 text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-amber-100">Pregunta frecuente</button>
                </div>
              </div>
            </div>
            <div class="mb-4">
              <p class="text-[10px] font-black uppercase text-[var(--black-40)] tracking-wide mb-1">Notas</p>
              <textarea id="lessonNotas" placeholder="Notas adicionales (también las usa bolbot POS para responder)..." rows="3"
                class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)] resize-none"></textarea>
            </div>
            <div class="mb-4">
              <div class="flex items-center justify-between mb-2">
                <p class="text-[10px] font-black uppercase text-[var(--black-40)] tracking-wide">Examen</p>
                <button type="button" id="addQuestion" class="text-[10px] font-bold text-[var(--blue-100)] hover:underline">+ Agregar pregunta</button>
              </div>
              <div id="questionList" class="space-y-3"></div>
            </div>
            <div class="flex items-end gap-3 pt-3 border-t border-[var(--blue-10)]">
              <div>
                <p class="text-[10px] font-black uppercase text-[var(--black-40)] mb-1">Orden</p>
                <input id="lessonOrden" type="number" placeholder="1" required
                  class="w-16 px-2 py-1.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
              </div>
              <div>
                <p class="text-[10px] font-black uppercase text-[var(--black-40)] mb-1" title="Posición de la lección dentro de la pestaña Curso. Déjalo vacío si no importa: esas lecciones van al final.">Orden curso</p>
                <input id="lessonCursoOrden" type="number" min="1" placeholder="—"
                  class="w-16 px-2 py-1.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
              </div>
              <button id="saveLessonBtn" class="flex-1 py-2.5 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold">Guardar lección</button>
              <span id="lessonDraftStatus" class="text-[10px] text-[var(--black-40)] whitespace-nowrap self-center"></span>
            </div>
          </div>
          <div id="lessonPreviewPanel" class="overflow-y-auto p-5 bg-[var(--background-page)]">
            <p class="text-[10px] font-black uppercase text-[var(--black-40)] tracking-wide mb-3">&#x1F441;&#xFE0F; Vista previa del estudiante</p>
            <div class="bg-white rounded-xl p-4 shadow-sm">
              <h3 id="previewTitle" class="font-black text-sm mb-1 text-[var(--black-100)]"></h3>
              <p id="previewDesc" class="text-xs text-[var(--black-40)] mb-4"></p>
              <div id="lessonPreview"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `

  lucide.createIcons()
  renderGroupedLessons(allLessons, '')

  document.getElementById('lessonSearch').addEventListener('input', e => {
    renderGroupedLessons(allLessons, e.target.value)
  })

  const HIDE_TITLE = 'Oculta para estudiantes en el portal'

  function paintMiniSwitch(sw, enabled) {
    if (!sw) return
    sw.setAttribute('aria-checked', String(enabled))
    sw.classList.toggle('bg-[var(--success-150)]', enabled)
    sw.classList.toggle('bg-[var(--black-40)]', !enabled)
    const knob = sw.querySelector('span')
    if (knob) knob.style.transform = enabled ? 'translateX(12px)' : 'translateX(0)'
  }

  function paintAdminFilters() {
    el.querySelectorAll('.adm-vertical').forEach(b => {
      const on = b.dataset.admVertical === adminVertical
      b.classList.toggle('border-[var(--blue-100)]', on)
      b.classList.toggle('bg-[var(--blue-10)]', on)
      b.classList.toggle('text-[var(--blue-100)]', on)
      b.classList.toggle('border-[var(--blue-20)]', !on)
      b.classList.toggle('text-[var(--black-60)]', !on)

      const v = b.dataset.admVertical
      const enabled = portalSettings[`vertical_${v}_enabled`] !== 'false'
      const label = b.querySelector('.adm-vertical-label')
      if (label) {
        label.classList.toggle('opacity-50', !enabled)
        label.title = enabled ? '' : HIDE_TITLE
      }
      paintMiniSwitch(b.querySelector('.vert-switch'), enabled)
    })
    el.querySelectorAll('.adm-plataforma').forEach(b => {
      const on = b.dataset.admPlataforma === adminPlataforma
      b.classList.toggle('bg-[var(--blue-100)]', on)
      b.classList.toggle('border-[var(--blue-100)]', on)
      b.classList.toggle('text-white', on)
      b.classList.toggle('border-[var(--blue-20)]', !on)
      b.classList.toggle('text-[var(--black-60)]', !on)

      const p = b.dataset.admPlataforma
      if (p !== 'all') {
        const enabled = portalSettings[`plataforma_${adminVertical}_${p}_enabled`] !== 'false'
        const label = b.querySelector('.adm-plataforma-label')
        if (label) {
          label.classList.toggle('opacity-50', !enabled)
          label.title = enabled ? '' : HIDE_TITLE
        }
        paintMiniSwitch(b.querySelector('.plat-switch'), enabled)
      }
    })
  }
  paintAdminFilters()
  el.querySelectorAll('.adm-vertical').forEach(b => b.addEventListener('click', () => {
    adminVertical = b.dataset.admVertical
    paintAdminFilters()
    renderGroupedLessons(allLessons, document.getElementById('lessonSearch')?.value || '')
  }))
  el.querySelectorAll('.adm-plataforma').forEach(b => b.addEventListener('click', () => {
    adminPlataforma = b.dataset.admPlataforma
    paintAdminFilters()
    renderGroupedLessons(allLessons, document.getElementById('lessonSearch')?.value || '')
  }))

  async function togglePortalSetting(key, wasEnabled, label) {
    const newEnabled = !wasEnabled
    const { error } = await saveSetting(key, newEnabled)
    if (error) {
      showToast('Error al guardar: ' + error.message, 'error')
      return
    }
    portalSettings[key] = String(newEnabled)
    logActivity('update', 'portal_setting', `${label}: ${newEnabled ? 'visible' : 'oculta'} en portal`)
    showToast(`${label}: ${newEnabled ? 'visible' : 'oculta'} en el portal`)
    paintAdminFilters()
  }

  el.querySelectorAll('.vert-switch').forEach(sw => {
    const activate = e => {
      e.stopPropagation()
      const v = sw.dataset.verticalSwitch
      const key = `vertical_${v}_enabled`
      const enabled = portalSettings[key] !== 'false'
      togglePortalSetting(key, enabled, `Vertical ${verticalLabels[v]}`)
    }
    sw.addEventListener('click', activate)
    sw.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e) }
    })
  })
  el.querySelectorAll('.plat-switch').forEach(sw => {
    const activate = e => {
      e.stopPropagation()
      const p = sw.dataset.plataformaSwitch
      const key = `plataforma_${adminVertical}_${p}_enabled`
      const enabled = portalSettings[key] !== 'false'
      togglePortalSetting(key, enabled, `${verticalLabels[adminVertical]} ${plataformaLabels[p]}`)
    }
    sw.addEventListener('click', activate)
    sw.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(e) }
    })
  })

  document.getElementById('manageCatsBtn').addEventListener('click', () => {
    document.getElementById('catManager').classList.toggle('hidden')
  })

  document.getElementById('addCatBtn').addEventListener('click', () => {
    document.getElementById('catFormId').value = ''
    document.getElementById('catFormEmoji').value = ''
    document.getElementById('catFormNombre').value = ''
    document.getElementById('catInlineForm').classList.remove('hidden')
    document.getElementById('catFormNombre').focus()
  })

  document.getElementById('cancelCatForm').addEventListener('click', () => {
    document.getElementById('catInlineForm').classList.add('hidden')
  })

  document.getElementById('saveCatForm').addEventListener('click', async () => {
    const id = document.getElementById('catFormId').value
    const nombre = document.getElementById('catFormNombre').value.trim()
    const emoji = document.getElementById('catFormEmoji').value.trim() || '📁'
    if (!nombre) return
    if (id) {
      await supabase.from('categorias').update({ nombre, emoji }).eq('id', id)
    } else {
      const maxOrden = currentCategories.reduce((m, c) => Math.max(m, c.orden), 0)
      await supabase.from('categorias').insert({ nombre, emoji, orden: maxOrden + 1 })
    }
    renderLessonsPanel()
  })

  document.querySelectorAll('.edit-cat').forEach(b => b.addEventListener('click', () => {
    document.getElementById('catFormId').value = b.dataset.id
    document.getElementById('catFormEmoji').value = b.dataset.emoji
    document.getElementById('catFormNombre').value = b.dataset.nombre
    document.getElementById('catInlineForm').classList.remove('hidden')
    document.getElementById('catFormNombre').focus()
  }))

  document.querySelectorAll('.del-cat').forEach(b => b.addEventListener('click', async () => {
    const nombre = b.dataset.nombre
    const conteo = await supabase
      .from('lecciones').select('id', { count: 'exact', head: true }).eq('categoria', nombre)
    const decision = evaluarBorradoCategoria(conteo)
    if (!decision.permitido) {
      alert(decision.razon === 'con-lecciones'
        ? `No se puede eliminar "${nombre}" porque tiene ${decision.count} lección(es). Reasígnalas primero.`
        : `No se pudo verificar las lecciones de "${nombre}". Intenta de nuevo.`)
      return
    }
    if (!confirm(`¿Eliminar la categoría "${nombre}"?`)) return
    const { error } = await supabase.from('categorias').delete().eq('id', b.dataset.id)
    if (error) {
      alert(`No se pudo eliminar "${nombre}": ${error.message}`)
      return
    }
    renderLessonsPanel()
  }))

  document.getElementById('addLesson').addEventListener('click', () => openLessonForm())
  document.getElementById('reembedAllLessons').addEventListener('click', reembedAllLessons)
  updateEmbeddingStatus()

  document.getElementById('cancelLessonForm').addEventListener('click', () => {
    saveDraftNow()               // conserva el borrador para poder restaurarlo luego
    draftModalOpen = false
    document.getElementById('lessonFormModal').classList.add('hidden')
  })

  // Autoguardado: cualquier edición dentro del modal reprograma el guardado.
  const lessonModalEl = document.getElementById('lessonFormModal')
  lessonModalEl.addEventListener('input', scheduleDraftSave)
  lessonModalEl.addEventListener('change', scheduleDraftSave)

  document.getElementById('restoreDraftBtn').addEventListener('click', () => {
    const banner = document.getElementById('lessonDraftBanner')
    if (banner._draft) applyDraftToForm(banner._draft)
    banner.classList.add('hidden')
    saveDraftNow()
  })
  document.getElementById('discardDraftBtn').addEventListener('click', () => {
    clearDraft(currentDraftKey())
    document.getElementById('lessonDraftBanner').classList.add('hidden')
  })

  document.getElementById('lessonTitulo').addEventListener('input', e => {
    document.getElementById('previewTitle').textContent = e.target.value
  })
  document.getElementById('lessonDescripcion').addEventListener('input', e => {
    document.getElementById('previewDesc').textContent = e.target.value
  })

  document.getElementById('lessonViewList').addEventListener('click', () => {
    lessonListView = 'list'
    localStorage.setItem('admin_lesson_list_view', 'list')
    document.getElementById('lessonViewList').className = 'p-1.5 rounded-md transition-colors bg-[var(--black-10)] text-[var(--black-100)]'
    document.getElementById('lessonViewGrid').className = 'p-1.5 rounded-md transition-colors text-[var(--black-40)] hover:text-[var(--black-60)]'
    renderGroupedLessons(allLessons, document.getElementById('lessonSearch')?.value || '')
  })
  document.getElementById('lessonViewGrid').addEventListener('click', () => {
    lessonListView = 'grid'
    localStorage.setItem('admin_lesson_list_view', 'grid')
    document.getElementById('lessonViewList').className = 'p-1.5 rounded-md transition-colors text-[var(--black-40)] hover:text-[var(--black-60)]'
    document.getElementById('lessonViewGrid').className = 'p-1.5 rounded-md transition-colors bg-[var(--black-10)] text-[var(--black-100)]'
    renderGroupedLessons(allLessons, document.getElementById('lessonSearch')?.value || '')
  })

  document.getElementById('togglePreview').addEventListener('click', () => {
    lessonPreviewVisible = !lessonPreviewVisible
    localStorage.setItem('admin_lesson_preview', String(lessonPreviewVisible))
    applyPreviewState()
  })

  document.querySelectorAll('.add-block').forEach(btn => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.type
      const defaults = {
        step:            { type, text: '' },
        image:           { type, url: '', caption: '' },
        video:           { type, url: '', label: '' },
        link:            { type, url: '', label: '' },
        bot_nota:        { type, content: '' },
        bot_advertencia: { type, content: '' },
        bot_pasos:       { type, content: '' },
        bot_relacionado: { type, content: '' },
        bot_faq:         { type, pregunta: '', variaciones: '', respuesta: '', mostrar_acordeon: false },
      }
      currentBlocks.push(defaults[type])
      renderBlockList()
      updatePreview()
    })
  })

  document.getElementById('addQuestion').addEventListener('click', () => {
    currentQuestions.push({ pregunta: '', opciones: ['', ''], correcta: 0 })
    renderQuestionList()
  })

  document.querySelectorAll('#lessonVertical button, #lessonPlataforma button').forEach(b => {
    b.addEventListener('click', () => setChoice(b.parentElement.id, b.dataset.value))
  })

  document.getElementById('saveLessonBtn').addEventListener('click', async () => {
    const titulo = document.getElementById('lessonTitulo').value.trim()
    const orden = parseInt(document.getElementById('lessonOrden').value)
    // Vacío = "no me importa la posición en el curso": va al final (course-order.js).
    const cursoOrdenRaw = document.getElementById('lessonCursoOrden').value.trim()
    const cursoOrden = cursoOrdenRaw === '' ? null : parseInt(cursoOrdenRaw, 10)
    if (cursoOrden !== null && !Number.isInteger(cursoOrden)) {
      alert('El "Orden curso" debe ser un número entero, o quedar vacío.')
      return
    }
    if (!titulo || isNaN(orden)) {
      alert('Completa Título y Orden antes de guardar.')
      return
    }
    const btn = document.getElementById('saveLessonBtn')
    btn.disabled = true
    btn.textContent = 'Guardando...'
    const id = document.getElementById('lessonId').value
    const payload = {
      titulo,
      descripcion: document.getElementById('lessonDescripcion').value,
      contenido: JSON.stringify(currentBlocks),
      orden,
      categoria: document.getElementById('lessonCategoria').value,
      vertical: getChoice('lessonVertical') || 'retail',
      plataforma: getChoice('lessonPlataforma') || 'web',
      notas: document.getElementById('lessonNotas').value.trim() || null,
      examen: currentQuestions.length ? { preguntas: currentQuestions } : null,
      curso_orden: cursoOrden,
    }
    // Una copia nace oculta a los estudiantes: el texto viene escrito para la
    // otra vertical y todavía nadie lo ha adaptado.
    const esCopia = !id && formEsDuplicado
    // El slug se genera una sola vez, al crear, y nunca se vuelve a tocar: así
    // un link ya compartido (?leccion=<slug>) no se rompe si luego se edita el
    // título. Si el slug ya existe (título repetido) se numera hasta que la
    // base de datos lo acepte (constraint UNIQUE).
    let error
    if (id) {
      ;({ error } = await supabase.from('lecciones').update(payload).eq('id', id))
    } else {
      const base = slugify(titulo) || `leccion-${Date.now()}`
      for (let intento = 0; intento < 20; intento++) {
        const slug = intento === 0 ? base : `${base}-${intento + 1}`
        const insertPayload = prepararPayload({ ...payload, slug }, esCopia)
        ;({ error } = await supabase.from('lecciones').insert(insertPayload))
        if (!error || error.code !== '23505') break
      }
    }
    if (error) {
      alert('Error al guardar: ' + error.message)
      btn.disabled = false
      btn.textContent = 'Guardar lección'
      return
    }
    logActivity(id ? 'update' : 'create', 'lesson', titulo)
    // Regenerate RAG embedding asynchronously (fire-and-forget).
    // La copia se salta este paso: match_lessons filtra por `embedding is not
    // null` y no mira `active`, así que embeberla acá la pondría en boca del
    // bot con el texto sin adaptar. El botón del cerebro la embebe después.
    if (!esCopia) {
      const savedId = id || (await supabase.from('lecciones').select('id').eq('titulo', titulo).order('created_at', { ascending: false }).limit(1).single()).data?.id
      if (savedId) embedLesson(savedId, titulo, payload.categoria, currentBlocks, payload.notas)
    }
    // El panel filtra por adminVertical, así que la copia queda fuera de la
    // vista actual: el aviso dice dónde aterrizó y en qué estado.
    if (esCopia) {
      showToast(`Copia creada en ${labelVertical(payload.vertical)}, oculta y sin IA. Cambia el filtro de vertical para editarla.`)
    }
    clearDraft(draftKey(id))     // guardado OK → el borrador ya no hace falta
    formEsDuplicado = false
    draftModalOpen = false
    document.getElementById('lessonFormModal').classList.add('hidden')
    renderLessonsPanel()
  })
}

function renderGroupedLessons(allLessons, searchQuery) {
  const list = document.getElementById('lessonsList')
  if (!list) return
  const porVertical = allLessons.filter(l =>
    aplicaA(l, adminVertical) &&
    (adminPlataforma === 'all' || (l.plataforma || 'web') === adminPlataforma))
  const q = searchQuery.toLowerCase().trim()
  const filtered = q
    ? porVertical.filter(l =>
        l.titulo.toLowerCase().includes(q) || (l.descripcion || '').toLowerCase().includes(q))
    : porVertical

  if (!filtered.length && q) {
    list.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 text-center">
        <i data-lucide="search-x" class="w-10 h-10 text-[var(--black-40)] mb-3"></i>
        <p class="font-bold text-[var(--black-60)] mb-1">Sin resultados</p>
        <p class="text-xs text-[var(--black-40)]">Ninguna lección coincide con "<span class="font-medium">${escapeHtml(q)}</span>"</p>
      </div>`
    lucide.createIcons()
    return
  }

  if (!filtered.length && !q && allLessons.length) {
    list.innerHTML = `
      <div class="flex flex-col items-center justify-center py-12 text-center">
        <i data-lucide="filter-x" class="w-10 h-10 text-[var(--black-40)] mb-3"></i>
        <p class="font-bold text-[var(--black-60)] mb-1">Sin lecciones en este filtro</p>
        <p class="text-xs text-[var(--black-40)]">Cambia de vertical o plataforma, o crea una lección nueva.</p>
      </div>`
    lucide.createIcons()
    return
  }

  if (q) {
    list.innerHTML = lessonListView === 'grid'
      ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">${filtered.map(l => lessonCardGridHtml(l)).join('')}</div>`
      : filtered.map(l => lessonCardHtml(l)).join('')
  } else {
    const byCategory = {}
    const uncategorized = []
    for (const l of filtered) {
      if (l.categoria) {
        if (!byCategory[l.categoria]) byCategory[l.categoria] = []
        byCategory[l.categoria].push(l)
      } else {
        uncategorized.push(l)
      }
    }
    let html = ''
    for (const cat of currentCategories) {
      const catLessons = byCategory[cat.nombre] || []
      html += `<div class="mb-6">
        <div class="flex items-center gap-2 mb-2 pb-1.5 border-b border-[var(--blue-10)]">
          <span>${escapeHtml(cat.emoji)}</span>
          <span class="font-black text-sm text-[var(--black-100)]">${escapeHtml(cat.nombre)}</span>
          <span class="text-xs text-[var(--black-40)] ml-1">${catLessons.length}</span>
        </div>
        ${catLessons.length
          ? lessonListView === 'grid'
            ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">${catLessons.map(l => lessonCardGridHtml(l)).join('')}</div>`
            : catLessons.map(l => lessonCardHtml(l)).join('')
          : '<p class="text-xs text-[var(--black-40)] pl-1 pb-2">Sin lecciones.</p>'}
      </div>`
    }
    if (uncategorized.length) {
      html += `<div class="mb-6">
        <div class="flex items-center gap-2 mb-2 pb-1.5 border-b border-[var(--blue-10)]">
          <span>📁</span>
          <span class="font-black text-sm text-[var(--black-100)]">Sin categoría</span>
          <span class="text-xs text-[var(--black-40)] ml-1">${uncategorized.length}</span>
        </div>
        ${lessonListView === 'grid'
          ? `<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">${uncategorized.map(l => lessonCardGridHtml(l)).join('')}</div>`
          : uncategorized.map(l => lessonCardHtml(l)).join('')}
      </div>`
    }
    if (!html) {
      list.innerHTML = `
        <div class="flex flex-col items-center justify-center py-16 text-center">
          <div class="w-16 h-16 rounded-2xl bg-[var(--black-10)] flex items-center justify-center mb-4">
            <i data-lucide="book-open" class="w-8 h-8 text-[var(--black-40)]"></i>
          </div>
          <p class="font-bold text-[var(--black-100)] mb-1">Aún no hay lecciones</p>
          <p class="text-xs text-[var(--black-40)] mb-4">Crea la primera lección para que los estudiantes comiencen</p>
          <button id="emptyAddLesson" class="bg-[var(--blue-100)] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 mx-auto">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Crear primera lección
          </button>
        </div>`
      lucide.createIcons()
      document.getElementById('emptyAddLesson')?.addEventListener('click', () => openLessonForm())
      return
    }
    list.innerHTML = html
  }

  lucide.createIcons()
  wireLessonCards()
}

function lessonCardHtml(l) {
  const dup = puedeDuplicarse(l)
  const destino = otraVertical(l.vertical)
  return `
    <div class="lesson-card bg-white rounded-xl border ${l.active === false ? 'border-[var(--black-10)] opacity-50' : 'border-[var(--blue-10)]'} p-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-2 cursor-pointer hover:border-[var(--blue-100)] hover:shadow-sm transition-all" data-id="${l.id}">
      <div class="flex-1 min-w-0">
        <div class="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1">
          <p class="font-bold text-sm text-[var(--black-100)] min-w-0 sm:truncate">${escapeHtml(l.titulo)}</p>
          <span class="shrink-0 text-[10px] text-[var(--black-40)]">#${escapeHtml(String(l.orden))}</span>
          <span class="shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--black-40)] bg-[var(--background-page)] px-1.5 py-0.5 rounded-full">
            <i data-lucide="${etiqueta(l).icon}" class="w-3 h-3"></i>
            ${escapeHtml(etiqueta(l).texto)}
          </span>
          ${l.active === false ? '<span class="shrink-0 text-[10px] font-bold text-[var(--black-40)] bg-[var(--black-10)] px-1.5 py-0.5 rounded-full">Oculta</span>' : ''}
          ${!l.embedding ? '<span class="shrink-0 text-[10px] font-bold text-orange-500 bg-orange-50 px-1.5 py-0.5 rounded-full">Sin IA</span>' : ''}
        </div>
        <p class="text-xs text-[var(--black-40)] mt-0.5 line-clamp-1">${escapeHtml(l.descripcion || '')}</p>
      </div>
      <div class="flex gap-1 shrink-0">
        <button data-id="${l.id}" data-active="${l.active === false ? 'false' : 'true'}" class="toggle-lesson p-1.5 rounded-lg transition-colors ${l.active === false ? 'text-[var(--black-40)] hover:text-[var(--success-150)]' : 'text-[var(--success-150)] hover:text-[var(--black-40)]'}" title="${l.active === false ? 'Mostrar a estudiantes' : 'Ocultar a estudiantes'}">
          <i data-lucide="${l.active === false ? 'eye-off' : 'eye'}" class="w-4 h-4"></i>
        </button>
        <button data-id="${l.id}" data-bot-active="${l.bot_active === false ? 'false' : 'true'}" class="toggle-bot p-1.5 rounded-lg transition-colors ${l.bot_active === false ? 'text-[var(--black-40)] hover:text-[var(--coral-100)]' : 'text-[var(--coral-100)] hover:text-[var(--black-40)]'}" title="${l.bot_active === false ? 'Activar en bolbot POS' : 'Desactivar en bolbot POS'}">
          <i data-lucide="bot" class="w-4 h-4"></i>
        </button>
        <button data-id="${l.id}" class="re-embed p-1.5 rounded-lg transition-colors ${!l.embedding ? 'text-orange-500 hover:bg-orange-50' : 'text-[var(--black-40)] hover:bg-[var(--blue-10)]'}" title="Regenerar embedding IA">
          <i data-lucide="brain" class="w-4 h-4"></i>
        </button>
        <button data-id="${l.id}" class="copy-whatsapp p-1.5 rounded-lg hover:bg-green-50 text-[var(--black-40)] hover:text-green-600" title="Copiar para WhatsApp">
          <i data-lucide="share-2" class="w-4 h-4"></i>
        </button>
        <button data-slug="${escapeHtml(l.slug || '')}" class="copy-link p-1.5 rounded-lg hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]" title="Copiar link de la lección">
          <i data-lucide="link" class="w-4 h-4"></i>
        </button>
        <button data-id="${l.id}" ${dup ? '' : 'disabled'} class="dup-lesson p-1.5 rounded-lg ${dup ? 'hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]' : 'text-[var(--black-40)] opacity-50 cursor-not-allowed'}" title="${dup ? `Duplicar en ${labelVertical(destino)}` : 'Ya sirve a las dos verticales'}">
          <i data-lucide="copy" class="w-4 h-4"></i>
        </button>
        <button data-id="${l.id}" data-titulo="${escapeHtml(l.titulo)}" class="del-lesson p-1.5 rounded-lg hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]" title="Eliminar">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </div>
    </div>`
}

function lessonCardGridHtml(l) {
  const cat = currentCategories.find(c => c.nombre === l.categoria)
  const dup = puedeDuplicarse(l)
  const destino = otraVertical(l.vertical)
  return `
    <div class="lesson-card bg-white rounded-xl border ${l.active === false ? 'border-[var(--black-10)] opacity-50' : 'border-[var(--blue-10)]'} p-3.5 cursor-pointer hover:border-[var(--blue-100)] hover:shadow-sm transition-all flex flex-col gap-2" data-id="${l.id}">
      <div class="flex items-start justify-between gap-2">
        <p class="font-bold text-sm text-[var(--black-100)] leading-tight line-clamp-2 flex-1">${escapeHtml(l.titulo)}</p>
        <div class="flex items-center gap-1 shrink-0">
          ${l.active === false ? '<span class="text-[10px] font-bold text-[var(--black-40)] bg-[var(--black-10)] px-1.5 py-0.5 rounded-full">Oculta</span>' : ''}
          ${!l.embedding ? '<span class="text-[10px] font-bold text-orange-500 bg-orange-50 px-1.5 py-0.5 rounded-full">Sin IA</span>' : ''}
          <span class="text-[10px] text-[var(--black-40)] font-bold">#${escapeHtml(String(l.orden))}</span>
        </div>
      </div>
      ${l.descripcion ? `<p class="text-xs text-[var(--black-40)] line-clamp-2">${escapeHtml(l.descripcion)}</p>` : ''}
      ${cat ? `<span class="self-start text-[10px] font-bold text-[var(--black-40)] bg-[var(--background-page)] px-2 py-0.5 rounded-full">${escapeHtml(cat.emoji)} ${escapeHtml(cat.nombre)}</span>` : ''}
      <span class="self-start shrink-0 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--black-40)] bg-[var(--background-page)] px-1.5 py-0.5 rounded-full">
        <i data-lucide="${etiqueta(l).icon}" class="w-3 h-3"></i>
        ${escapeHtml(etiqueta(l).texto)}
      </span>
      <div class="flex gap-1 mt-auto pt-2 border-t border-[var(--blue-10)]">
        <button data-id="${l.id}" data-active="${l.active === false ? 'false' : 'true'}" class="toggle-lesson flex-1 flex items-center justify-center py-1 rounded-lg transition-colors ${l.active === false ? 'text-[var(--black-40)] hover:text-[var(--success-150)]' : 'text-[var(--success-150)] hover:text-[var(--black-40)]'}" title="${l.active === false ? 'Mostrar a estudiantes' : 'Ocultar a estudiantes'}">
          <i data-lucide="${l.active === false ? 'eye-off' : 'eye'}" class="w-3.5 h-3.5"></i>
        </button>
        <button data-id="${l.id}" data-bot-active="${l.bot_active === false ? 'false' : 'true'}" class="toggle-bot flex-1 flex items-center justify-center py-1 rounded-lg transition-colors ${l.bot_active === false ? 'text-[var(--black-40)] hover:text-[var(--coral-100)]' : 'text-[var(--coral-100)] hover:text-[var(--black-40)]'}" title="${l.bot_active === false ? 'Activar en bolbot POS' : 'Desactivar en bolbot POS'}">
          <i data-lucide="bot" class="w-3.5 h-3.5"></i>
        </button>
        <button data-id="${l.id}" class="re-embed flex-1 flex items-center justify-center py-1 rounded-lg transition-colors ${!l.embedding ? 'text-orange-500 hover:bg-orange-50' : 'text-[var(--black-40)] hover:bg-[var(--blue-10)]'}" title="Regenerar embedding IA">
          <i data-lucide="brain" class="w-3.5 h-3.5"></i>
        </button>
        <button data-id="${l.id}" class="copy-whatsapp flex-1 flex items-center justify-center py-1 rounded-lg hover:bg-green-50 text-[var(--black-40)] hover:text-green-600">
          <i data-lucide="share-2" class="w-3.5 h-3.5"></i>
        </button>
        <button data-slug="${escapeHtml(l.slug || '')}" class="copy-link flex-1 flex items-center justify-center py-1 rounded-lg hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]" title="Copiar link de la lección">
          <i data-lucide="link" class="w-3.5 h-3.5"></i>
        </button>
        <button data-id="${l.id}" ${dup ? '' : 'disabled'} class="dup-lesson flex-1 flex items-center justify-center py-1 rounded-lg ${dup ? 'hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]' : 'text-[var(--black-40)] opacity-50 cursor-not-allowed'}" title="${dup ? `Duplicar en ${labelVertical(destino)}` : 'Ya sirve a las dos verticales'}">
          <i data-lucide="copy" class="w-3.5 h-3.5"></i>
        </button>
        <button data-id="${l.id}" data-titulo="${escapeHtml(l.titulo)}" class="del-lesson flex-1 flex items-center justify-center py-1 rounded-lg hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </div>
    </div>`
}

function wireLessonCards() {
  const list = document.getElementById('lessonsList')
  if (!list) return

  list.querySelectorAll('.toggle-lesson').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation()
      const newActive = btn.dataset.active === 'false'
      // En prod escribe lecciones.active; fuera de prod, solo el override de
      // este entorno (ver saveLessonVisibility en js/settings.js).
      const { error } = await saveLessonVisibility(btn.dataset.id, newActive)
      if (!error) { showToast(newActive ? 'Lección visible para estudiantes.' : 'Lección oculta para estudiantes.'); renderLessonsPanel() }
      else showToast('Error al actualizar.')
    })
  })

  list.querySelectorAll('.toggle-bot').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation()
      const newBotActive = btn.dataset.botActive === 'false'
      const { error } = await supabase.from('lecciones').update({ bot_active: newBotActive }).eq('id', btn.dataset.id)
      if (!error) { showToast(newBotActive ? 'Lección activada en bolbot POS.' : 'Lección desactivada en bolbot POS.'); renderLessonsPanel() }
      else showToast('Error al actualizar.')
    })
  })

  list.querySelectorAll('.re-embed').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation()
      const icon = btn.querySelector('i')
      btn.disabled = true
      if (icon) { icon.setAttribute('data-lucide', 'loader-2'); lucide.createIcons() }
      const { data } = await supabase.from('lecciones').select('*').eq('id', btn.dataset.id).single()
      if (!data) { showToast('Error al cargar la lección.', 'error'); btn.disabled = false; return }
      const ok = await embedLesson(data.id, data.titulo, data.categoria, parseLessonBlocks(data.contenido), data.notas)
      if (ok) { showToast('Embedding regenerado correctamente.'); renderLessonsPanel() }
      else { showToast('Error al regenerar embedding.', 'error'); btn.disabled = false; if (icon) { icon.setAttribute('data-lucide', 'brain'); lucide.createIcons() } }
    })
  })

  list.querySelectorAll('.dup-lesson').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation()
      const { data, error } = await supabase.from('lecciones').select('*').eq('id', btn.dataset.id).single()
      if (error || !data) { showToast('Error al cargar la lección.', 'error'); return }
      // No se escribe nada todavía: el editor abre la copia como lección nueva
      // y el INSERT ocurre cuando el admin le da Guardar.
      openLessonForm(construirCopia(data), { duplicado: true })
    })
  })

  list.querySelectorAll('.lesson-card').forEach(card => {
    card.addEventListener('click', async e => {
      if (e.target.closest('.del-lesson') || e.target.closest('.copy-whatsapp') || e.target.closest('.copy-link') || e.target.closest('.toggle-lesson') || e.target.closest('.toggle-bot') || e.target.closest('.re-embed') || e.target.closest('.dup-lesson')) return
      const { data } = await supabase.from('lecciones').select('*').eq('id', card.dataset.id).single()
      if (data) openLessonForm(data)
    })
  })

  list.querySelectorAll('.copy-whatsapp').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation()
    const { data } = await supabase.from('lecciones').select('*').eq('id', b.dataset.id).single()
    if (!data) return
    const icon = b.querySelector('i')
    b.title = '¡Copiado!'
    if (icon) { icon.setAttribute('data-lucide', 'check'); lucide.createIcons() }
    setTimeout(() => {
      b.title = 'Copiar para WhatsApp'
      if (icon) { icon.setAttribute('data-lucide', 'share-2'); lucide.createIcons() }
    }, 2000)
    copyLessonToWhatsApp(data)
  }))

  list.querySelectorAll('.copy-link').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation()
    if (!b.dataset.slug) { showToast('Esta lección todavía no tiene link (recárgala e intenta de nuevo).', 'error'); return }
    const url = `${location.origin}/?leccion=${b.dataset.slug}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      showToast('No se pudo copiar el link.', 'error')
      return
    }
    const icon = b.querySelector('i')
    b.title = '¡Copiado!'
    if (icon) { icon.setAttribute('data-lucide', 'check'); lucide.createIcons() }
    setTimeout(() => {
      b.title = 'Copiar link de la lección'
      if (icon) { icon.setAttribute('data-lucide', 'link'); lucide.createIcons() }
    }, 2000)
  }))

  list.querySelectorAll('.del-lesson').forEach(b => b.addEventListener('click', async e => {
    e.stopPropagation()
    if (!confirm(`¿Eliminar la lección "${b.dataset.titulo}"?\nEsta acción no se puede deshacer.`)) return
    const { error } = await supabase.from('lecciones').delete().eq('id', b.dataset.id)
    if (error) { showToast('Error al eliminar: ' + error.message, 'error'); return }
    logActivity('delete', 'lesson', b.dataset.titulo)
    renderLessonsPanel()
  }))
}

function applyPreviewState() {
  const formGrid = document.getElementById('lessonFormGrid')
  const previewPanel = document.getElementById('lessonPreviewPanel')
  const btn = document.getElementById('togglePreview')
  if (!formGrid || !previewPanel || !btn) return
  const icon = btn.querySelector('i[data-lucide]')
  if (lessonPreviewVisible) {
    formGrid.style.gridTemplateColumns = '1fr 1fr'
    previewPanel.classList.remove('hidden')
    if (icon) icon.setAttribute('data-lucide', 'eye')
    btn.classList.remove('text-[var(--black-40)]')
    btn.classList.add('text-[var(--black-40)]')
  } else {
    formGrid.style.gridTemplateColumns = '1fr'
    previewPanel.classList.add('hidden')
    if (icon) icon.setAttribute('data-lucide', 'eye-off')
    btn.classList.remove('text-[var(--black-40)]')
    btn.classList.add('text-[var(--black-40)]')
  }
  lucide.createIcons()
}

// Grupo de botones tipo radio: marca data-selected y estilos activos.
function setChoice(containerId, value) {
  const cont = document.getElementById(containerId)
  if (!cont) return
  cont.querySelectorAll('button').forEach(b => {
    const on = b.dataset.value === value
    b.dataset.selected = on ? 'true' : 'false'
    b.classList.toggle('border-[var(--blue-100)]', on)
    b.classList.toggle('bg-[var(--blue-10)]', on)
    b.classList.toggle('text-[var(--blue-100)]', on)
    b.classList.toggle('border-[var(--blue-20)]', !on)
    b.classList.toggle('text-[var(--black-60)]', !on)
  })
}

function getChoice(containerId) {
  return document.getElementById(containerId)
    ?.querySelector('button[data-selected="true"]')?.dataset.value
}

function openLessonForm(lesson = null, { duplicado = false } = {}) {
  // La carga inicial dispara renders programáticos; con draftReady=false esos
  // no autoguardan (no queremos pisar el borrador antes de ofrecer restaurarlo).
  draftReady = false
  draftModalOpen = false
  formEsDuplicado = duplicado
  document.getElementById('lessonFormTitle').textContent =
    duplicado ? 'Duplicar lección' : lesson?.id ? 'Editar lección' : 'Nueva lección'
  document.getElementById('lessonId').value = lesson?.id || ''
  document.getElementById('lessonTitulo').value = lesson?.titulo || ''
  document.getElementById('lessonDescripcion').value = lesson?.descripcion || ''
  document.getElementById('lessonNotas').value = lesson?.notas || ''
  document.getElementById('lessonOrden').value = lesson?.orden || ''
  document.getElementById('lessonCursoOrden').value = lesson?.curso_orden ?? ''
  document.getElementById('previewTitle').textContent = lesson?.titulo || ''
  document.getElementById('previewDesc').textContent = lesson?.descripcion || ''

  const catSelect = document.getElementById('lessonCategoria')
  catSelect.innerHTML = currentCategories.map(c =>
    `<option value="${escapeHtml(c.nombre)}">${escapeHtml(c.emoji)} ${escapeHtml(c.nombre)}</option>`
  ).join('')
  catSelect.value = lesson?.categoria || (currentCategories[0]?.nombre || '')
  setChoice('lessonVertical', lesson?.vertical || 'retail')
  setChoice('lessonPlataforma', lesson?.plataforma || 'web')

  // ACÁ vivía el bug: una lección legacy hacía lanzar a JSON.parse, currentBlocks
  // quedaba en [] y el siguiente guardado escribía '[]' encima del contenido.
  currentBlocks = parseLessonBlocks(lesson?.contenido)

  try {
    const examData = lesson?.examen
      ? (typeof lesson.examen === 'string' ? JSON.parse(lesson.examen) : lesson.examen)
      : null
    currentQuestions = Array.isArray(examData?.preguntas) ? examData.preguntas : []
  } catch (_) {
    currentQuestions = []
  }

  document.getElementById('lessonFormModal').classList.remove('hidden')
  renderBlockList()
  renderQuestionList()
  updatePreview()
  applyPreviewState()

  // ¿Hay un borrador sin guardar para esta lección? Ofrecer restaurarlo.
  const banner = document.getElementById('lessonDraftBanner')
  const draft = readDraft(currentDraftKey())
  // Todas las lecciones nuevas comparten la clave 'new' (lesson-draft.js), así
  // que un borrador viejo se ofrecería encima de la copia recién prellenada.
  if (!duplicado && shouldOfferRestore(draft, Date.now())) {
    document.getElementById('lessonDraftAge').textContent = relTime(Date.now() - (draft.savedAt || Date.now()))
    banner._draft = draft
    banner.classList.remove('hidden')
  } else {
    banner._draft = null
    banner.classList.add('hidden')
  }
  document.getElementById('lessonDraftStatus').textContent = ''
  lucide?.createIcons?.()

  // A partir de acá, las ediciones del usuario sí autoguardan.
  draftModalOpen = true
  draftReady = true
}

function markdownToHtml(text) {
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>')
  text = text.replace(/__(.+?)__/g, '<u>$1</u>')
  return text
}

// Trae preguntas reales que el bot no pudo responder para una categoría, para
// sugerirlas como variaciones de una FAQ.
async function fetchFailedQuestions(category) {
  if (!category) return []
  const { data } = await supabase
    .from('bodi_conversations')
    .select('summary, messages, last_activity_at')
    .or('bot_no_info.eq.true,knowledge_gap.eq.true')
    .eq('category', category)
    .order('last_activity_at', { ascending: false })
    .limit(60)
  const qs = (data || []).map(c => c.summary || firstUserMessage(c.messages)).filter(Boolean)
  return dedupeQuestions(qs, { max: 15 })
}

function renderBlockList() {
  const list = document.getElementById('blockList')
  if (!list) return
  if (sortableInstance) { sortableInstance.destroy(); sortableInstance = null }
  Object.values(quillInstances).forEach(q => { try { q.enable(false) } catch (_) {} })
  quillInstances = {}

  list.innerHTML = currentBlocks.map((b, i) => blockItemHtml(b, i)).join('')
  lucide.createIcons()

  list.querySelectorAll('input[data-field], textarea[data-field]').forEach(input => {
    const evt = input.type === 'checkbox' ? 'change' : 'input'
    input.addEventListener(evt, () => {
      const idx = parseInt(input.closest('[data-idx]').dataset.idx)
      currentBlocks[idx][input.dataset.field] = input.type === 'checkbox' ? input.checked : input.value
      updatePreview()
    })
  })

  list.querySelectorAll('.faq-suggest').forEach(btn => {
    btn.addEventListener('click', async () => {
      const card = btn.closest('[data-idx]')
      const idx = parseInt(card.dataset.idx)
      const category = document.getElementById('lessonCategoria')?.value || ''
      const orig = btn.innerHTML
      btn.disabled = true; btn.textContent = 'Buscando…'
      let qs = []
      try { qs = await fetchFailedQuestions(category) } catch (_) {}
      btn.disabled = false; btn.innerHTML = orig
      let box = card.querySelector('.faq-suggest-box')
      if (!box) { box = document.createElement('div'); box.className = 'faq-suggest-box flex flex-col gap-1 mb-1.5'; btn.parentElement.after(box) }
      box.innerHTML = ''
      if (!qs.length) {
        const p = document.createElement('p'); p.className = 'text-[10px] text-[var(--black-40)]'
        p.textContent = `Sin preguntas fallidas registradas para "${category}".`; box.appendChild(p); return
      }
      const hint = document.createElement('p'); hint.className = 'text-[10px] text-[var(--black-40)]'
      hint.textContent = 'Clic para agregar a Variaciones:'; box.appendChild(hint)
      const ta = card.querySelector('textarea[data-field="variaciones"]')
      qs.forEach(q => {
        const chip = document.createElement('button')
        chip.type = 'button'
        chip.className = 'text-left text-[10px] px-2 py-1 rounded border border-amber-200 bg-amber-50 hover:bg-amber-100'
        chip.textContent = '+ ' + q  // textContent: sin inyección
        chip.addEventListener('click', () => {
          const cur = currentBlocks[idx].variaciones || ''
          currentBlocks[idx].variaciones = cur ? cur + '\n' + q : q
          if (ta) ta.value = currentBlocks[idx].variaciones
          chip.disabled = true; chip.classList.add('opacity-40', 'cursor-default')
          updatePreview()
        })
        box.appendChild(chip)
      })
    })
  })

  list.querySelectorAll('.quill-step-editor').forEach(wrapper => {
    const idx = parseInt(wrapper.closest('[data-idx]').dataset.idx)
    const raw = currentBlocks[idx]?.text != null ? String(currentBlocks[idx].text) : ''
    const html = /<[a-z]/i.test(raw) ? raw : markdownToHtml(raw)

    const quill = new Quill(wrapper, {
      theme: 'snow',
      placeholder: 'Texto del paso...',
      modules: {
        toolbar: [
          ['bold', 'italic', 'underline'],
          [{ list: 'ordered' }, { list: 'bullet' }],
        ],
      },
    })

    if (html) quill.root.innerHTML = html

    quill.on('text-change', () => {
      const content = quill.root.innerHTML
      currentBlocks[idx].text = content === '<p><br></p>' ? '' : content
      updatePreview()
    })

    quillInstances[idx] = quill
  })

  list.querySelectorAll('.del-block').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.closest('[data-idx]').dataset.idx)
      currentBlocks.splice(idx, 1)
      renderBlockList()
      updatePreview()
    })
  })

  list.querySelectorAll('.move-up').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.closest('[data-idx]').dataset.idx)
      if (idx === 0) return
      const moved = currentBlocks.splice(idx, 1)[0]
      currentBlocks.splice(idx - 1, 0, moved)
      renderBlockList()
      updatePreview()
    })
  })

  list.querySelectorAll('.move-down').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = parseInt(btn.closest('[data-idx]').dataset.idx)
      if (idx === currentBlocks.length - 1) return
      const moved = currentBlocks.splice(idx, 1)[0]
      currentBlocks.splice(idx + 1, 0, moved)
      renderBlockList()
      updatePreview()
    })
  })

  list.querySelectorAll('.upload-zone').forEach(zone => setupUploadZone(zone))

  sortableInstance = Sortable.create(list, {
    handle: '.drag-handle',
    animation: 150,
    onEnd(evt) {
      const moved = currentBlocks.splice(evt.oldIndex, 1)[0]
      currentBlocks.splice(evt.newIndex, 0, moved)
      renderBlockList()
      updatePreview()
    },
  })
  scheduleDraftSave()   // autoguardar tras cambios de bloques (agregar/quitar/mover)
}

function blockItemHtml(block, i) {
  const colors = { step: 'var(--blue-100)', image: '#3b82f6', video: '#8b5cf6', link: '#16a34a', html: '#64748b',
    bot_nota: '#d97706', bot_advertencia: '#d97706', bot_pasos: '#d97706', bot_relacionado: '#d97706', bot_faq: '#d97706' }
  const labels = { step: '📝 Paso', image: '🖼️ Imagen', video: '▶️ Video YouTube', link: '🔗 Link', html: '📄 HTML (contenido antiguo)',
    bot_nota: '💡 Nota — bolbot POS', bot_advertencia: '⚠️ Advertencia — bolbot POS',
    bot_pasos: '📋 Pasos internos — bolbot POS', bot_relacionado: '🔗 Relacionado — bolbot POS', bot_faq: '❓ Preg. frecuente — bolbot POS' }
  const color = colors[block.type] || '#94a3b8'
  const label = labels[block.type] || escapeHtml(block.type)
  const isBotBlock = block.type.startsWith('bot_')

  let fields = ''
  if (block.type === 'bot_faq') {
    // FAQ estructurada: pregunta base + variaciones (ocultas, solo recuperación)
    // + respuesta + toggle de acordeón visible al estudiante. Migración suave:
    // si el bloque viejo trae `content`, se muestra en Respuesta.
    fields = `
      <input data-field="pregunta" value="${escapeHtml(block.pregunta || '')}" placeholder="Pregunta base (la principal)"
        class="w-full px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs font-bold outline-none focus:border-amber-400 mb-1.5">
      <textarea data-field="variaciones" rows="2" placeholder="Variaciones: otras formas de preguntar lo mismo (una por línea). No se muestran al estudiante; solo ayudan a que el bot encuentre esta lección."
        class="w-full px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs outline-none focus:border-amber-400 resize-none">${escapeHtml(block.variaciones || '')}</textarea>
      <div class="flex justify-end my-1">
        <button type="button" class="faq-suggest text-[10px] font-bold text-amber-700 hover:underline flex items-center gap-1">✨ Sugerir desde preguntas reales</button>
      </div>
      <textarea data-field="respuesta" rows="3" placeholder="Respuesta que dará el bot..."
        class="w-full px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs outline-none focus:border-amber-400 resize-none mb-1.5">${escapeHtml(block.respuesta || block.content || '')}</textarea>
      <label class="flex items-center gap-1.5 text-[11px] text-[var(--black-60)] cursor-pointer select-none">
        <input type="checkbox" data-field="mostrar_acordeon" ${block.mostrar_acordeon ? 'checked' : ''} class="accent-[var(--blue-100)]">
        Mostrar en la lección como acordeón (visible al estudiante)
      </label>`
  } else if (isBotBlock) {
    const placeholders = {
      bot_nota: 'Contexto adicional o aclaración para bolbot POS...',
      bot_advertencia: 'Error común o restricción importante que bolbot POS debe mencionar...',
      bot_pasos: 'Secuencia de pasos internos que bolbot POS debe guiar...',
      bot_relacionado: 'Módulos o temas relacionados que bolbot POS puede mencionar...',
    }
    fields = `<textarea data-field="content" rows="2" placeholder="${placeholders[block.type] || ''}"
      class="w-full px-2 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-xs outline-none focus:border-amber-400 resize-none">${escapeHtml(block.content || '')}</textarea>`
  } else if (block.type === 'step') {
    fields = `<div class="quill-step-editor"></div>`
  } else if (block.type === 'html') {
    // Textarea crudo a propósito, no Quill: Quill normaliza el HTML a su propio
    // subconjunto y simplificaría el marcado de una lección vieja.
    fields = `<textarea data-field="html" rows="8"
      class="w-full px-2 py-1.5 rounded-lg border border-[var(--blue-20)] bg-[var(--background-page)] text-xs font-mono outline-none focus:border-[var(--blue-100)] resize-y">${escapeHtml(block.html || '')}</textarea>
      <p class="text-[10px] text-[var(--black-40)] mt-1">Contenido en formato antiguo. Se guarda tal cual, sin tocarlo.</p>`
  } else if (block.type === 'image') {
    fields = `
      <input data-field="url" value="${escapeHtml(block.url || '')}" class="hidden">
      <div class="upload-zone border-2 border-dashed border-[var(--blue-20)] rounded-lg p-3 text-center mb-1.5 transition-colors">
        ${block.url ? `
          <div class="flex items-center gap-2 bg-[var(--background-page)] rounded-lg p-2">
            <img src="${escapeHtml(block.url)}" class="w-10 h-10 object-cover rounded shrink-0" onerror="this.style.display='none'">
            <span class="text-xs text-[var(--black-60)] truncate flex-1">${escapeHtml(block.url.split('/').pop())}</span>
            <button type="button" class="clear-upload text-[var(--black-40)] hover:text-[var(--blue-100)] text-sm px-1">✕</button>
          </div>
        ` : `
          <p class="text-[var(--black-40)] text-xs mb-2">🖼️ Arrastra una imagen aquí o</p>
          <div class="flex gap-1.5 justify-center">
            <button type="button" class="pick-file px-3 py-1.5 bg-[var(--blue-100)] text-white text-xs rounded-lg">📁 Buscar</button>
            <button type="button" class="pick-library px-3 py-1.5 bg-[var(--black-10)] text-[var(--black-60)] text-xs rounded-lg border border-[var(--blue-20)]">🗂️ Biblioteca</button>
          </div>
        `}
        <div class="upload-progress hidden mt-2">
          <div class="h-1 bg-[var(--blue-20)] rounded-full overflow-hidden"><div class="upload-bar h-full bg-[var(--blue-100)] transition-all" style="width:0%"></div></div>
          <p class="text-xs text-[var(--black-40)] mt-1">Subiendo...</p>
        </div>
      </div>
      <input data-field="caption" value="${escapeHtml(block.caption || '')}" placeholder="Pie de foto (opcional)"
        class="w-full px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)]">`
  } else if (block.type === 'video') {
    fields = `<input data-field="url" value="${escapeHtml(block.url || '')}" placeholder="URL de YouTube"
        class="w-full px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)] mb-1.5">
      <input data-field="label" value="${escapeHtml(block.label || '')}" placeholder="Etiqueta del video"
        class="w-full px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)]">`
  } else if (block.type === 'link') {
    fields = `<input data-field="url" value="${escapeHtml(block.url || '')}" placeholder="URL del enlace"
        class="w-full px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)] mb-1.5">
      <input data-field="label" value="${escapeHtml(block.label || '')}" placeholder="Texto del enlace"
        class="w-full px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)]">`
  }

  const isFirst = i === 0
  const isLast = i === currentBlocks.length - 1
  return `<div data-idx="${i}" class="bg-white border ${block.type?.startsWith('bot_') ? 'border-amber-200' : 'border-[var(--blue-10)]'} rounded-xl p-2.5 flex items-start gap-2">
    <div class="flex flex-col items-center gap-0.5 shrink-0 mt-0.5">
      <div class="drag-handle text-[var(--black-40)] text-lg cursor-grab select-none leading-none">⠿</div>
      <button class="move-up text-[var(--black-40)] hover:text-[var(--black-60)] transition-colors p-0.5 rounded ${isFirst ? 'opacity-30 cursor-not-allowed' : ''}" ${isFirst ? 'disabled' : ''} aria-label="Mover bloque arriba">
        <i data-lucide="chevron-up" class="w-3.5 h-3.5"></i>
      </button>
      <button class="move-down text-[var(--black-40)] hover:text-[var(--black-60)] transition-colors p-0.5 rounded ${isLast ? 'opacity-30 cursor-not-allowed' : ''}" ${isLast ? 'disabled' : ''} aria-label="Mover bloque abajo">
        <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
      </button>
    </div>
    <div class="flex-1 min-w-0">
      <div class="inline-block text-[9px] font-black uppercase tracking-wide mb-1.5 px-2 py-0.5 rounded-md ${block.type?.startsWith('bot_') ? 'bg-amber-50 text-amber-700' : 'bg-[var(--blue-10)] text-[var(--blue-100)]'}">${label}</div>
      ${fields}
    </div>
    <button class="del-block text-[var(--black-40)] hover:text-[var(--blue-100)] text-sm px-1 mt-0.5 shrink-0" aria-label="Eliminar bloque">✕</button>
  </div>`
}

function renderQuestionList() {
  const list = document.getElementById('questionList')
  if (!list) return
  if (questionsSortable) { questionsSortable.destroy(); questionsSortable = null }

  list.innerHTML = currentQuestions.map((q, qi) => `
    <div data-qi="${qi}" class="bg-white border border-[var(--blue-20)] rounded-xl p-3">
      <div class="flex items-start gap-2 mb-2">
        <div class="drag-handle-q text-[var(--black-40)] text-lg cursor-grab select-none leading-none mt-0.5">⠿</div>
        <input data-qi="${qi}" class="q-text flex-1 px-2 py-1.5 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)]"
          placeholder="Pregunta" value="${escapeHtml(q.pregunta || '')}">
        <button data-qi="${qi}" class="del-q text-[var(--black-40)] hover:text-[var(--blue-100)] text-sm px-1 shrink-0 mt-1" aria-label="Eliminar pregunta">✕</button>
      </div>
      <div class="space-y-1.5 ml-6">
        ${(q.opciones || []).map((op, oi) => `
          <div class="flex items-center gap-2">
            <input type="radio" name="correct-${qi}" data-qi="${qi}" data-oi="${oi}" class="correct-radio shrink-0" ${q.correcta === oi ? 'checked' : ''}>
            <input data-qi="${qi}" data-oi="${oi}" class="opt-text flex-1 px-2 py-1 rounded-lg border border-[var(--blue-20)] text-xs outline-none focus:border-[var(--blue-100)]"
              placeholder="Opción ${oi + 1}" value="${escapeHtml(op || '')}">
            ${q.opciones.length > 2 ? `<button data-qi="${qi}" data-oi="${oi}" class="del-opt text-[var(--black-40)] hover:text-[var(--blue-100)] text-xs px-1" aria-label="Eliminar opción ${oi + 1}">✕</button>` : ''}
          </div>
        `).join('')}
        ${q.opciones.length < 4 ? `<button data-qi="${qi}" class="add-opt text-[10px] font-bold text-[var(--black-40)] hover:text-[var(--black-100)] mt-1">+ Opción</button>` : ''}
      </div>
    </div>
  `).join('')

  list.querySelectorAll('.q-text').forEach(input => {
    input.addEventListener('input', () => { currentQuestions[+input.dataset.qi].pregunta = input.value })
  })
  list.querySelectorAll('.opt-text').forEach(input => {
    input.addEventListener('input', () => { currentQuestions[+input.dataset.qi].opciones[+input.dataset.oi] = input.value })
  })
  list.querySelectorAll('.correct-radio').forEach(radio => {
    radio.addEventListener('change', () => { if (radio.checked) currentQuestions[+radio.dataset.qi].correcta = +radio.dataset.oi })
  })
  list.querySelectorAll('.del-q').forEach(btn => {
    btn.addEventListener('click', () => { currentQuestions.splice(+btn.dataset.qi, 1); renderQuestionList() })
  })
  list.querySelectorAll('.del-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      const q = currentQuestions[+btn.dataset.qi]
      q.opciones.splice(+btn.dataset.oi, 1)
      if (q.correcta >= q.opciones.length) q.correcta = 0
      renderQuestionList()
    })
  })
  list.querySelectorAll('.add-opt').forEach(btn => {
    btn.addEventListener('click', () => { currentQuestions[+btn.dataset.qi].opciones.push(''); renderQuestionList() })
  })

  if (list.children.length > 0) {
    questionsSortable = Sortable.create(list, {
      handle: '.drag-handle-q',
      animation: 150,
      onEnd(evt) {
        const moved = currentQuestions.splice(evt.oldIndex, 1)[0]
        currentQuestions.splice(evt.newIndex, 0, moved)
        renderQuestionList()
      },
    })
  }
  scheduleDraftSave()   // autoguardar tras cambios de preguntas del examen
}

function updatePreview() {
  const preview = document.getElementById('lessonPreview')
  if (!preview) return
  preview.innerHTML = ''
  preview.appendChild(renderBlocks(currentBlocks))
}

async function embedFaqItem(id, pregunta, respuesta) {
  return embedTexto(`faq_${id}`, `Pregunta frecuente:\nPregunta: ${pregunta}\nRespuesta: ${respuesta}`)
}

async function embedGlosarioTerm(id, termino, definicion) {
  return embedTexto(`glosario_${id}`, `Término del glosario: ${termino}\nDefinición: ${definicion}`)
}

async function renderFaqPanel() {
  const el = document.getElementById('panel-faq')
  let items = [], leccionesList = []
  try {
    const [{ data }, { data: lecciones }] = await Promise.all([
      supabase.from('preguntas_frecuentes').select('*').order('orden').order('created_at'),
      supabase.from('lecciones').select('id,titulo').eq('active', true).order('orden')
    ])
    items = data || []
    leccionesList = lecciones || []
  } catch (err) {
    console.error('[renderFaqPanel] Error cargando datos:', err)
  }

  let faqVertical = 'all'   // 'all' | 'retail' | 'restaurantes'
  // 'all' muestra todo; una vertical concreta muestra las suyas MÁS las 'ambas'.
  const visiblesFaq = () => faqVertical === 'all'
    ? items
    : items.filter(f => aplicaA(f, faqVertical))

  function renderList(list) {
    return list.length ? list.map(f => `
      <div data-id="${f.id}" class="faq-item bg-white border border-[var(--blue-10)] rounded-xl px-4 py-3 flex items-start gap-3">
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <p class="font-bold text-sm text-[var(--blue-100)]">${escapeHtml(f.pregunta)}</p>
            ${f.leccion_id ? '<span aria-label="Tiene lección relacionada" class="text-[10px] font-bold bg-[var(--blue-10)] text-[var(--blue-100)] px-1.5 py-0.5 rounded-full">📚 Lección</span>' : ''}
            ${f.link_url ? '<span aria-label="Tiene link externo" class="text-[10px] font-bold bg-[var(--black-10)] text-[var(--black-60)] px-1.5 py-0.5 rounded-full">🔗 Link</span>' : ''}
            <span class="text-[10px] font-bold bg-[var(--background-page)] text-[var(--black-40)] px-1.5 py-0.5 rounded-full">${escapeHtml(labelVertical(f.vertical))}</span>
          </div>
          <p class="text-xs text-[var(--black-60)] mt-0.5 line-clamp-2">${escapeHtml(f.respuesta)}</p>
        </div>
        <div class="flex gap-1.5 shrink-0">
          <button data-id="${f.id}" data-pregunta="${escapeHtml(f.pregunta)}" data-respuesta="${escapeHtml(f.respuesta)}"
            data-leccion-id="${f.leccion_id || ''}" data-link-url="${escapeHtml(f.link_url || '')}"
            data-vertical="${escapeHtml(f.vertical || 'ambas')}"
            class="edit-faq px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--blue-10)] text-[var(--blue-100)] hover:bg-[var(--blue-20)]">Editar</button>
          <button data-id="${f.id}" data-pregunta="${escapeHtml(f.pregunta)}"
            class="del-faq px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--coral-10)] text-[var(--coral-100)] hover:bg-[var(--coral-30)]">Eliminar</button>
        </div>
      </div>
    `).join('') : '<p class="text-[var(--black-40)] text-sm text-center py-6">No hay preguntas aún.</p>'
  }

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <div class="flex items-center gap-2">
        <h2 class="text-lg font-black">Preguntas Frecuentes</h2>
        <span class="text-xs font-bold text-[var(--black-40)]">${items.length} preguntas</span>
      </div>
      <div class="flex gap-2">
        <button id="reembedAllFaq" class="border border-[var(--blue-20)] text-[var(--blue-100)] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-[var(--blue-10)] transition-colors">
          <i data-lucide="brain" class="w-3.5 h-3.5"></i> Re-embedear todo
        </button>
        <button id="addFaq" class="bg-[var(--blue-100)] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:scale-105 transition-transform">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nueva pregunta
        </button>
      </div>
    </div>
    <div id="faqVerticalChips" class="flex gap-2 mb-3">
      <button data-v="all" class="faq-vchip px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-100)] bg-[var(--blue-10)] text-[var(--blue-100)]">Todas</button>
      <button data-v="retail" class="faq-vchip px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-20)] text-[var(--black-60)]">Retail</button>
      <button data-v="restaurantes" class="faq-vchip px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-20)] text-[var(--black-60)]">Restaurantes</button>
    </div>
    <input id="searchFaq" type="text" placeholder="🔍  Buscar pregunta..."
      class="w-full px-4 py-2.5 rounded-xl border border-[var(--blue-20)] bg-white text-sm outline-none focus:border-[var(--blue-100)] mb-3">
    <div id="faqList" class="space-y-2">
      ${renderList(visiblesFaq())}
    </div>
    <div id="faqFormInline" class="hidden mt-3 bg-white rounded-2xl border border-[var(--blue-20)] p-4">
      <input type="hidden" id="faqId">
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Pregunta</label>
      <input id="faqPregunta" placeholder="Pregunta frecuente" required class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2">
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Respuesta</label>
      <textarea id="faqRespuesta" placeholder="Respuesta" rows="3" required class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] resize-none mb-2"></textarea>
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Vertical</label>
      <select id="faqVertical" class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2 bg-white">
        ${VERTICALES_CONTENIDO.map(v => `<option value="${v.key}">${v.label}</option>`).join('')}
      </select>
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1 mt-1">Lección relacionada (opcional)</label>
      <select id="faqLeccionId" class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2 bg-white">
        <option value="">— Ninguna —</option>
        ${leccionesList.map(l => `<option value="${l.id}">${escapeHtml(l.titulo)}</option>`).join('')}
      </select>
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Link externo (opcional)</label>
      <input id="faqLinkUrl" type="url" placeholder="https://..." class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2">
      <p id="faqFormError" class="hidden text-red-500 text-xs mb-2"></p>
      <div class="flex gap-2">
        <button id="cancelFaq" class="flex-1 py-2 rounded-xl border border-[var(--blue-20)] text-sm font-bold text-[var(--black-60)]">Cancelar</button>
        <button id="saveFaq" class="flex-1 py-2 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold">Guardar</button>
      </div>
    </div>
  `
  lucide.createIcons()

  document.getElementById('searchFaq').addEventListener('input', e => {
    const q = e.target.value.toLowerCase()
    const filtered = visiblesFaq().filter(f => f.pregunta.toLowerCase().includes(q) || f.respuesta.toLowerCase().includes(q))
    document.getElementById('faqList').innerHTML = renderList(filtered)
    bindFaqActions()
  })

  document.querySelectorAll('.faq-vchip').forEach(b => b.addEventListener('click', () => {
    faqVertical = b.dataset.v
    document.querySelectorAll('.faq-vchip').forEach(x => {
      const on = x.dataset.v === faqVertical
      x.classList.toggle('border-[var(--blue-100)]', on)
      x.classList.toggle('bg-[var(--blue-10)]', on)
      x.classList.toggle('text-[var(--blue-100)]', on)
      x.classList.toggle('border-[var(--blue-20)]', !on)
      x.classList.toggle('text-[var(--black-60)]', !on)
    })
    document.getElementById('searchFaq').value = ''
    document.getElementById('faqList').innerHTML = renderList(visiblesFaq())
    bindFaqActions()
  }))

  function showFaqForm(id = '', pregunta = '', respuesta = '', leccionId = '', linkUrl = '', vertical = 'ambas') {
    document.getElementById('faqId').value = id
    document.getElementById('faqPregunta').value = pregunta
    document.getElementById('faqRespuesta').value = respuesta
    document.getElementById('faqLeccionId').value = leccionId
    document.getElementById('faqLinkUrl').value = linkUrl
    document.getElementById('faqVertical').value = vertical
    document.getElementById('faqFormError').classList.add('hidden')
    document.getElementById('faqFormInline').classList.remove('hidden')
    document.getElementById('faqPregunta').focus()
    document.querySelectorAll('.faq-item').forEach(el => el.classList.remove('!border-[var(--blue-100)]'))
    if (id) document.querySelector(`.faq-item[data-id="${id}"]`)?.classList.add('!border-[var(--blue-100)]')
  }

  function bindFaqActions() {
    document.querySelectorAll('.edit-faq').forEach(b => b.addEventListener('click', () =>
      showFaqForm(b.dataset.id, b.dataset.pregunta, b.dataset.respuesta, b.dataset.leccionId || '', b.dataset.linkUrl || '', b.dataset.vertical || 'ambas')))
    document.querySelectorAll('.del-faq').forEach(b => b.addEventListener('click', async () => {
      if (!confirm(`¿Eliminar "${b.dataset.pregunta}"?`)) return
      await supabase.from('preguntas_frecuentes').delete().eq('id', b.dataset.id)
      logActivity('delete', 'preguntas_frecuentes', b.dataset.pregunta)
      renderFaqPanel()
    }))
  }

  document.getElementById('addFaq').addEventListener('click', () => showFaqForm())
  document.getElementById('cancelFaq').addEventListener('click', () => {
    document.getElementById('faqFormInline').classList.add('hidden')
    document.querySelectorAll('.faq-item').forEach(el => el.classList.remove('!border-[var(--blue-100)]'))
  })
  document.getElementById('saveFaq').addEventListener('click', async () => {
    const btn = document.getElementById('saveFaq')
    const errorEl = document.getElementById('faqFormError')
    errorEl.classList.add('hidden')
    const id = document.getElementById('faqId').value
    const pregunta = document.getElementById('faqPregunta').value.trim()
    const respuesta = document.getElementById('faqRespuesta').value.trim()
    const leccion_id = document.getElementById('faqLeccionId').value || null
    const link_url = document.getElementById('faqLinkUrl').value.trim() || null
    const vertical = document.getElementById('faqVertical').value || 'ambas'
    if (!pregunta || !respuesta) { errorEl.textContent = 'La pregunta y respuesta son requeridas.'; errorEl.classList.remove('hidden'); return }
    btn.disabled = true; btn.textContent = 'Guardando...'
    let savedId = id
    const { data: saved, error } = id
      ? await supabase.from('preguntas_frecuentes').update({ pregunta, respuesta, leccion_id, link_url, vertical }).eq('id', id).select('id').single()
      : await supabase.from('preguntas_frecuentes').insert({ pregunta, respuesta, leccion_id, link_url, vertical }).select('id').single()
    if (error) { errorEl.textContent = 'Error: ' + error.message; errorEl.classList.remove('hidden'); btn.disabled = false; btn.textContent = 'Guardar'; return }
    if (saved?.id) savedId = saved.id
    logActivity(id ? 'update' : 'create', 'preguntas_frecuentes', pregunta)
    embedFaqItem(savedId, pregunta, respuesta)
    renderFaqPanel()
  })

  document.getElementById('reembedAllFaq').addEventListener('click', async () => {
    const btn = document.getElementById('reembedAllFaq')
    if (!items.length) return
    btn.disabled = true; btn.innerHTML = '<i data-lucide="loader" class="w-3.5 h-3.5 animate-spin"></i> Embeddando...'
    lucide.createIcons()
    let ok = 0
    for (const f of items) { if (await embedFaqItem(f.id, f.pregunta, f.respuesta)) ok++ }
    btn.disabled = false; btn.innerHTML = '<i data-lucide="brain" class="w-3.5 h-3.5"></i> Re-embedear todo'
    lucide.createIcons()
    showToast(`${ok}/${items.length} preguntas embeddadas.`, ok === items.length ? 'success' : 'error')
  })

  bindFaqActions()
}

async function renderGlossaryPanel() {
  const el = document.getElementById('panel-glossary')
  const { data } = await supabase.from('glosario').select('*').order('termino')
  const items = data || []

  let glosVertical = 'all'
  const visiblesGlos = () => glosVertical === 'all'
    ? items
    : items.filter(g => aplicaA(g, glosVertical))

  function renderList(list) {
    return list.length ? list.map(g => `
      <div data-id="${g.id}" class="glos-item bg-white border border-[var(--blue-10)] rounded-xl px-4 py-3 flex items-center gap-3">
        <div class="flex-1 min-w-0">
          <p class="font-bold text-sm text-[var(--blue-100)]">${escapeHtml(g.termino)}</p>
          <span class="text-[10px] font-bold bg-[var(--background-page)] text-[var(--black-40)] px-1.5 py-0.5 rounded-full">${escapeHtml(labelVertical(g.vertical))}</span>
          <p class="text-xs text-[var(--black-60)] mt-0.5">${escapeHtml(g.definicion)}</p>
        </div>
        <div class="flex gap-1.5 shrink-0">
          <button data-id="${g.id}" data-term="${escapeHtml(g.termino)}" data-def="${escapeHtml(g.definicion)}"
            data-vertical="${escapeHtml(g.vertical || 'ambas')}"
            class="edit-term px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--blue-10)] text-[var(--blue-100)] hover:bg-[var(--blue-20)]">Editar</button>
          <button data-id="${g.id}"
            class="del-term px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--coral-10)] text-[var(--coral-100)] hover:bg-[var(--coral-30)]">Eliminar</button>
        </div>
      </div>
    `).join('') : '<p class="text-[var(--black-40)] text-sm text-center py-6">No hay términos aún.</p>'
  }

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <div class="flex items-center gap-2">
        <h2 class="text-lg font-black">Glosario</h2>
        <span class="text-xs font-bold text-[var(--black-40)]">${items.length} términos</span>
      </div>
      <div class="flex gap-2">
        <button id="reembedAllGlossary" class="border border-[var(--blue-20)] text-[var(--blue-100)] px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-[var(--blue-10)] transition-colors">
          <i data-lucide="brain" class="w-3.5 h-3.5"></i> Re-embedear todo
        </button>
        <button id="addTerm" class="bg-[var(--blue-100)] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:scale-105 transition-transform">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nuevo término
        </button>
      </div>
    </div>
    <div id="glosVerticalChips" class="flex gap-2 mb-3">
      <button data-v="all" class="glos-vchip px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-100)] bg-[var(--blue-10)] text-[var(--blue-100)]">Todas</button>
      <button data-v="retail" class="glos-vchip px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-20)] text-[var(--black-60)]">Retail</button>
      <button data-v="restaurantes" class="glos-vchip px-3 py-1.5 rounded-full text-xs font-bold border border-[var(--blue-20)] text-[var(--black-60)]">Restaurantes</button>
    </div>
    <input id="searchGlosario" type="text" placeholder="🔍  Buscar término..."
      class="w-full px-4 py-2.5 rounded-xl border border-[var(--blue-20)] bg-white text-sm outline-none focus:border-[var(--blue-100)] mb-3">
    <div id="glosarioList" class="space-y-2">
      ${renderList(visiblesGlos())}
    </div>
    <div id="termFormInline" class="hidden mt-3 bg-white rounded-2xl border border-[var(--blue-20)] p-4">
      <input type="hidden" id="termId">
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Término</label>
      <input id="termTermino" placeholder="Término" required class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2">
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Definición</label>
      <textarea id="termDefinicion" placeholder="Definición" rows="2" required class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] resize-none mb-2"></textarea>
      <label class="block text-[9px] font-black uppercase tracking-widest text-[var(--black-40)] mb-1">Vertical</label>
      <select id="termVertical" class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2 bg-white">
        ${VERTICALES_CONTENIDO.map(v => `<option value="${v.key}">${v.label}</option>`).join('')}
      </select>
      <div class="flex gap-2">
        <button id="cancelTerm" class="flex-1 py-2 rounded-xl border border-[var(--blue-20)] text-sm font-bold text-[var(--black-60)]">Cancelar</button>
        <button id="saveTerm" class="flex-1 py-2 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold">Guardar</button>
      </div>
    </div>
  `
  lucide.createIcons()

  document.getElementById('searchGlosario').addEventListener('input', e => {
    const q = e.target.value.toLowerCase()
    const filtered = visiblesGlos().filter(g => g.termino.toLowerCase().includes(q) || g.definicion.toLowerCase().includes(q))
    document.getElementById('glosarioList').innerHTML = renderList(filtered)
    bindGlosarioActions()
  })

  document.querySelectorAll('.glos-vchip').forEach(b => b.addEventListener('click', () => {
    glosVertical = b.dataset.v
    document.querySelectorAll('.glos-vchip').forEach(x => {
      const on = x.dataset.v === glosVertical
      x.classList.toggle('border-[var(--blue-100)]', on)
      x.classList.toggle('bg-[var(--blue-10)]', on)
      x.classList.toggle('text-[var(--blue-100)]', on)
      x.classList.toggle('border-[var(--blue-20)]', !on)
      x.classList.toggle('text-[var(--black-60)]', !on)
    })
    document.getElementById('searchGlosario').value = ''
    document.getElementById('glosarioList').innerHTML = renderList(visiblesGlos())
    bindGlosarioActions()
  }))

  function showForm(id = '', term = '', def = '', vertical = 'ambas') {
    document.getElementById('termId').value = id
    document.getElementById('termTermino').value = term
    document.getElementById('termDefinicion').value = def
    document.getElementById('termVertical').value = vertical
    document.getElementById('termFormInline').classList.remove('hidden')
    document.getElementById('termTermino').focus()
    document.querySelectorAll('.glos-item').forEach(el => el.classList.remove('!border-[var(--blue-100)]'))
    if (id) document.querySelector(`.glos-item[data-id="${id}"]`)?.classList.add('!border-[var(--blue-100)]')
  }

  function bindGlosarioActions() {
    document.querySelectorAll('.edit-term').forEach(b => b.addEventListener('click', () =>
      showForm(b.dataset.id, b.dataset.term, b.dataset.def, b.dataset.vertical || 'ambas')))
    document.querySelectorAll('.del-term').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('¿Eliminar este término?')) return
      await supabase.from('glosario').delete().eq('id', b.dataset.id)
      renderGlossaryPanel()
    }))
  }

  document.getElementById('addTerm').addEventListener('click', () => showForm())
  document.getElementById('cancelTerm').addEventListener('click', () => {
    document.getElementById('termFormInline').classList.add('hidden')
    document.querySelectorAll('.glos-item').forEach(el => el.classList.remove('!border-[var(--blue-100)]'))
  })
  document.getElementById('saveTerm').addEventListener('click', async () => {
    const btn = document.getElementById('saveTerm')
    btn.disabled = true; btn.textContent = 'Guardando...'
    const id = document.getElementById('termId').value
    const payload = {
      termino:    document.getElementById('termTermino').value.trim(),
      definicion: document.getElementById('termDefinicion').value.trim(),
      vertical:   document.getElementById('termVertical').value || 'ambas',
    }
    let savedId = id
    const { data: saved, error } = id
      ? await supabase.from('glosario').update(payload).eq('id', id).select('id').single()
      : await supabase.from('glosario').insert(payload).select('id').single()
    if (error) { alert('Error al guardar: ' + error.message); btn.disabled = false; btn.textContent = 'Guardar'; return }
    if (saved?.id) savedId = saved.id
    embedGlosarioTerm(savedId, payload.termino, payload.definicion)
    renderGlossaryPanel()
  })

  document.getElementById('reembedAllGlossary').addEventListener('click', async () => {
    const btn = document.getElementById('reembedAllGlossary')
    if (!items.length) return
    btn.disabled = true; btn.innerHTML = '<i data-lucide="loader" class="w-3.5 h-3.5 animate-spin"></i> Embeddando...'
    lucide.createIcons()
    let ok = 0
    for (const g of items) { if (await embedGlosarioTerm(g.id, g.termino, g.definicion)) ok++ }
    btn.disabled = false; btn.innerHTML = '<i data-lucide="brain" class="w-3.5 h-3.5"></i> Re-embedear todo'
    lucide.createIcons()
    showToast(`${ok}/${items.length} términos embeddados.`, ok === items.length ? 'success' : 'error')
  })

  bindGlosarioActions()
}

// El `contenido` de las lecciones es un STRING (se guarda con JSON.stringify,
// ver el update de guardarLeccion) y puede ser JSON de bloques o HTML legacy.
// remapContentUrl decide qué escribir y devuelve null cuando no hay que tocar
// la fila; esta función no interpreta el formato.
// Ningún fallo se traga en silencio: la base tiene un CHECK que exige que
// `contenido` sea un array JSON (ver supabase/migrations/add_contenido_integridad_historial.sql),
// así que un rechazo dejaría la URL sin propagar sin que nadie se enterase — la
// firma exacta de esta clase de bugs. Un fallo no aborta el resto: si una
// lección no se pudo actualizar, las demás igual tienen que quedar bien.
async function cascadeUpdateUrl(oldUrl, newUrl) {
  const fallos = []
  const { data: lessons, error: errorLectura } = await supabase.from('lecciones').select('id, contenido')
  if (errorLectura) {
    showToast('No se pudieron leer las lecciones para actualizar sus enlaces: ' + errorLectura.message, 'error')
    return
  }
  for (const l of (lessons || [])) {
    const next = remapContentUrl(l.contenido, oldUrl, newUrl)
    if (next === null) continue
    const { error } = await supabase.from('lecciones').update({ contenido: next }).eq('id', l.id)
    if (error) fallos.push(`lección ${l.id}: ${error.message}`)
  }
  const material = await supabase.from('material_apoyo').update({ url: newUrl }).eq('url', oldUrl)
  if (material.error) fallos.push('material de apoyo: ' + material.error.message)
  // preguntas_frecuentes.link_url es un "link externo" escrito a mano, pero nada
  // impide pegar ahí la URL de un archivo del bucket. Si ninguna fila coincide,
  // este update no hace nada.
  const faqs = await supabase.from('preguntas_frecuentes').update({ link_url: newUrl }).eq('link_url', oldUrl)
  if (faqs.error) fallos.push('preguntas frecuentes: ' + faqs.error.message)

  if (fallos.length) {
    console.error('[cascadeUpdateUrl] fallos al propagar la URL nueva:', fallos)
    showToast(`${fallos.length} ${fallos.length === 1 ? 'referencia' : 'referencias'} no se pudieron actualizar. Revisá la consola y "Revisar enlaces".`, 'error')
  }
}

// Cuenta dónde se usa una URL antes de una acción destructiva. Devuelve null si
// no se pudo leer: el borrado nunca se bloquea por un error de consulta, solo
// pierde el detalle del aviso.
async function contarUsosDeUrl(url) {
  try {
    const [lecciones, materiales, faqs] = await Promise.all([
      supabase.from('lecciones').select('id, contenido'),
      supabase.from('material_apoyo').select('id, url'),
      supabase.from('preguntas_frecuentes').select('id, link_url'),
    ])
    if (lecciones.error || materiales.error || faqs.error) return null
    return {
      lecciones: countReferences(lecciones.data || [], 'contenido', url),
      materiales: countReferences(materiales.data || [], 'url', url),
      faqs: countReferences(faqs.data || [], 'link_url', url),
    }
  } catch (_) {
    return null
  }
}

// "3 lecciones, 1 material de apoyo y 2 preguntas frecuentes" — con
// singular/plural y sin mencionar lo que da cero.
function textoDeUsos({ lecciones, materiales, faqs }) {
  const partes = []
  if (lecciones) partes.push(`${lecciones} ${lecciones === 1 ? 'lección' : 'lecciones'}`)
  if (materiales) partes.push(`${materiales} ${materiales === 1 ? 'material de apoyo' : 'materiales de apoyo'}`)
  if (faqs) partes.push(`${faqs} ${faqs === 1 ? 'pregunta frecuente' : 'preguntas frecuentes'}`)
  if (partes.length < 2) return partes.join('')
  return partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1]
}

async function handleFileMoveToFolder(oldPath, targetFolderPath) {
  try {
    const { oldUrl, newUrl } = await moveFile(oldPath, targetFolderPath)
    await cascadeUpdateUrl(oldUrl, newUrl)
    showToast(`Archivo movido a "${targetFolderPath.split('/').pop()}"`)
    logActivity('move', 'image', displayName(oldPath.split('/').pop()), { to: targetFolderPath })
    renderMaterialPanel()
  } catch (e) {
    showToast('Error al mover: ' + e.message, 'error')
  }
}

function renderFolderBreadcrumb() {
  const container = document.getElementById('folderBreadcrumb')
  if (!container) return
  const parts = currentFolderPath ? currentFolderPath.split('/') : []
  const crumbs = [
    { label: 'Todos los archivos', path: '' },
    ...parts.map((p, i) => ({ label: p, path: parts.slice(0, i + 1).join('/') }))
  ]
  container.innerHTML = crumbs.map((c, i) => {
    const isLast = i === crumbs.length - 1
    if (isLast) return `<span class="text-[var(--black-100)] font-bold text-sm">${escapeHtml(c.label)}</span>`
    return `<button class="folder-crumb text-[var(--blue-100)] hover:underline text-sm font-bold" data-path="${escapeHtml(c.path)}">${escapeHtml(c.label)}</button><span class="text-[var(--black-40)] text-sm">/</span>`
  }).join('')

  container.querySelectorAll('.folder-crumb').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFolderPath = btn.dataset.path
      renderMaterialPanel()
    })
  })
}

async function renderMaterialPanel() {
  const el = document.getElementById('panel-material')
  el.innerHTML = `
    <div class="max-w-4xl mx-auto">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 class="text-lg font-black">Biblioteca de archivos</h2>
        <div class="flex items-center gap-2">
          <button id="checkLinksBtn" class="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--blue-20)] text-xs font-bold text-[var(--black-60)] hover:bg-[var(--background-page)]">
            <i data-lucide="unlink" class="w-3.5 h-3.5"></i> Revisar enlaces
          </button>
          <button id="newFolderBtn" class="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--blue-20)] text-xs font-bold text-[var(--black-60)] hover:bg-[var(--background-page)]">
            <i data-lucide="folder-plus" class="w-3.5 h-3.5"></i> Nueva carpeta
          </button>
        </div>
      </div>

      <div id="folderBreadcrumb" class="flex items-center gap-1 mb-3 flex-wrap min-h-[24px]"></div>

      <div id="newFolderForm" class="hidden bg-white border border-[var(--blue-20)] rounded-xl p-3 mb-4 flex items-center gap-2">
        <i data-lucide="folder" class="w-4 h-4 text-[var(--black-40)] shrink-0"></i>
        <input id="newFolderInput" type="text" placeholder="Nombre de la carpeta" autocomplete="off"
          class="flex-1 px-2 py-1 rounded-lg border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
        <button id="cancelNewFolder" class="px-3 py-1 rounded-lg border border-[var(--blue-20)] text-xs font-bold text-[var(--black-60)] hover:bg-[var(--background-page)]">Cancelar</button>
        <button id="confirmNewFolder" class="px-3 py-1 rounded-lg bg-[var(--blue-100)] text-white text-xs font-bold">Crear</button>
      </div>

      <div id="materialDropzone" class="border-2 border-dashed border-[var(--blue-20)] rounded-xl p-8 text-center mb-6 hover:border-[var(--blue-100)] transition-colors cursor-pointer">
        <i data-lucide="folder-open" class="w-10 h-10 text-[var(--black-40)] mx-auto mb-3 block"></i>
        <p class="text-[var(--black-40)] text-sm mb-3">Arrastra archivos aquí o</p>
        <button id="materialPickFile" class="px-4 py-2 bg-[var(--blue-100)] text-white text-sm rounded-lg font-bold flex items-center gap-1.5 mx-auto"><i data-lucide="upload" class="w-4 h-4"></i> Buscar archivo</button>
        <p class="text-xs text-[var(--black-40)] mt-2">Cualquier tipo · Máx. 50MB</p>
        <div id="materialProgress" class="hidden mt-4">
          <div class="h-1.5 bg-[var(--blue-20)] rounded-full overflow-hidden max-w-xs mx-auto">
            <div id="materialProgressBar" class="h-full bg-[var(--blue-100)] transition-all" style="width:0%"></div>
          </div>
          <p class="text-xs text-[var(--black-40)] mt-1">Subiendo...</p>
        </div>
      </div>

      <div class="flex items-center gap-3 mb-4">
        <input id="materialSearch" type="text" placeholder="🔍 Buscar archivos..."
          class="flex-1 px-3 py-2 border border-[var(--blue-20)] rounded-lg text-sm outline-none focus:border-[var(--blue-100)]">
        <span id="materialFileCount" class="text-xs text-[var(--black-40)] shrink-0"></span>
        <div class="flex gap-0.5 border border-[var(--blue-20)] rounded-lg p-0.5 shrink-0">
          <button id="viewGrid" class="p-1.5 rounded-md transition-colors ${materialView === 'grid' ? 'bg-[var(--black-10)] text-[var(--black-100)]' : 'text-[var(--black-40)] hover:text-[var(--black-60)]'}" aria-label="Vista cuadrícula">
            <i data-lucide="grid-3x3" class="w-4 h-4"></i>
          </button>
          <button id="viewList" class="p-1.5 rounded-md transition-colors ${materialView === 'list' ? 'bg-[var(--black-10)] text-[var(--black-100)]' : 'text-[var(--black-40)] hover:text-[var(--black-60)]'}" aria-label="Vista lista">
            <i data-lucide="list" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <div id="materialGrid" class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
        <p class="col-span-5 text-center text-[var(--black-40)] text-sm py-12">Cargando archivos...</p>
      </div>
    </div>
  `
  lucide.createIcons()
  renderFolderBreadcrumb()

  let files = []
  let currentFolders = []

  const loadFiles = async () => {
    const grid = document.getElementById('materialGrid')
    if (!grid) return
    grid.innerHTML = '<p class="col-span-5 text-center text-[var(--black-40)] text-sm py-12">Cargando...</p>'
    try {
      const result = await listFiles(currentFolderPath)
      files = result.files
      currentFolders = result.folders
      _materialCurrentFiles = files
      renderMaterialGrid(files, currentFolders)
    } catch {
      grid.innerHTML = `<p class="col-span-5 text-center text-red-400 text-sm py-12">Error al cargar. <button onclick="renderMaterialPanel()" class="underline">Reintentar</button></p>`
    }
  }

  await loadFiles()

  document.getElementById('checkLinksBtn').addEventListener('click', abrirRevisionEnlaces)

  document.getElementById('materialSearch').addEventListener('input', e => {
    const q = e.target.value.toLowerCase()
    const filtered = files.filter(f => {
      const name = f.name.split('/').pop()
      return name.toLowerCase().includes(q)
    })
    _materialCurrentFiles = filtered
    renderMaterialGrid(filtered, q ? [] : currentFolders)
  })

  document.getElementById('viewGrid').addEventListener('click', () => {
    materialView = 'grid'
    localStorage.setItem('admin_material_view', 'grid')
    document.getElementById('viewGrid').className = 'p-1.5 rounded-md transition-colors bg-[var(--black-10)] text-[var(--black-100)]'
    document.getElementById('viewList').className = 'p-1.5 rounded-md transition-colors text-[var(--black-40)] hover:text-[var(--black-60)]'
    renderMaterialGrid(_materialCurrentFiles, currentFolders)
  })

  document.getElementById('viewList').addEventListener('click', () => {
    materialView = 'list'
    localStorage.setItem('admin_material_view', 'list')
    document.getElementById('viewGrid').className = 'p-1.5 rounded-md transition-colors text-[var(--black-40)] hover:text-[var(--black-60)]'
    document.getElementById('viewList').className = 'p-1.5 rounded-md transition-colors bg-[var(--black-10)] text-[var(--black-100)]'
    renderMaterialGrid(_materialCurrentFiles, currentFolders)
  })

  document.getElementById('newFolderBtn').addEventListener('click', () => {
    document.getElementById('newFolderForm').classList.remove('hidden')
    document.getElementById('newFolderInput').value = ''
    document.getElementById('newFolderInput').focus()
  })

  document.getElementById('cancelNewFolder').addEventListener('click', () => {
    document.getElementById('newFolderForm').classList.add('hidden')
  })

  document.getElementById('confirmNewFolder').addEventListener('click', async () => {
    const raw = document.getElementById('newFolderInput').value.trim()
    if (!raw) return
    const name = raw.normalize('NFD').replace(/\p{M}/gu, '').replace(/\s+/g, '-').replace(/[^a-zA-Z0-9\-_]/g, '').toLowerCase() || 'carpeta'
    const folderPath = currentFolderPath ? `${currentFolderPath}/${name}` : name
    const btn = document.getElementById('confirmNewFolder')
    btn.disabled = true
    btn.textContent = 'Creando...'
    try {
      await createFolder(folderPath)
      document.getElementById('newFolderForm').classList.add('hidden')
      showToast(`Carpeta "${name}" creada`)
      logActivity('create', 'folder', name)
      await loadFiles()
    } catch (e) {
      showToast('Error al crear carpeta: ' + e.message, 'error')
      btn.disabled = false
      btn.textContent = 'Crear'
    }
  })

  document.getElementById('newFolderInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('confirmNewFolder').click()
    if (e.key === 'Escape') document.getElementById('cancelNewFolder').click()
  })

  const dropzone = document.getElementById('materialDropzone')
  const progressDiv = document.getElementById('materialProgress')
  const progressBar = document.getElementById('materialProgressBar')

  const doUpload = async (file) => {
    progressDiv.classList.remove('hidden')
    progressBar.style.width = '0%'
    try {
      await uploadFile(file, pct => { progressBar.style.width = pct + '%' }, currentFolderPath)
      showToast('Archivo subido correctamente')
      logActivity('create', 'image', displayName(file.name), { folder: currentFolderPath || 'raíz' })
      await loadFiles()
    } catch (e) {
      showToast(e.message || 'Error al subir archivo', 'error')
    } finally {
      progressDiv.classList.add('hidden')
    }
  }

  dropzone.addEventListener('dragover', e => {
    e.preventDefault()
    dropzone.classList.add('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
  })
  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
  })
  dropzone.addEventListener('drop', e => {
    e.preventDefault()
    dropzone.classList.remove('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
    if (e.dataTransfer.files[0]) doUpload(e.dataTransfer.files[0])
  })

  document.getElementById('materialPickFile').addEventListener('click', e => {
    e.stopPropagation()
    const fi = document.createElement('input')
    fi.type = 'file'
    fi.onchange = () => fi.files[0] && doUpload(fi.files[0])
    fi.click()
  })
}

function renderMaterialGrid(files, folders = []) {
  const grid = document.getElementById('materialGrid')
  const count = document.getElementById('materialFileCount')
  if (!grid) return
  if (count) count.textContent = `${folders.length + files.length} elementos`

  if (!folders.length && !files.length) {
    grid.className = ''
    grid.innerHTML = '<p class="text-center text-[var(--black-40)] text-sm py-12">No hay archivos subidos aún</p>'
    return
  }

  if (materialView === 'list') {
    grid.className = 'space-y-2'
    const folderCards = folders.map(f => {
      const folderPath = currentFolderPath ? `${currentFolderPath}/${f.name}` : f.name
      return `
        <div class="folder-card group bg-amber-50 border border-amber-100 rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:border-amber-300 hover:bg-amber-100 transition-colors" data-path="${escapeHtml(folderPath)}">
          <i data-lucide="folder" class="w-8 h-8 text-amber-400 shrink-0"></i>
          <p class="text-sm font-bold text-[var(--black-100)] truncate flex-1">${escapeHtml(f.name)}</p>
          <i data-lucide="chevron-right" class="w-4 h-4 text-[var(--black-40)] shrink-0"></i>
        </div>`
    }).join('')
    grid.innerHTML = folderCards + files.map(f => `
      <div class="file-card flex items-center gap-3 bg-white border border-[var(--blue-10)] rounded-xl px-3 py-2.5 hover:border-[var(--blue-20)] transition-colors group" draggable="true" data-path="${escapeHtml(f.name)}">
        <div class="w-10 h-10 shrink-0 flex items-center justify-center rounded-lg overflow-hidden bg-[var(--background-page)]">
          ${f.type.startsWith('image/')
            ? `<img src="${escapeHtml(f.url)}" alt="" class="w-10 h-10 object-cover" loading="lazy">`
            : fileIcon(f.type)}
        </div>
        <div class="flex-1 min-w-0">
          <p class="text-sm font-medium text-[var(--black-100)] truncate" title="${escapeHtml(displayName(f.name.split('/').pop()))}">${escapeHtml(displayName(f.name.split('/').pop()))}</p>
          <p class="text-xs text-[var(--black-40)]">${formatBytes(f.size)}</p>
        </div>
        <div class="flex gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          <button class="preview-file p-1.5 rounded-lg hover:bg-blue-50 text-[var(--black-40)] hover:text-blue-500"
            data-url="${escapeHtml(f.url)}" data-type="${escapeHtml(f.type)}" data-name="${escapeHtml(f.name)}" aria-label="Ver ${escapeHtml(displayName(f.name.split('/').pop()))}">
            <i data-lucide="eye" class="w-4 h-4"></i>
          </button>
          <button class="rename-file p-1.5 rounded-lg hover:bg-amber-50 text-[var(--black-40)] hover:text-amber-500"
            data-path="${escapeHtml(f.name)}" data-display="${escapeHtml(displayName(f.name.split('/').pop()))}" aria-label="Renombrar ${escapeHtml(displayName(f.name.split('/').pop()))}">
            <i data-lucide="pencil" class="w-4 h-4"></i>
          </button>
          <button class="copy-url p-1.5 rounded-lg hover:bg-[var(--black-10)] text-[var(--black-40)] hover:text-[var(--black-60)]"
            data-url="${escapeHtml(f.url)}" data-name="${escapeHtml(f.name)}" aria-label="Copiar URL">
            <i data-lucide="link" class="w-4 h-4"></i>
          </button>
          <button class="delete-file p-1.5 rounded-lg hover:bg-[var(--blue-10)] text-[var(--black-40)] hover:text-[var(--blue-100)]"
            data-path="${escapeHtml(f.name)}" aria-label="Eliminar ${escapeHtml(displayName(f.name.split('/').pop()))}">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </div>
    `).join('')
  } else {
    grid.className = 'grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3'
    const folderGrid = folders.map(f => {
      const folderPath = currentFolderPath ? `${currentFolderPath}/${f.name}` : f.name
      return `
        <div class="folder-card group bg-amber-50 border border-amber-100 rounded-xl p-3 text-center cursor-pointer hover:border-amber-300 hover:bg-amber-100 transition-colors" data-path="${escapeHtml(folderPath)}">
          <div class="flex justify-center mb-2"><i data-lucide="folder" class="w-10 h-10 text-amber-400"></i></div>
          <p class="text-xs text-[var(--black-100)] truncate font-bold" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</p>
        </div>`
    }).join('')
    grid.innerHTML = folderGrid + files.map(f => `
      <div class="file-card group relative bg-white border border-[var(--blue-10)] rounded-xl p-3 text-center shadow-sm hover:shadow-md transition-shadow" draggable="true" data-path="${escapeHtml(f.name)}">
        ${f.type.startsWith('image/')
          ? `<img src="${escapeHtml(f.url)}" alt="" class="w-full h-16 object-cover rounded-lg mb-2" loading="lazy">`
          : `<div class="flex justify-center mb-2">${fileIcon(f.type)}</div>`}
        <p class="text-xs text-[var(--black-100)] truncate font-medium" title="${escapeHtml(displayName(f.name.split('/').pop()))}">${escapeHtml(displayName(f.name.split('/').pop()))}</p>
        <p class="text-xs text-[var(--black-40)]">${formatBytes(f.size)}</p>
        <div class="absolute inset-0 bg-black/60 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5">
          <button class="preview-file bg-blue-500 text-white rounded-lg p-1.5"
            data-url="${escapeHtml(f.url)}" data-type="${escapeHtml(f.type)}" data-name="${escapeHtml(f.name)}" aria-label="Ver ${escapeHtml(displayName(f.name.split('/').pop()))}">
            <i data-lucide="eye" class="w-3.5 h-3.5"></i>
          </button>
          <button class="rename-file bg-amber-500 text-white rounded-lg p-1.5"
            data-path="${escapeHtml(f.name)}" data-display="${escapeHtml(displayName(f.name.split('/').pop()))}" aria-label="Renombrar ${escapeHtml(displayName(f.name.split('/').pop()))}">
            <i data-lucide="pencil" class="w-3.5 h-3.5"></i>
          </button>
          <button class="copy-url bg-[var(--black-60)] text-white rounded-lg p-1.5"
            data-url="${escapeHtml(f.url)}" data-name="${escapeHtml(f.name)}" aria-label="Copiar URL">
            <i data-lucide="link" class="w-3.5 h-3.5"></i>
          </button>
          <button class="delete-file bg-red-500 text-white rounded-lg p-1.5"
            data-path="${escapeHtml(f.name)}" aria-label="Eliminar ${escapeHtml(displayName(f.name.split('/').pop()))}">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    `).join('')
  }

  lucide.createIcons()

  grid.querySelectorAll('.folder-card').forEach(card => {
    card.addEventListener('click', () => {
      currentFolderPath = card.dataset.path
      renderMaterialPanel()
    })
  })

  grid.querySelectorAll('.preview-file').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation()
      openFilePreview(btn.dataset.url, btn.dataset.type, btn.dataset.name)
    })
  })

  grid.querySelectorAll('.rename-file').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation()
      openRenameModal(btn.dataset.path, btn.dataset.display)
    })
  })

  grid.querySelectorAll('.copy-url').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation()
      navigator.clipboard.writeText(btn.dataset.url)
        .then(() => showToast(`URL de "${displayName(btn.dataset.name.split('/').pop())}" copiada`))
        .catch(() => showToast('No se pudo copiar al portapapeles', 'error'))
    })
  })

  grid.querySelectorAll('.delete-file').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.stopPropagation()
      const displayN = displayName(btn.dataset.path.split('/').pop())
      const usos = await contarUsosDeUrl(publicUrlFor(btn.dataset.path))
      const aviso = usos && (usos.lecciones || usos.materiales)
        ? `\nLo usan ${textoDeUsos(usos)}. Van a quedar con el enlace roto.`
        : ''
      if (!confirm(`¿Eliminar "${displayN}"?${aviso}\nEsta acción no se puede deshacer.`)) return
      try {
        await deleteFile(btn.dataset.path)
        showToast('Archivo eliminado')
        logActivity('delete', 'image', displayN)
        renderMaterialPanel()
      } catch {
        showToast('Error al eliminar el archivo', 'error')
      }
    })
  })

  grid.querySelectorAll('.file-card').forEach(card => {
    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', card.dataset.path)
      e.dataTransfer.effectAllowed = 'move'
      setTimeout(() => card.classList.add('opacity-50'), 0)
    })
    card.addEventListener('dragend', () => card.classList.remove('opacity-50'))
  })

  grid.querySelectorAll('.folder-card').forEach(card => {
    card.addEventListener('dragover', e => {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      card.style.outline = '2px solid var(--blue-100)'
      card.style.outlineOffset = '-2px'
    })
    card.addEventListener('dragleave', e => {
      if (!card.contains(e.relatedTarget)) {
        card.style.outline = ''
        card.style.outlineOffset = ''
      }
    })
    card.addEventListener('drop', async e => {
      e.preventDefault()
      e.stopPropagation()
      card.style.outline = ''
      card.style.outlineOffset = ''
      const oldPath = e.dataTransfer.getData('text/plain')
      if (!oldPath) return
      const targetFolder = card.dataset.path
      if (oldPath.startsWith(targetFolder + '/')) {
        showToast('El archivo ya está en esta carpeta', 'error')
        return
      }
      await handleFileMoveToFolder(oldPath, targetFolder)
    })
  })
}

async function renderMaterialApoyoPanel() {
  const el = document.getElementById('panel-material-apoyo')
  const { data } = await supabase.from('material_apoyo').select('*').order('titulo')

  const iconMap = { pdf: 'file-text', link: 'link', video: 'play-circle' }
  const colorMap = { pdf: 'text-red-500', link: 'text-blue-500', video: 'text-purple-500' }

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <div class="flex items-center gap-2">
        <h2 class="text-lg font-black">Material de apoyo</h2>
        <span class="text-xs font-bold text-[var(--black-40)]">${(data || []).length} recursos</span>
      </div>
      <button id="addMatApoyo" class="bg-[var(--blue-100)] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:scale-105 transition-transform">
        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nuevo recurso
      </button>
    </div>
    <input id="searchMatApoyo" type="text" placeholder="🔍  Buscar recurso..."
      class="w-full px-4 py-2.5 rounded-xl border border-[var(--blue-20)] bg-white text-sm outline-none focus:border-[var(--blue-100)] mb-3">
    <div class="space-y-2">
      ${(data || []).map(m => `
        <div class="mat-apoyo-item bg-white rounded-xl border border-[var(--blue-10)] p-3 flex items-center gap-3" data-titulo="${escapeHtml(m.titulo)}">
          <div class="w-10 h-10 rounded-xl bg-[var(--black-10)] flex items-center justify-center shrink-0">
            <i data-lucide="${escapeHtml(iconMap[m.tipo] || 'file')}" class="w-5 h-5 ${escapeHtml(colorMap[m.tipo] || 'text-[var(--black-60)]')}"></i>
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-bold text-sm sm:truncate">${escapeHtml(m.titulo)}</p>
            <p class="text-xs text-[var(--black-40)] uppercase font-bold">${escapeHtml(m.tipo)}</p>
          </div>
          <div class="flex gap-1 shrink-0">
            <button data-id="${m.id}" data-titulo="${escapeHtml(m.titulo)}" data-url="${escapeHtml(m.url)}" data-tipo="${m.tipo}"
              class="edit-mat-apoyo px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--blue-10)] text-[var(--blue-100)] hover:bg-[var(--blue-20)]">Editar</button>
            <button data-id="${m.id}" data-titulo="${escapeHtml(m.titulo)}"
              class="del-mat-apoyo px-3 py-1.5 text-xs font-bold rounded-lg bg-[var(--coral-10)] text-[var(--coral-100)] hover:bg-[var(--coral-30)]">Eliminar</button>
          </div>
        </div>
      `).join('') || '<p class="text-[var(--black-40)] text-sm py-4">No hay recursos. Crea el primero.</p>'}
    </div>
    <div id="matApoyoForm" class="hidden mt-4 bg-white rounded-2xl border border-[var(--blue-20)] p-4 space-y-3">
      <input type="hidden" id="matApoyoId">
      <input id="matApoyoTitulo" placeholder="Título del recurso" autocomplete="off"
        class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
      <div class="flex gap-2">
        <input id="matApoyoUrl" placeholder="URL o enlace al recurso" autocomplete="off"
          class="flex-1 px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
        <button id="matApoyoPickLib" type="button"
          class="px-3 py-2 rounded-xl border border-[var(--blue-20)] text-xs font-bold text-[var(--black-60)] hover:bg-[var(--background-page)] shrink-0 flex items-center gap-1.5">
          <i data-lucide="folder-open" class="w-3.5 h-3.5"></i> Biblioteca
        </button>
      </div>
      <select id="matApoyoTipo" class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] bg-white">
        <option value="link">🔗 Link / Enlace web</option>
        <option value="pdf">📄 PDF / Documento</option>
        <option value="video">▶️ Video</option>
      </select>
      <p id="matApoyoError" class="hidden text-red-500 text-xs"></p>
      <div class="flex gap-2">
        <button id="cancelMatApoyo" class="flex-1 py-2 rounded-xl border border-[var(--blue-20)] text-sm font-bold text-[var(--black-60)]">Cancelar</button>
        <button id="saveMatApoyo" class="flex-1 py-2 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold">Guardar</button>
      </div>
    </div>
  `
  lucide.createIcons()

  document.getElementById('searchMatApoyo')?.addEventListener('input', e => {
    const q = e.target.value.toLowerCase()
    document.querySelectorAll('.mat-apoyo-item').forEach(item => {
      item.style.display = item.dataset.titulo?.toLowerCase().includes(q) ? '' : 'none'
    })
  })

  const showForm = () => document.getElementById('matApoyoForm').classList.remove('hidden')
  const hideForm = () => document.getElementById('matApoyoForm').classList.add('hidden')

  document.getElementById('addMatApoyo').addEventListener('click', () => {
    document.getElementById('matApoyoId').value = ''
    document.getElementById('matApoyoTitulo').value = ''
    document.getElementById('matApoyoUrl').value = ''
    document.getElementById('matApoyoTipo').value = 'link'
    document.getElementById('matApoyoError').classList.add('hidden')
    showForm()
    document.getElementById('matApoyoTitulo').focus()
  })

  document.querySelectorAll('.edit-mat-apoyo').forEach(b => b.addEventListener('click', () => {
    document.getElementById('matApoyoId').value = b.dataset.id
    document.getElementById('matApoyoTitulo').value = b.dataset.titulo
    document.getElementById('matApoyoUrl').value = b.dataset.url
    document.getElementById('matApoyoTipo').value = b.dataset.tipo
    document.getElementById('matApoyoError').classList.add('hidden')
    showForm()
  }))

  document.querySelectorAll('.del-mat-apoyo').forEach(b => b.addEventListener('click', async () => {
    if (!confirm(`¿Eliminar "${b.dataset.titulo}"?`)) return
    const { error } = await supabase.from('material_apoyo').delete().eq('id', b.dataset.id)
    if (error) { showToast('Error al eliminar: ' + error.message, 'error'); return }
    logActivity('delete', 'material_apoyo', b.dataset.titulo)
    renderMaterialApoyoPanel()
  }))

  document.getElementById('cancelMatApoyo').addEventListener('click', hideForm)

  document.getElementById('matApoyoPickLib').addEventListener('click', () => {
    openMediaLibrary(url => {
      document.getElementById('matApoyoUrl').value = url
    })
  })

  document.getElementById('saveMatApoyo').addEventListener('click', async () => {
    const id = document.getElementById('matApoyoId').value
    const titulo = document.getElementById('matApoyoTitulo').value.trim()
    const url = document.getElementById('matApoyoUrl').value.trim()
    const tipo = document.getElementById('matApoyoTipo').value
    const errorEl = document.getElementById('matApoyoError')

    if (!titulo || !url) {
      errorEl.textContent = 'Completa el título y la URL.'
      errorEl.classList.remove('hidden')
      return
    }

    const btn = document.getElementById('saveMatApoyo')
    btn.disabled = true
    btn.textContent = 'Guardando...'
    const { error } = id
      ? await supabase.from('material_apoyo').update({ titulo, url, tipo }).eq('id', id)
      : await supabase.from('material_apoyo').insert({ titulo, url, tipo })
    if (error) {
      errorEl.textContent = 'Error al guardar: ' + error.message
      errorEl.classList.remove('hidden')
      btn.disabled = false
      btn.textContent = 'Guardar'
      return
    }
    logActivity(id ? 'update' : 'create', 'material_apoyo', titulo)
    renderMaterialApoyoPanel()
  })
}

async function renderSuggestionsPanel() {
  const el = document.getElementById('panel-suggestions')
  const { data } = await supabase.from('bot_sugerencias').select('*').order('orden')
  const { settings, error: settingsError } = await loadSettingsResult(
    ['chips_inicio', 'chips_tras_respuesta', 'inactividad_aviso_min', 'inactividad_cierre_min'])

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <div>
        <h2 class="text-lg font-black">Sugerencias Bot</h2>
        <p class="text-xs text-[var(--black-40)] mt-0.5">Máximo 6 activas. Se muestran en el chat de bolbot POS.</p>
      </div>
      <button id="addSuggestion" class="bg-[var(--blue-100)] text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:scale-105 transition-transform">
        <i data-lucide="plus" class="w-3.5 h-3.5"></i> Nueva sugerencia
      </button>
    </div>
    <div class="bg-white rounded-2xl border border-[var(--blue-10)] p-4 mb-4">
      <h3 class="text-sm font-black mb-3">Comportamiento</h3>
      ${settingsError ? '<p class="text-xs text-red-500 mb-2">No se pudo cargar la configuración. Recarga la página.</p>' : ''}
      <div class="space-y-3">
        <label class="flex items-center justify-between gap-3 ${settingsError ? 'opacity-50' : 'cursor-pointer'}">
          <span class="text-sm font-bold">Mostrar sugerencias al abrir el chat</span>
          <input type="checkbox" data-setting="chips_inicio" class="setting-toggle w-4 h-4 accent-[var(--blue-100)]" ${settingsError ? 'disabled' : ''} ${settings.chips_inicio !== 'false' ? 'checked' : ''}>
        </label>
        <label class="flex items-center justify-between gap-3 ${settingsError ? 'opacity-50' : 'cursor-pointer'}">
          <span class="text-sm font-bold">Reaparecer después de cada respuesta</span>
          <input type="checkbox" data-setting="chips_tras_respuesta" class="setting-toggle w-4 h-4 accent-[var(--blue-100)]" ${settingsError ? 'disabled' : ''} ${settings.chips_tras_respuesta !== 'false' ? 'checked' : ''}>
        </label>
        <label class="flex items-center justify-between gap-3 ${settingsError ? 'opacity-50' : ''}">
          <span class="text-sm font-bold">Avisar por inactividad a los <span class="font-normal text-[var(--black-40)]">(0 = no avisar)</span></span>
          <span class="flex items-center gap-1 shrink-0">
            <input type="number" min="0" max="240" data-setting="inactividad_aviso_min" class="setting-number w-16 px-2 py-1 rounded border border-[var(--blue-20)] text-xs text-right" ${settingsError ? 'disabled' : ''} value="${escapeHtml(settings.inactividad_aviso_min ?? '5')}">
            <span class="text-xs text-[var(--black-40)]">min</span>
          </span>
        </label>
        <label class="flex items-center justify-between gap-3 ${settingsError ? 'opacity-50' : ''}">
          <span class="text-sm font-bold">Cerrar conversación inactiva a los</span>
          <span class="flex items-center gap-1 shrink-0">
            <input type="number" min="1" max="1440" data-setting="inactividad_cierre_min" class="setting-number w-16 px-2 py-1 rounded border border-[var(--blue-20)] text-xs text-right" ${settingsError ? 'disabled' : ''} value="${escapeHtml(settings.inactividad_cierre_min ?? '30')}">
            <span class="text-xs text-[var(--black-40)]">min</span>
          </span>
        </label>
      </div>
    </div>
    <div class="space-y-2">
      ${(data || []).map(s => `
        <div class="bg-white rounded-xl border border-[var(--blue-10)] p-3 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span class="text-xs font-black text-[var(--black-40)] w-5 text-center">${escapeHtml(String(s.orden))}</span>
            <p class="font-bold text-sm min-w-0 sm:truncate">${escapeHtml(s.texto)}</p>
            ${s.activo
              ? '<span class="shrink-0 text-[10px] font-black bg-green-50 text-green-600 px-2 py-0.5 rounded-full">Activo</span>'
              : '<span class="shrink-0 text-[10px] font-black bg-[var(--black-10)] text-[var(--black-40)] px-2 py-0.5 rounded-full">Inactivo</span>'
            }
          </div>
          <div class="flex gap-1 shrink-0">
            <button data-id="${s.id}" data-texto="${escapeHtml(s.texto)}" data-orden="${escapeHtml(String(s.orden))}" data-activo="${escapeHtml(String(s.activo))}" class="edit-sug p-1.5 rounded-lg hover:bg-[var(--black-10)] text-[var(--black-60)]" aria-label="Editar sugerencia ${escapeHtml(s.texto)}">
              <i data-lucide="edit-2" class="w-4 h-4"></i>
            </button>
            <button data-id="${s.id}" data-texto="${escapeHtml(s.texto)}" class="del-sug p-1.5 rounded-lg hover:bg-[var(--blue-10)] text-[var(--black-60)] hover:text-[var(--blue-100)]" aria-label="Eliminar sugerencia ${escapeHtml(s.texto)}">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </div>
        </div>
      `).join('') || '<p class="text-[var(--black-40)] text-sm">No hay sugerencias. Crea la primera.</p>'}
    </div>
    <div id="sugForm" class="hidden mt-4 bg-white rounded-2xl border border-[var(--blue-20)] p-4 space-y-2">
      <input type="hidden" id="sugId">
      <input id="sugTexto" placeholder="Texto del chip (max 60 caracteres)" maxlength="60" required
        class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
      <input id="sugOrden" type="number" placeholder="Orden (ej: 1)" required min="0"
        class="w-full px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
      <label class="flex items-center gap-2 cursor-pointer">
        <input id="sugActivo" type="checkbox" checked class="w-4 h-4 accent-[var(--blue-100)]">
        <span class="text-sm font-bold text-[var(--black-100)]">Activo</span>
      </label>
      <p id="sugError" class="hidden text-red-500 text-xs"></p>
      <div class="flex gap-2">
        <button id="cancelSug" class="flex-1 py-2 rounded-xl border border-[var(--blue-20)] text-sm font-bold text-[var(--black-60)]">Cancelar</button>
        <button id="saveSug" class="flex-1 py-2 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold">Guardar</button>
      </div>
    </div>
  `
  lucide.createIcons()

  document.getElementById('addSuggestion').addEventListener('click', () => {
    document.getElementById('sugId').value = ''
    document.getElementById('sugTexto').value = ''
    document.getElementById('sugOrden').value = ''
    document.getElementById('sugActivo').checked = true
    document.getElementById('sugError').classList.add('hidden')
    document.getElementById('sugForm').classList.remove('hidden')
  })

  document.querySelectorAll('.setting-toggle').forEach(t => t.addEventListener('change', async () => {
    const clave = t.dataset.setting
    const valor = t.checked
    const { error } = await saveSetting(clave, valor)
    if (error) {
      t.checked = !valor // revertir el switch al estado anterior
      showToast('Error al guardar: ' + error.message, 'error')
      return
    }
    logActivity('update', 'bot_setting', clave)
    showToast('Configuración guardada')
  }))

  // Settings numéricos (minutos de inactividad). Valida entero según el campo:
  // - inactividad_aviso_min: min ≥ 0 (0 = no avisar, es el único modo de desactivar)
  // - inactividad_cierre_min: min ≥ 1 (0 es destructivo: marcaría TODAS las conversaciones
  //   activas como abandonadas en el próximo barrido porque last_activity_at < now() - 0 min).
  // La asimetría es deliberada. El SQL también guarda el >= 1 como segundo muro.
  document.querySelectorAll('.setting-number').forEach(inp => {
    let prev = inp.value
    inp.addEventListener('change', async () => {
      const n   = parseInt(inp.value, 10)
      const min = inp.dataset.setting === 'inactividad_cierre_min' ? 1 : 0
      const max = parseInt(inp.max, 10)
      if (!Number.isInteger(n) || n < min) {
        inp.value = prev
        showToast(`Debe ser un número entero de minutos (${min} o más)`, 'error')
        return
      }
      // El navegador dispara `change` con lo tipeado aunque supere el max del
      // input, así que el tope hay que hacerlo valer acá: un 99999 en el aviso se
      // guardaría y setTimeout(…, 99999 * 60000) desborda el entero de 32 bits →
      // el aviso saldría casi de inmediato, tras cada mensaje.
      if (Number.isInteger(max) && n > max) {
        inp.value = prev
        showToast(`El máximo es ${max} minutos`, 'error')
        return
      }
      const clave = inp.dataset.setting
      const { error } = await saveSetting(clave, n)
      if (error) {
        inp.value = prev
        showToast('Error al guardar: ' + error.message, 'error')
        return
      }
      inp.value = String(n)
      prev = String(n)
      logActivity('update', 'bot_setting', clave)
      showToast('Configuración guardada')
    })
  })

  document.querySelectorAll('.edit-sug').forEach(b => b.addEventListener('click', () => {
    document.getElementById('sugId').value = b.dataset.id
    document.getElementById('sugTexto').value = b.dataset.texto
    document.getElementById('sugOrden').value = b.dataset.orden
    document.getElementById('sugActivo').checked = b.dataset.activo === 'true'
    document.getElementById('sugError').classList.add('hidden')
    document.getElementById('sugForm').classList.remove('hidden')
  }))

  document.querySelectorAll('.del-sug').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('¿Eliminar esta sugerencia?')) return
    const { error } = await supabase.from('bot_sugerencias').delete().eq('id', b.dataset.id)
    if (error) { showToast('Error al eliminar: ' + error.message, 'error'); return }
    logActivity('delete', 'bot_suggestion', b.dataset.texto)
    renderSuggestionsPanel()
  }))

  document.getElementById('cancelSug').addEventListener('click', () => {
    document.getElementById('sugForm').classList.add('hidden')
  })

  document.getElementById('saveSug').addEventListener('click', async () => {
    const id = document.getElementById('sugId').value
    const texto = document.getElementById('sugTexto').value.trim()
    const orden = parseInt(document.getElementById('sugOrden').value)
    const activo = document.getElementById('sugActivo').checked
    const errorEl = document.getElementById('sugError')

    if (!texto || isNaN(orden)) {
      errorEl.textContent = 'Completa todos los campos requeridos.'
      errorEl.classList.remove('hidden')
      return
    }

    const saveBtn = document.getElementById('saveSug')
    saveBtn.disabled = true
    saveBtn.textContent = 'Guardando...'

    if (activo) {
      const { data: activos } = await supabase
        .from('bot_sugerencias')
        .select('id')
        .eq('activo', true)
      const otrasActivas = (activos || []).filter(s => s.id !== id)
      if (otrasActivas.length >= 6) {
        errorEl.textContent = 'Máximo 6 sugerencias activas. Desactiva una antes de agregar otra.'
        errorEl.classList.remove('hidden')
        saveBtn.disabled = false
        saveBtn.textContent = 'Guardar'
        return
      }
    }

    errorEl.classList.add('hidden')
    const payload = { texto, orden, activo }
    const { error } = id
      ? await supabase.from('bot_sugerencias').update(payload).eq('id', id)
      : await supabase.from('bot_sugerencias').insert(payload)
    if (error) {
      errorEl.textContent = 'Error al guardar: ' + error.message
      errorEl.classList.remove('hidden')
      saveBtn.disabled = false
      saveBtn.textContent = 'Guardar'
      return
    }
    logActivity(id ? 'update' : 'create', 'bot_suggestion', texto)
    document.getElementById('sugForm').classList.add('hidden')
    renderSuggestionsPanel()
  })
}

function actionBadge(action) {
  const map = {
    create: { cls: 'bg-green-100 text-green-800', label: 'Creó' },
    update: { cls: 'bg-blue-100 text-blue-800',   label: 'Modificó' },
    delete: { cls: 'bg-red-100 text-red-700',     label: 'Eliminó' },
    move:   { cls: 'bg-amber-100 text-amber-800', label: 'Movió' },
  }
  const { cls = 'bg-[var(--black-10)] text-[var(--black-60)]', label = action || '—' } = map[action] || {}
  return `<span class="inline-block text-[10px] font-black px-2 py-0.5 rounded-full ${cls}">${escapeHtml(label)}</span>`
}

async function renderActivityLogPanel() {
  const el = document.getElementById('panel-activity')
  el.innerHTML = `<p class="text-[var(--black-40)] text-sm">Cargando...</p>`

  const { data, error } = await supabase
    .from('activity_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200)

  if (error) {
    el.innerHTML = `<p class="text-red-500 text-sm">Error al cargar: ${escapeHtml(error.message)}</p>`
    return
  }

  const rows = data || []
  const types = [...new Set(rows.map(r => r.entity_type).filter(Boolean))].sort()

  el.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
      <div>
        <h2 class="text-lg font-black">Registro de actividad</h2>
        <p class="text-xs text-[var(--black-40)] mt-0.5">Últimas 200 acciones</p>
      </div>
      <select id="activityFilter" class="px-3 py-2 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] bg-white">
        <option value="">Todos los tipos</option>
        ${types.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('')}
      </select>
    </div>
    <div class="bg-white rounded-2xl border border-[var(--blue-20)] overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm" id="activityTable">
          <thead>
            <tr class="border-b border-[var(--blue-10)] text-xs text-[var(--black-40)] font-bold uppercase tracking-wide">
              <th class="text-left px-4 py-3">Fecha</th>
              <th class="text-left px-4 py-3">Usuario</th>
              <th class="text-left px-4 py-3">Acción</th>
              <th class="text-left px-4 py-3">Tipo</th>
              <th class="text-left px-4 py-3">Nombre</th>
              <th class="text-left px-4 py-3">Detalles</th>
            </tr>
          </thead>
          <tbody id="activityBody">
            ${renderActivityRows(rows)}
          </tbody>
        </table>
      </div>
    </div>
  `

  document.getElementById('activityFilter').addEventListener('change', e => {
    const filter = e.target.value
    const filtered = filter ? rows.filter(r => r.entity_type === filter) : rows
    document.getElementById('activityBody').innerHTML = renderActivityRows(filtered)
  })
}

async function renderProfilePanel() {
  const el = document.getElementById('panel-profile')
  el.innerHTML = `<p class="text-[var(--black-40)] text-sm">Cargando...</p>`

  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    el.innerHTML = `<p class="text-red-500 text-sm">No se pudo cargar el perfil.</p>`
    return
  }

  const name = user.user_metadata?.full_name || ''
  const email = user.email || ''

  el.innerHTML = `
    <div class="max-w-lg">
      <h2 class="text-lg font-black mb-6">Mi perfil</h2>

      <div class="bg-white rounded-2xl border border-[var(--blue-20)] p-5 mb-4">
        <h3 class="text-sm font-black text-[var(--black-100)] mb-4">Información personal</h3>
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-[var(--black-60)] mb-1" for="profileName">Nombre</label>
            <input id="profileName" type="text" value="${escapeHtml(name)}" autocomplete="name"
              class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
          </div>
          <div>
            <label class="block text-xs font-bold text-[var(--black-60)] mb-1" for="profileEmail">Correo electrónico</label>
            <input id="profileEmail" type="email" value="${escapeHtml(email)}" autocomplete="email"
              class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
            <p class="text-xs text-amber-600 mt-1 flex items-center gap-1">
              <i data-lucide="triangle-alert" class="w-3 h-3 shrink-0"></i>
              Cambiar el correo enviará un enlace de confirmación al nuevo correo.
            </p>
          </div>
          <p id="profileInfoError" class="hidden text-red-500 text-xs"></p>
          <button id="saveProfileInfo" class="w-full py-2.5 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold mt-1">
            Guardar información
          </button>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-[var(--blue-20)] p-5">
        <h3 class="text-sm font-black text-[var(--black-100)] mb-4">Cambiar contraseña</h3>
        <div class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-[var(--black-60)] mb-1" for="profileNewPassword">Nueva contraseña</label>
            <input id="profileNewPassword" type="password" placeholder="Mínimo 6 caracteres" autocomplete="new-password"
              class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
          </div>
          <div>
            <label class="block text-xs font-bold text-[var(--black-60)] mb-1" for="profileConfirmPassword">Confirmar contraseña</label>
            <input id="profileConfirmPassword" type="password" placeholder="Repite la contraseña" autocomplete="new-password"
              class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)]">
          </div>
          <p id="profilePwError" class="hidden text-red-500 text-xs"></p>
          <button id="saveProfilePassword" class="w-full py-2.5 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold mt-1">
            Cambiar contraseña
          </button>
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-[var(--blue-20)] p-5 mt-4">
        <h3 class="text-sm font-black text-[var(--black-100)] mb-4">Configuración de la app</h3>
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">bolbot POS</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta el chatbot para los estudiantes</p>
            </div>
            <button id="toggleBot" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="true">
              <span id="toggleBotKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Lecciones</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta el módulo de lecciones</p>
            </div>
            <button id="toggleLessons" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="true">
              <span id="toggleLessonsKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Preguntas frecuentes</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta la pestaña de P. frecuentes</p>
            </div>
            <button id="toggleFaq" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="true">
              <span id="toggleFaqKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Glosario</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta el glosario en P. frecuentes</p>
            </div>
            <button id="toggleGlossary" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="true">
              <span id="toggleGlossaryKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Material de apoyo</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta el material de apoyo en P. frecuentes</p>
            </div>
            <button id="toggleResources" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="true">
              <span id="toggleResourcesKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Curso</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta la pestaña Curso (registro, exámenes y certificado)</p>
            </div>
            <button id="toggleCurso" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="false">
              <span id="toggleCursoKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Vacíos del bot</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta la bandeja de vacíos en el menú del admin (apagado por defecto)</p>
            </div>
            <button id="toggleGaps" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="false">
              <span id="toggleGapsKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
          <div class="flex items-center justify-between">
            <div>
              <p class="text-sm font-bold text-[var(--black-100)]">Recorrido guiado</p>
              <p class="text-xs text-[var(--black-60)] mt-0.5">Muestra u oculta la tarjeta del recorrido en el portal (apagado por defecto)</p>
            </div>
            <button id="toggleOnboarding" class="relative w-11 h-6 rounded-full transition-colors duration-200 focus:outline-none" aria-pressed="false">
              <span id="toggleOnboardingKnob" class="absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200"></span>
            </button>
          </div>
        </div>
        <p id="toggleSettingsMsg" class="text-xs mt-3 hidden"></p>
      </div>
    </div>
  `
  lucide.createIcons()

  // ── Load and wire settings toggles ───────────────────────────────────────
  const settingsMsg = document.getElementById('toggleSettingsMsg')

  function applyToggle(btnId, knobId, enabled) {
    const btn = document.getElementById(btnId)
    const knob = document.getElementById(knobId)
    btn.classList.toggle('bg-[var(--success-150)]', enabled)
    btn.classList.toggle('bg-[var(--black-40)]', !enabled)
    knob.style.transform = enabled ? 'translateX(20px)' : 'translateX(0)'
    btn.setAttribute('aria-pressed', String(enabled))
  }

  function showSettingsMsg(text, isError) {
    settingsMsg.className = 'text-xs mt-3 ' + (isError ? 'text-red-500' : 'text-[var(--success-150)]')
    settingsMsg.textContent = text
    setTimeout(() => { settingsMsg.className = 'text-xs mt-3 hidden'; settingsMsg.textContent = '' }, 2500)
  }

  function wireToggle(btnId, knobId, settingKey, labelOn, labelOff, onChange) {
    let enabled = true
    const btn = document.getElementById(btnId)
    btn.addEventListener('click', async () => {
      enabled = !enabled
      applyToggle(btnId, knobId, enabled)
      const { error } = await saveSetting(settingKey, enabled)
      showSettingsMsg(error ? 'Error al guardar.' : (enabled ? labelOn : labelOff), !!error)
      if (!error) onChange?.(enabled)
    })
    return (initialValue) => { enabled = initialValue; applyToggle(btnId, knobId, enabled) }
  }

  const setBot       = wireToggle('toggleBot',       'toggleBotKnob',       'bot_enabled',       'bolbot POS activado.',           'bolbot POS desactivado.')
  const setLessons   = wireToggle('toggleLessons',   'toggleLessonsKnob',   'lessons_enabled',   'Lecciones activadas.',             'Lecciones desactivadas.')
  const setFaq       = wireToggle('toggleFaq',       'toggleFaqKnob',       'faq_enabled',       'P. frecuentes activadas.',         'P. frecuentes desactivadas.')
  const setGlossary  = wireToggle('toggleGlossary',  'toggleGlossaryKnob',  'glossary_enabled',  'Glosario activado.',               'Glosario desactivado.')
  const setResources = wireToggle('toggleResources',  'toggleResourcesKnob', 'resources_enabled', 'Material de apoyo activado.',      'Material de apoyo desactivado.')
  const setCurso     = wireToggle('toggleCurso',      'toggleCursoKnob',     'curso_enabled',     'Curso activado.',                  'Curso desactivado.')
  // Vacíos del bot: el cambio se ve en el sidebar sin recargar. Si se apaga
  // estando dentro del panel, el botón desaparece pero el panel sigue en pantalla
  // hasta que se navegue a otro; no hay nada que romper.
  const setGaps      = wireToggle('toggleGaps',       'toggleGapsKnob',      'gaps_enabled',      'Vacíos del bot activado.',         'Vacíos del bot desactivado.',
    on => { aplicarModuloGaps(on); if (on) refreshGapsBadge() })

  // Recorrido guiado: el toggle apaga la tarjeta del PORTAL, no el admin. Llegó
  // a producción sin interruptor con el merge de sandbox del 2026-10-25 y ahí
  // se vio el agujero: era el único módulo sin uno.
  const setOnboarding = wireToggle('toggleOnboarding', 'toggleOnboardingKnob', 'onboarding_enabled',
    'Recorrido guiado activado.', 'Recorrido guiado desactivado.')

  const settingsMap = await loadSettings()
  setBot(settingsMap.bot_enabled !== 'false')
  setLessons(settingsMap.lessons_enabled !== 'false')
  setFaq(settingsMap.faq_enabled !== 'false')
  setGlossary(settingsMap.glossary_enabled !== 'false')
  setResources(settingsMap.resources_enabled !== 'false')
  // Curso: a diferencia de las demás, arranca APAGADA hasta que se active
  setCurso(settingsMap.curso_enabled === 'true')
  // Vacíos del bot: opt-in, como Curso
  setGaps(settingsMap.gaps_enabled === 'true')
  // Recorrido guiado: opt-in también. Sin la fila, producción no lo ve.
  setOnboarding(settingsMap.onboarding_enabled === 'true')

  document.getElementById('saveProfileInfo').addEventListener('click', async () => {
    const newName = document.getElementById('profileName').value.trim()
    const newEmail = document.getElementById('profileEmail').value.trim()
    const btn = document.getElementById('saveProfileInfo')
    const errorEl = document.getElementById('profileInfoError')
    errorEl.classList.add('hidden')

    if (!newEmail) {
      errorEl.textContent = 'El correo no puede estar vacío.'
      errorEl.classList.remove('hidden')
      return
    }
    if (!document.getElementById('profileEmail').validity.valid) {
      errorEl.textContent = 'Ingresa un correo electrónico válido.'
      errorEl.classList.remove('hidden')
      return
    }

    btn.disabled = true
    btn.textContent = 'Guardando...'

    const updates = {}
    if (newName !== name) updates.data = { full_name: newName }
    if (newEmail !== email) updates.email = newEmail

    if (!Object.keys(updates).length) {
      showToast('No hay cambios que guardar.')
      btn.disabled = false
      btn.textContent = 'Guardar información'
      return
    }

    const { error: err } = await supabase.auth.updateUser(updates)
    if (err) {
      errorEl.textContent = err.message
      errorEl.classList.remove('hidden')
    } else {
      showToast(newEmail !== email
        ? 'Información guardada. Revisa tu nuevo correo para confirmar el cambio.'
        : 'Información guardada correctamente.')
    }
    btn.disabled = false
    btn.textContent = 'Guardar información'
  })

  document.getElementById('saveProfilePassword').addEventListener('click', async () => {
    const pw = document.getElementById('profileNewPassword').value
    const pw2 = document.getElementById('profileConfirmPassword').value
    const errorEl = document.getElementById('profilePwError')
    errorEl.classList.add('hidden')

    if (!pw) {
      errorEl.textContent = 'Ingresa una nueva contraseña.'
      errorEl.classList.remove('hidden')
      return
    }
    if (pw.length < 6) {
      errorEl.textContent = 'La contraseña debe tener al menos 6 caracteres.'
      errorEl.classList.remove('hidden')
      return
    }
    if (pw !== pw2) {
      errorEl.textContent = 'Las contraseñas no coinciden.'
      errorEl.classList.remove('hidden')
      return
    }

    const btn = document.getElementById('saveProfilePassword')
    btn.disabled = true
    btn.textContent = 'Guardando...'

    const { error: err } = await supabase.auth.updateUser({ password: pw })
    if (err) {
      errorEl.textContent = err.message
      errorEl.classList.remove('hidden')
    } else {
      showToast('Contraseña actualizada correctamente.')
      document.getElementById('profileNewPassword').value = ''
      document.getElementById('profileConfirmPassword').value = ''
    }
    btn.disabled = false
    btn.textContent = 'Cambiar contraseña'
  })
}

function renderActivityRows(rows) {
  if (!rows.length) return `<tr><td colspan="6" class="text-center text-[var(--black-40)] py-8 text-sm">Sin resultados.</td></tr>`
  return rows.map(r => {
    const date = new Date(r.created_at)
    const dateStr = date.toLocaleDateString('es-HN', { day: '2-digit', month: '2-digit', year: '2-digit' })
    const timeStr = date.toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })
    const details = r.details && Object.keys(r.details).length
      ? Object.entries(r.details).map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(String(v))}`).join(', ')
      : '—'
    return `
      <tr class="border-b border-[var(--blue-10)] hover:bg-[var(--background-page)] transition-colors">
        <td class="px-4 py-3 text-[var(--black-60)] whitespace-nowrap text-xs">${escapeHtml(dateStr)} ${escapeHtml(timeStr)}</td>
        <td class="px-4 py-3 text-[var(--black-60)] text-xs max-w-[140px] truncate" title="${escapeHtml(r.user_email || '')}">${escapeHtml(r.user_email || '—')}</td>
        <td class="px-4 py-3">${actionBadge(r.action)}</td>
        <td class="px-4 py-3 text-[var(--black-60)] text-xs">${escapeHtml(r.entity_type || '—')}</td>
        <td class="px-4 py-3 text-[var(--black-100)] text-xs max-w-[200px] truncate" title="${escapeHtml(r.entity_name || '')}">${escapeHtml(r.entity_name || '—')}</td>
        <td class="px-4 py-3 text-[var(--black-40)] text-xs max-w-[200px] truncate" title="${escapeHtml(details)}">${escapeHtml(details)}</td>
      </tr>
    `
  }).join('')
}

function setupUploadZone(zone) {
  const urlInput = zone.closest('[data-idx]').querySelector('input[data-field="url"]')
  const progressDiv = zone.querySelector('.upload-progress')
  const progressBar = zone.querySelector('.upload-bar')

  const doUpload = async (file) => {
    progressDiv.classList.remove('hidden')
    progressBar.style.width = '0%'
    try {
      const { url } = await uploadFile(file, pct => { progressBar.style.width = pct + '%' })
      urlInput.value = url
      urlInput.dispatchEvent(new Event('input'))
      renderBlockList()
    } catch (e) {
      showToast(e.message || 'Error al subir archivo', 'error')
      progressDiv.classList.add('hidden')
    }
  }

  zone.addEventListener('dragover', e => {
    e.preventDefault()
    e.stopPropagation()
    zone.classList.add('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
  })
  zone.addEventListener('dragleave', () => {
    zone.classList.remove('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
  })
  zone.addEventListener('drop', e => {
    e.preventDefault()
    e.stopPropagation()
    zone.classList.remove('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
    if (e.dataTransfer.files[0]) doUpload(e.dataTransfer.files[0])
  })

  const pickBtn = zone.querySelector('.pick-file')
  if (pickBtn) {
    pickBtn.addEventListener('click', e => {
      e.stopPropagation()
      const fi = document.createElement('input')
      fi.type = 'file'
      fi.onchange = () => fi.files[0] && doUpload(fi.files[0])
      fi.click()
    })
  }

  const libBtn = zone.querySelector('.pick-library')
  if (libBtn) {
    libBtn.addEventListener('click', e => {
      e.stopPropagation()
      openMediaLibrary(url => {
        urlInput.value = url
        urlInput.dispatchEvent(new Event('input'))
        renderBlockList()
      })
    })
  }

  const clearBtn = zone.querySelector('.clear-upload')
  if (clearBtn) {
    clearBtn.addEventListener('click', e => {
      e.stopPropagation()
      urlInput.value = ''
      urlInput.dispatchEvent(new Event('input'))
      renderBlockList()
    })
  }
}

function fileIcon(type) {
  if (!type) return '<i data-lucide="folder" class="w-8 h-8 text-[var(--black-40)]"></i>'
  if (type.startsWith('image/')) return '<i data-lucide="image" class="w-8 h-8 text-blue-400"></i>'
  if (type === 'application/pdf') return '<i data-lucide="file-text" class="w-8 h-8 text-red-400"></i>'
  if (type.startsWith('video/')) return '<i data-lucide="video" class="w-8 h-8 text-purple-400"></i>'
  if (type.startsWith('audio/')) return '<i data-lucide="music" class="w-8 h-8 text-green-400"></i>'
  return '<i data-lucide="file" class="w-8 h-8 text-[var(--black-40)]"></i>'
}

function formatBytes(bytes) {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function displayName(name) {
  return name.replace(/-\d{13}(\.[^.]+)?$/, (_, ext) => ext || '')
}

function showToast(msg, type = 'success') {
  const t = document.createElement('div')
  t.className = `fixed bottom-4 right-4 z-[100] px-4 py-3 rounded-xl text-sm font-medium shadow-lg text-white ${
    type === 'error' ? 'bg-red-500' : 'bg-emerald-500'
  }`
  t.setAttribute('role', 'status')
  t.setAttribute('aria-live', 'polite')
  document.body.appendChild(t)
  t.textContent = msg
  setTimeout(() => t.remove(), 3000)
}

let _mediaCallback = null
let _selectedUrl = null

async function openMediaLibrary(onSelect) {
  _mediaCallback = onSelect
  _selectedUrl = null

  const modal = document.getElementById('mediaLibraryModal')
  const grid = document.getElementById('mediaGrid')
  const selectBtn = document.getElementById('mediaSelectBtn')
  const search = document.getElementById('mediaSearch')

  modal.classList.remove('hidden')
  modal.classList.add('flex')
  selectBtn.disabled = true
  selectBtn.textContent = '✓ Usar archivo'
  search.value = ''
  grid.innerHTML = '<p class="col-span-4 text-center text-[var(--black-40)] text-sm py-8">Cargando...</p>'

  let files = []
  try {
    // Recursivo: antes se listaba solo la raíz y un archivo dentro de una
    // carpeta no se podía elegir, ni acá ni al reemplazar un enlace roto.
    files = (await listAllFiles()).map(f => ({ name: f.path, size: f.size, type: f.type, url: f.url }))
    renderMediaGrid(files)
    lucide.createIcons()
  } catch {
    grid.innerHTML = '<p class="col-span-4 text-center text-red-400 text-sm py-8">Error al cargar archivos</p>'
  }

  search.oninput = () => {
    const q = search.value.toLowerCase()
    // Filtra por la ruta completa, así se puede buscar por nombre de carpeta.
    renderMediaGrid(files.filter(f => f.name.toLowerCase().includes(q)))
    lucide.createIcons()
  }
}

function renderMediaGrid(files) {
  const grid = document.getElementById('mediaGrid')
  const count = document.getElementById('mediaCount')
  if (!grid) return
  count.textContent = `${files.length} archivos`

  if (!files.length) {
    grid.innerHTML = '<p class="col-span-4 text-center text-[var(--black-40)] text-sm py-8">No hay archivos subidos</p>'
    return
  }

  grid.innerHTML = files.map(f => {
    const thumb = f.type.startsWith('image/')
      ? `<img src="${escapeHtml(f.url)}" alt="" class="w-full h-14 object-cover rounded-lg mb-1" loading="lazy">`
      : `<div class="flex justify-center mb-1">${fileIcon(f.type)}</div>`
    // La carpeta se muestra porque el listado es recursivo: dos archivos con el
    // mismo nombre en carpetas distintas se verían idénticos.
    const carpeta = f.name.includes('/') ? f.name.slice(0, f.name.lastIndexOf('/')) : ''
    return `
    <div class="media-item cursor-pointer border-2 border-transparent rounded-xl p-2 text-center hover:border-[var(--blue-100)] transition-colors"
         data-url="${escapeHtml(f.url)}" data-name="${escapeHtml(f.name)}">
      ${thumb}
      <p class="text-xs text-[var(--black-100)] truncate" title="${escapeHtml(f.name)}">${escapeHtml(displayName(f.name.split('/').pop()))}</p>
      ${carpeta ? `<p class="text-[10px] text-[var(--blue-100)] truncate" title="${escapeHtml(carpeta)}">📁 ${escapeHtml(carpeta)}</p>` : ''}
      <p class="text-xs text-[var(--black-40)]">${formatBytes(f.size)}</p>
    </div>`
  }).join('')

  grid.querySelectorAll('.media-item').forEach(item => {
    item.addEventListener('click', () => {
      grid.querySelectorAll('.media-item').forEach(i => {
        i.classList.remove('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
      })
      item.classList.add('border-[var(--blue-100)]', 'bg-[var(--blue-10)]')
      _selectedUrl = item.dataset.url
      const btn = document.getElementById('mediaSelectBtn')
      btn.disabled = false
      const short = item.dataset.name.length > 20
        ? item.dataset.name.substring(0, 20) + '…'
        : item.dataset.name
      btn.textContent = `✓ Usar ${short}`
    })
  })
}

let _renameCurrentPath = null
let _renameReloadCallback = null

function initRenameModal() {
  if (document.getElementById('renameModal')) return
  const modal = document.createElement('div')
  modal.id = 'renameModal'
  modal.className = 'hidden fixed inset-0 z-[200] bg-black/50 flex items-center justify-center p-4'
  modal.innerHTML = `
    <div class="bg-white rounded-2xl p-5 w-full max-w-sm shadow-xl">
      <h3 class="font-black text-base mb-3">Renombrar archivo</h3>
      <input id="renameInput" type="text" autocomplete="off" aria-label="Nuevo nombre del archivo"
        class="w-full px-3 py-2.5 rounded-xl border border-[var(--blue-20)] text-sm outline-none focus:border-[var(--blue-100)] mb-2">
      <p class="text-xs text-[var(--black-60)] mb-4 flex items-start gap-1.5">
        <i data-lucide="info" class="w-3.5 h-3.5 shrink-0 mt-0.5"></i>
        Las lecciones y materiales que usen este archivo se actualizan solos.
      </p>
      <div class="flex gap-2">
        <button id="cancelRename" class="flex-1 py-2 rounded-xl border border-[var(--blue-20)] text-sm font-bold text-[var(--black-60)] hover:bg-[var(--background-page)]">Cancelar</button>
        <button id="confirmRename" class="flex-1 py-2 rounded-xl bg-[var(--blue-100)] text-white text-sm font-bold">Renombrar</button>
      </div>
    </div>
  `
  document.body.appendChild(modal)
  lucide.createIcons()

  document.getElementById('cancelRename').addEventListener('click', () => {
    modal.classList.add('hidden')
    _renameCurrentPath = null
    _renameReloadCallback = null
  })

  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.classList.add('hidden')
      _renameCurrentPath = null
      _renameReloadCallback = null
    }
  })

  document.getElementById('confirmRename').addEventListener('click', async () => {
    const newName = document.getElementById('renameInput').value.trim()
    if (!newName || !_renameCurrentPath) return
    const btn = document.getElementById('confirmRename')
    btn.disabled = true
    btn.textContent = 'Renombrando...'
    try {
      // ACÁ vivía la puerta 3: se renombraba el objeto en Storage y se
      // descartaba el retorno, así que las lecciones quedaban apuntando a una
      // URL que ya no existía. Misma cascada que handleFileMoveToFolder.
      const { oldUrl, newUrl } = await renameFile(_renameCurrentPath, newName)
      await cascadeUpdateUrl(oldUrl, newUrl)
      modal.classList.add('hidden')
      showToast('Archivo renombrado correctamente')
      logActivity('update', 'image', newName, { from: displayName(_renameCurrentPath.split('/').pop()) })
      if (_renameReloadCallback) await _renameReloadCallback()
    } catch (e) {
      showToast('Error al renombrar: ' + e.message, 'error')
      btn.disabled = false
      btn.textContent = 'Renombrar'
    }
  })

  document.getElementById('renameInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('confirmRename').click()
    if (e.key === 'Escape') modal.classList.add('hidden')
  })
}

// Verifica una URL candidata contra la API de Storage. Tres estados, no dos:
// "desconocido" NO habilita el reemplazo, porque reescribir contenido por una
// lectura dudosa es peor que no reportar nada.
//
// NO se le pregunta al CDN público: sirve objetos ya borrados desde su caché
// (verificado — un HEAD plano devolvió 200 para un archivo eliminado, y el
// mismo endpoint responde 400, no 404, cuando el objeto no está). La API de
// Storage es el mismo origen de verdad que ejecutó el borrado.
async function verificarUrl(url) {
  const ruta = pathFromBucketUrl(url, publicUrlPrefix())
  if (!ruta) return { url, estado: 'desconocido' }
  try {
    const existe = await fileExists(ruta)
    if (existe === null) return { url, estado: 'desconocido' }
    return { url, estado: existe ? 'sana' : 'rota' }
  } catch (_) {
    return { url, estado: 'desconocido' }
  }
}

// Todas las URLs del bucket que menciona una fila, mirando CUALQUIER columna de
// texto y no un campo elegido a mano. Es lo que hace defendible la lista de
// huérfanos: si el escaneo se saltea un campo donde alguien pegó una URL, ese
// archivo aparecería como "no lo usa nadie" y se podría borrar estando en uso.
function urlsDeFila(row, prefijo) {
  const out = []
  for (const valor of Object.values(row || {})) {
    if (typeof valor === 'string') out.push(...extractBucketUrls(valor, prefijo))
  }
  return out
}

// Tablas con texto libre donde puede haber quedado pegada una URL del bucket.
// `titulo` es la columna que se muestra para identificar la fila.
const TABLAS_CON_URLS = [
  { tabla: 'lecciones',             tipo: 'Lección',             titulo: 'titulo' },
  { tabla: 'material_apoyo',        tipo: 'Material de apoyo',   titulo: 'titulo' },
  { tabla: 'preguntas_frecuentes',  tipo: 'Pregunta frecuente',  titulo: 'pregunta' },
  { tabla: 'glosario',              tipo: 'Término del glosario', titulo: 'termino' },
  { tabla: 'bot_sugerencias',       tipo: 'Sugerencia del bot',  titulo: 'texto' },
]

// Devuelve { rotas, noVerificables, huerfanos, usos }. NO escribe nada.
// Si el inventario del bucket o alguna consulta falla, lanza: sin datos
// completos no se puede afirmar ni que algo esté roto ni que nadie lo use.
async function escanearEnlaces() {
  const prefijo = publicUrlPrefix()
  const archivos = await listAllFiles()
  const existentes = new Set(archivos.map(f => f.url))

  const resultados = await Promise.all(
    TABLAS_CON_URLS.map(t => supabase.from(t.tabla).select('*'))
  )
  const fallo = resultados.find(r => r.error)
  if (fallo) throw new Error('No se pudieron leer las referencias: ' + fallo.error.message)

  const usos = new Map()
  const anotar = (url, uso) => {
    if (!usos.has(url)) usos.set(url, [])
    usos.get(url).push(uso)
  }
  resultados.forEach((res, i) => {
    const def = TABLAS_CON_URLS[i]
    for (const row of res.data || []) {
      for (const url of urlsDeFila(row, prefijo)) {
        anotar(url, { tipo: def.tipo, titulo: row[def.titulo] || '(sin título)' })
      }
    }
  })

  const candidatas = diffBrokenUrls([...usos.keys()], [...existentes])
  const rotas = []
  const noVerificables = []
  for (let i = 0; i < candidatas.length; i += 5) {
    const tanda = await Promise.all(candidatas.slice(i, i + 5).map(verificarUrl))
    for (const { url, estado } of tanda) {
      if (estado === 'rota') rotas.push(url)
      else if (estado === 'desconocido') noVerificables.push(url)
    }
  }

  // Huérfanos: están en el bucket y ninguna fila los menciona.
  const huerfanos = archivos.filter(f => !usos.has(f.url))

  return { rotas, noVerificables, huerfanos, usos }
}

// z-40 a propósito: el selector de biblioteca (#mediaLibraryModal) es z-50 y
// tiene que poder dibujarse ENCIMA de este modal cuando se pide un reemplazo.
function initBrokenLinksModal() {
  if (document.getElementById('brokenLinksModal')) return
  const modal = document.createElement('div')
  modal.id = 'brokenLinksModal'
  modal.className = 'hidden fixed inset-0 bg-black/50 flex items-center justify-center p-4'
  // z-index inline y no una clase de Tailwind: el CSS compilado (css/tw.css) no
  // incluye clases que no existían al buildear, y sin z-index este modal
  // quedaría en "auto". 40 lo deja debajo del selector de biblioteca (z-50),
  // que tiene que poder abrirse encima para elegir el reemplazo.
  modal.style.zIndex = '40'
  modal.innerHTML = `
    <div class="bg-white rounded-2xl w-full max-w-lg shadow-xl flex flex-col" style="max-height:80vh">
      <div class="flex items-center gap-3 p-4 border-b border-[var(--blue-10)]">
        <h3 class="font-black text-base flex-1">Revisión de enlaces</h3>
        <button id="closeBrokenLinks" class="text-[var(--black-40)] hover:text-[var(--black-100)] text-lg px-1" aria-label="Cerrar">✕</button>
      </div>
      <div id="brokenLinksBody" class="p-4 overflow-y-auto text-sm"></div>
    </div>
  `
  document.body.appendChild(modal)

  document.getElementById('closeBrokenLinks').addEventListener('click', () => modal.classList.add('hidden'))
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.add('hidden') })
}

async function abrirRevisionEnlaces() {
  initBrokenLinksModal()
  const modal = document.getElementById('brokenLinksModal')
  const body = document.getElementById('brokenLinksBody')
  modal.classList.remove('hidden')
  body.innerHTML = '<p class="text-[var(--black-40)] py-6 text-center">Revisando enlaces...</p>'

  let resultado
  try {
    resultado = await escanearEnlaces()
  } catch (e) {
    // Fail-closed: sin inventario confiable no se afirma que nada esté roto.
    body.innerHTML = `<p class="text-red-500 py-6 text-center">No se pudo revisar: ${escapeHtml(e.message)}</p>`
    return
  }
  renderRevisionEnlaces(resultado)
}

function renderRevisionEnlaces({ rotas, noVerificables, huerfanos, usos }) {
  const body = document.getElementById('brokenLinksBody')
  if (!body) return

  const sinHallazgos = !rotas.length && !noVerificables.length && !huerfanos.length
  if (sinHallazgos) {
    body.innerHTML = '<p class="text-[var(--black-60)] py-6 text-center">✅ Todos los enlaces apuntan a archivos que existen, y no hay archivos sin usar.</p>'
    return
  }

  const listaDeUsos = url => (usos.get(url) || [])
    .map(u => `<li class="text-xs text-[var(--black-60)]">${escapeHtml(u.tipo)}: ${escapeHtml(u.titulo)}</li>`)
    .join('')

  const bloqueRotas = rotas.length ? `
    <p class="font-bold text-red-500 mb-2">${rotas.length} ${rotas.length === 1 ? 'enlace roto' : 'enlaces rotos'}</p>
    <div class="space-y-3 mb-4">
      ${rotas.map(url => `
        <div class="border border-red-200 rounded-xl p-3">
          <p class="font-bold text-xs mb-1">${escapeHtml(displayName(url.split('/').pop()))}</p>
          <p class="text-[10px] text-[var(--black-40)] break-all mb-2">${escapeHtml(url)}</p>
          <ul class="list-disc pl-4 mb-2">${listaDeUsos(url)}</ul>
          <button class="fix-link px-3 py-1.5 rounded-lg bg-[var(--blue-100)] text-white text-xs font-bold" data-url="${escapeHtml(url)}">Reemplazar…</button>
        </div>
      `).join('')}
    </div>` : ''

  const bloqueDudosas = noVerificables.length ? `
    <p class="font-bold text-amber-600 mb-2">${noVerificables.length} sin verificar</p>
    <p class="text-xs text-[var(--black-60)] mb-2">No se pudo confirmar si existen. No se ofrece reemplazo para evitar pisar contenido bueno.</p>
    <div class="space-y-2">
      ${noVerificables.map(url => `
        <div class="border border-amber-200 rounded-xl p-3">
          <p class="font-bold text-xs mb-1">${escapeHtml(displayName(url.split('/').pop()))}</p>
          <ul class="list-disc pl-4">${listaDeUsos(url)}</ul>
        </div>
      `).join('')}
    </div>` : ''

  // Huérfanos: están en el bucket y ninguna fila de la base los menciona. El
  // borrado es uno por uno y con confirmación a propósito — un archivo puede
  // estar linkeado FUERA de la Academia (WhatsApp, otro sitio) y eso el escaneo
  // no lo puede saber, así que no hay "borrar todos".
  const bloqueHuerfanos = huerfanos.length ? `
    <p class="font-bold text-[var(--black-60)] mb-1 mt-2">${huerfanos.length} ${huerfanos.length === 1 ? 'archivo sin usar' : 'archivos sin usar'}</p>
    <p class="text-xs text-[var(--black-60)] mb-2">Ninguna lección, material, pregunta frecuente, término ni sugerencia los menciona <span class="font-bold">dentro de Bold POS AI Soporte</span>. Si compartiste el link por fuera (WhatsApp, otro sitio), borrarlos lo rompe.</p>
    <div class="space-y-2">
      ${huerfanos.map(f => `
        <div class="border border-[var(--blue-10)] rounded-xl p-3 flex items-center gap-2">
          <div class="flex-1 min-w-0">
            <p class="font-bold text-xs truncate" title="${escapeHtml(f.path)}">${escapeHtml(displayName(f.path.split('/').pop()))}</p>
            <p class="text-[10px] text-[var(--black-40)] truncate">${escapeHtml(f.path.includes('/') ? '📁 ' + f.path.slice(0, f.path.lastIndexOf('/')) + ' · ' : '')}${formatBytes(f.size) || '—'}</p>
          </div>
          <button class="drop-orphan px-3 py-1.5 rounded-lg border border-[var(--coral-100)] text-[var(--coral-100)] text-xs font-bold shrink-0"
            data-path="${escapeHtml(f.path)}" data-display="${escapeHtml(displayName(f.path.split('/').pop()))}">Eliminar</button>
        </div>
      `).join('')}
    </div>` : ''

  body.innerHTML = bloqueRotas + bloqueDudosas + bloqueHuerfanos

  body.querySelectorAll('.drop-orphan').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm(`¿Eliminar "${btn.dataset.display}"?\nNadie lo usa dentro de Bold POS AI Soporte.\nEsta acción no se puede deshacer.`)) return
      btn.disabled = true
      btn.textContent = 'Eliminando...'
      try {
        await deleteFile(btn.dataset.path)
        logActivity('delete', 'image', btn.dataset.display, { motivo: 'huérfano' })
        showToast('Archivo eliminado')
        await abrirRevisionEnlaces()
      } catch (e) {
        showToast('Error al eliminar: ' + e.message, 'error')
        btn.disabled = false
        btn.textContent = 'Eliminar'
      }
    })
  })

  // Solo las rotas confirmadas tienen botón: las "sin verificar" no ofrecen
  // reemplazo a propósito (fail-closed).
  body.querySelectorAll('.fix-link').forEach(btn => {
    btn.addEventListener('click', () => {
      const rota = btn.dataset.url
      openMediaLibrary(async nueva => {
        if (!nueva || nueva === rota) return
        btn.disabled = true
        btn.textContent = 'Reemplazando...'
        try {
          await cascadeUpdateUrl(rota, nueva)
          showToast('Enlace reemplazado')
          await abrirRevisionEnlaces()
        } catch (e) {
          showToast('Error al reemplazar: ' + e.message, 'error')
          btn.disabled = false
          btn.textContent = 'Reemplazar…'
        }
      })
    })
  })
}

function openRenameModal(path, currentDisplayName) {
  const input = document.getElementById('renameInput')
  if (!input) return
  _renameCurrentPath = path
  _renameReloadCallback = async () => {
    renderMaterialPanel()
  }
  const confirmBtn = document.getElementById('confirmRename')
  if (!confirmBtn) return
  input.value = currentDisplayName
  confirmBtn.disabled = false
  confirmBtn.textContent = 'Renombrar'
  document.getElementById('renameModal').classList.remove('hidden')
  setTimeout(() => input.select(), 50)
}

function initFilePreviewModal() {
  if (document.getElementById('filePreviewModal')) return
  const modal = document.createElement('div')
  modal.id = 'filePreviewModal'
  modal.className = 'hidden fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-4'
  modal.innerHTML = `
    <button id="closeFilePreview" class="absolute top-4 right-4 text-white/70 hover:text-white p-2 rounded-lg hover:bg-white/10 transition-colors" aria-label="Cerrar vista previa">
      <i data-lucide="x" class="w-6 h-6"></i>
    </button>
    <div id="filePreviewContent" class="max-w-4xl w-full max-h-[85vh] flex items-center justify-center"></div>
    <p id="filePreviewName" class="absolute bottom-4 left-0 right-0 text-center text-white/60 text-sm px-4 truncate"></p>
  `
  document.body.appendChild(modal)
  lucide.createIcons()

  document.getElementById('closeFilePreview').addEventListener('click', () => {
    modal.classList.add('hidden')
    document.getElementById('filePreviewContent').innerHTML = ''
  })

  modal.addEventListener('click', e => {
    if (e.target === modal) {
      modal.classList.add('hidden')
      document.getElementById('filePreviewContent').innerHTML = ''
    }
  })

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      modal.classList.add('hidden')
      document.getElementById('filePreviewContent').innerHTML = ''
    }
  })
}

function openFilePreview(url, type, name) {
  const modal = document.getElementById('filePreviewModal')
  const content = document.getElementById('filePreviewContent')
  const nameEl = document.getElementById('filePreviewName')
  const safeType = /^[a-zA-Z0-9][a-zA-Z0-9!#$&\-^_]*\/[a-zA-Z0-9][a-zA-Z0-9!#$&\-^_.+]*$/.test(type) ? type : ''

  if (safeType.startsWith('image/')) {
    content.innerHTML = `<img src="${escapeHtml(url)}" alt="${escapeHtml(displayName(name))}" class="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl">`
  } else if (safeType.startsWith('video/')) {
    content.innerHTML = `<video src="${escapeHtml(url)}" controls class="max-w-full max-h-[80vh] rounded-lg shadow-2xl" style="max-width:800px"></video>`
  } else {
    content.innerHTML = `
      <div class="text-center text-white/80">
        <div class="flex justify-center mb-4 opacity-50">${fileIcon(safeType).replace(/class="([^"]+)"/g, 'class="$1" style="color:white;width:64px;height:64px"')}</div>
        <p class="mb-4 text-lg font-medium">${escapeHtml(displayName(name))}</p>
        <a href="${escapeHtml(url)}" target="_blank" rel="noopener" class="inline-flex items-center gap-2 px-4 py-2 bg-white/20 rounded-xl text-white hover:bg-white/30 transition-colors text-sm font-bold">
          <i data-lucide="external-link" class="w-4 h-4"></i> Abrir en nueva pestaña
        </a>
      </div>`
    lucide.createIcons()
  }

  nameEl.textContent = displayName(name)
  modal.classList.remove('hidden')
}

function initMediaLibraryModal() {
  document.getElementById('mediaSelectBtn').addEventListener('click', () => {
    if (_selectedUrl && _mediaCallback) _mediaCallback(_selectedUrl)
    document.getElementById('mediaLibraryModal').classList.add('hidden')
    document.getElementById('mediaLibraryModal').classList.remove('flex')
  })
  document.getElementById('mediaCancelBtn').addEventListener('click', () => {
    document.getElementById('mediaLibraryModal').classList.add('hidden')
    document.getElementById('mediaLibraryModal').classList.remove('flex')
  })
  document.getElementById('mediaLibraryModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) {
      e.currentTarget.classList.add('hidden')
      e.currentTarget.classList.remove('flex')
    }
  })
}

function initPasteHandler() {
  document.addEventListener('paste', async e => {
    const modal = document.getElementById('lessonFormModal')
    if (!modal || modal.classList.contains('hidden')) return

    const imgItem = Array.from(e.clipboardData?.items || []).find(it => it.type.startsWith('image/'))
    if (!imgItem) return
    e.preventDefault()

    const file = imgItem.getAsFile()
    if (!file) return

    showToast('Subiendo imagen...')
    try {
      const { url } = await uploadFile(file)
      currentBlocks.push({ type: 'image', url, caption: '' })
      renderBlockList()
      showToast('✓ Imagen pegada')
    } catch (err) {
      showToast('Error al subir: ' + err.message)
    }
  })
}

window.renderMaterialPanel = renderMaterialPanel

init()
