import {createEditor} from './editor.js'
import {createTerminal} from './terminal.js'
import {createDiagram} from './diagram.js'

import {$, el, icon, link, prose, coach, rowCount, rowsTable, columnName, example, record, renderAttempts, feedback, markOutput} from './practice.js'

const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem('sqlws.' + k)) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem('sqlws.' + k, JSON.stringify(v)) } catch {} },
}
const state = {sets: [], set: null, q: null, level: store.get('level', 'all'), saved: '', schema: new Map(), timer: null, loading: false, running: false}

async function api(method, path, data) {
  const res = await fetch(path, {method, headers: data ? {'Content-Type': 'application/json'} : {}, body: data ? JSON.stringify(data) : undefined})
  const json = await res.json().catch(() => ({error: 'The server did not answer. Is it still running?'}))
  if (!res.ok) throw new Error(json.error || res.statusText)
  return json
}
const qs = (extra = {}) => new URLSearchParams({set: state.set.id, ...extra}).toString()


const layout = document.querySelector('.layout')
const lesson = document.querySelector('.lesson')
const work = document.querySelector('.work')
const drawer = matchMedia('(max-width: 949px)')
const mobile = matchMedia('(max-width: 740px)')
const dataset = () => Number($('dataset').value)
const exam = () => Boolean(state.round)
const query = path => api('GET', '/api/' + path + '?' + qs({id: state.q.id, dataset: dataset()}))
const output = (...parts) => { $('output').replaceChildren(...parts); $('output').scrollTop = 0 }
const notice = message => el('p', {className: 'empty'}, message)
const trouble = message => el('p', {className: 'status fail'}, icon('exclamation-circle'), message)
const resetCoach = coach({get: query, runExample: sql => execute('solution', sql)})

function setTheme(name) {
  document.documentElement.dataset.theme = name
  const dark = name === 'dark'
  $('theme').setAttribute('aria-label', dark ? 'Light mode' : 'Dark mode')
  $('theme').replaceChildren(icon(dark ? 'sun-fill' : 'moon-stars-fill'))
}
setTheme(document.documentElement.dataset.theme)
$('theme').onclick = () => {
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
  try { localStorage.setItem('sqlws.theme', document.documentElement.dataset.theme) } catch {}
}
$('help').onclick = () => $('keys').showModal()
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.onclick = e => { if (e.target === dialog) dialog.close() }
}

const editor = createEditor($('editor'), {
  onChange: value => {
    setSaved(value === state.saved ? 'All changes saved' : 'Editing…')
    $('feedback').hidden = true
    clearTimeout(saveTimer)
    saveTimer = setTimeout(save, 700)
  },
  onRun: () => execute('run'), onMark: () => execute('mark'), onSave: () => save(),
})
const terminal = createTerminal($('terminal'), {
  current: () => state.q,
  byFile: file => state.set?.questions.find(q => q.file === file),
  open: id => open(id), save, refresh, inExam: exam, switchDataset,
  sql: (sql, dataset) => api('POST', '/api/run', {set: state.set.id, sql, dataset}),
  lab: args => api('POST', '/api/lab', {set: state.set.id, args}),
})
const preview = {onPreview: name => { showTab('terminal'); terminal.preview(name) }}
const diagram = createDiagram($('erd'), preview)
const qdiagram = createDiagram($('qerd'), preview)
diagram.setStatus($('erd-status'))

// Pane controls
function slides(on) {
  layout.classList.toggle('slides', on)
  $('slides').setAttribute('aria-expanded', String(on))
  $('slides').setAttribute('aria-label', on ? 'Hide slides' : 'Show slides')
  if (on) $('list').querySelector('[aria-current]')?.scrollIntoView({block: 'nearest'})
}
function responsive() {
  slides(!drawer.matches && store.get('slides', true))
  if (mobile.matches) zoom('')
}
$('slides').onclick = () => {
  const on = !layout.classList.contains('slides')
  slides(on)
  if (!drawer.matches) store.set('slides', on)
}
$('shade').onclick = () => slides(false)
drawer.onchange = mobile.onchange = responsive
responsive()

function zoom(which) {
  layout.classList.toggle('wide', which === 'editor')
  $('panel').classList.toggle('big', which === 'panel')
  for (const [id, mode, title] of [['expand', 'panel', 'Full view'], ['editor-zoom', 'editor', 'Expand editor']]) {
    const active = which === mode
    $(id).replaceChildren(icon(active ? 'arrows-angle-contract' : 'arrows-fullscreen'))
    $(id).title = active ? 'Exit full view (Esc)' : title
    $(id).setAttribute('aria-label', $(id).title)
  }
}
$('expand').onclick = () => zoom($('panel').classList.contains('big') ? '' : 'panel')
$('editor-zoom').onclick = () => zoom(layout.classList.contains('wide') ? '' : 'editor')
$('open-erd').onclick = () => { zoom('panel'); showTab('tables') }
function showTab(name) {
  for (const tab of document.querySelectorAll('.tabs button')) {
    const on = tab.dataset.tab === name
    tab.setAttribute('aria-selected', String(on))
    $(tab.getAttribute('aria-controls')).hidden = !on
  }
  if (name === 'terminal') terminal.focus()
  if (name === 'tables') drawDiagram()
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab))
$('shell').onclick = () => showTab('terminal')
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return
  if (e.key === 'Escape') {
    zoom('')
    if (drawer.matches) slides(false)
  }
  if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); $('theme').click() }
  if (e.ctrlKey && e.key === '`') {
    e.preventDefault()
    if ($('terminal').hidden) showTab('terminal')
    else { showTab('output'); editor.focus() }
  }
})

function resize(id, pane, prop, horizontal) {
  const handle = $(id)
  const dimension = horizontal ? 'width' : 'height'
  const set = value => {
    const available = horizontal ? lesson.clientWidth + work.clientWidth : work.clientHeight
    const size = Math.round(Math.min(available - (horizontal ? 416 : 180), Math.max(horizontal ? 296 : 142, value)))
    layout.style.setProperty('--' + prop, size + 'px')
    store.set(prop, size)
  }
  if (store.get(prop)) layout.style.setProperty('--' + prop, store.get(prop) + 'px')
  handle.onpointerdown = e => {
    handle.setPointerCapture(e.pointerId)
    const rect = pane.getBoundingClientRect()
    handle.onpointermove = event => set(horizontal ? event.clientX - rect.left : rect.bottom - event.clientY)
    handle.onlostpointercapture = () => { handle.onpointermove = null }
  }
  handle.onkeydown = e => {
    const keys = horizontal ? ['ArrowLeft', 'ArrowRight'] : ['ArrowDown', 'ArrowUp']
    if (!keys.includes(e.key)) return
    e.preventDefault()
    set(pane.getBoundingClientRect()[dimension] + (e.key === keys[0] ? -20 : 20))
  }
}
resize('width-handle', lesson, 'description', true)
resize('splitter', $('panel'), 'panel', false)

// Save the old answer before switching, even if the previous autosave is still in flight.
let saveTimer, saving
function setSaved(text, error = false) {
  $('saved').textContent = $('saved').title = text
  $('saved').className = error ? 'fail' : text === 'Editing…' ? 'editing' : 'saved'
}
async function save() {
  clearTimeout(saveTimer)
  if (saving) { await saving; return save() }
  if (!state.q || editor.value === state.saved) return true
  const body = editor.value, q = state.q
  saving = api('PUT', '/api/answer-file?' + qs({id: q.id}), {body})
    .then(r => {
      state.saved = body
      setSaved(editor.value === body ? 'All changes saved' : 'Editing…')
      if (q.written !== r.written) { q.written = r.written; renderList() }
      return true
    }).catch(e => { setSaved('Save failed. ' + e.message, true); return false })
    .finally(() => { saving = null })
  return saving
}

window.addEventListener('focus', async () => {
  if (!state.q || state.loading || saving || editor.value !== state.saved) return
  const q = state.q, saved = state.saved
  const {body} = await query('answer-file').catch(() => ({}))
  if (state.q === q && !state.loading && !saving && body !== undefined && body !== saved && editor.value === saved && saved === state.saved) {
    state.saved = body; editor.value = body; setSaved('Reloaded from disk')
    $('feedback').hidden = true
    refresh()
  }
})
window.addEventListener('beforeunload', () => {
  if (state.q && editor.value !== state.saved) {
    fetch('/api/answer-file?' + qs({id: state.q.id}), {method: 'PUT', keepalive: true, headers: {'Content-Type': 'application/json'}, body: JSON.stringify({body: editor.value})})
  }
})

// Practice sets, slides and timed rounds
async function loadSets() {
  state.sets = await api('GET', '/api/sets')
  const last = new URLSearchParams(location.search).get('set') || store.get('set', 'fluency')
  await useSet(state.sets.find(s => s.id === last) ?? state.sets[0])
}
async function refresh() {
  const fresh = await api('GET', '/api/sets').catch(() => null)
  for (const s of state.sets) {
    const set = fresh?.find(x => x.id === s.id)
    if (set) for (const q of s.questions) Object.assign(q, set.questions.find(x => x.id === q.id))
  }
  renderList()
}
$('lessons').onclick = $('library').onclick = $('choose-lesson').onclick = () => {
  $('set-options').replaceChildren(...state.sets.map(s => {
    const n = s.questions.filter(q => q.id && q.passed).length
    const button = el('button', {className: s === state.set ? 'chosen' : ''},
      icon(s === state.set ? 'check-circle-fill' : 'journal-code'), s.name, el('span', {className: 'grow'}),
      el('span', {className: 'muted'}, n + '/' + (s.questions.length - 1)))
    button.onclick = () => { $('sets').close(); useSet(s) }
    return button
  }))
  $('sets').showModal()
}
function useSet(set) {
  const saved = store.get('exam')
  const round = saved?.set === set.id && set.rounds?.[saved.round] ? saved.round : ''
  const id = store.get('open', {})[set.id] ?? 1
  return open(id, set, round)
}
function configure(set, round) {
  const available = Object.keys(set.rounds ?? {})
  $('round').replaceChildren(new Option('Free practice', ''),
    ...available.map(r => new Option('Exam round ' + r + ' · 75 min', r)))
  $('round').value = round
  $('round').parentElement.hidden = !available.length
  if (!set.levels.includes(state.level)) state.level = 'all'
  $('levels').replaceChildren(new Option('All levels', 'all'),
    ...set.levels.map(v => new Option(v[0].toUpperCase() + v.slice(1), v)))
  $('levels').value = state.level
  $('filter').hidden = round || !set.levels.length
  $('set-name').textContent = round ? 'Exam round ' + round : set.name.replace(/ · \d+ questions$/, '')
  startClock()
}
function startClock() {
  clearInterval(state.timer)
  const round = store.get('exam')
  $('clock').hidden = !exam()
  if (!exam()) return
  const tick = () => {
    const left = round.start + 75 * 60000 - Date.now()
    const s = Math.abs(Math.round(left / 1000))
    $('clock').textContent = (left < 0 ? 'Over by ' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
    $('clock').classList.toggle('over', left < 0)
  }
  tick(); state.timer = setInterval(tick, 1000)
}
$('round').onchange = async () => {
  const set = state.set, round = $('round').value
  $('round').value = state.round
  await open(round ? set.rounds[round][0] : state.q.id, set, round, true)
}
$('levels').onchange = async () => {
  const level = $('levels').value
  const q = state.q.level === level || level === 'all' ? state.q : state.set.questions.find(q => q.level === level)
  const prev = state.level
  state.level = level
  if (q !== state.q && !await open(q.id)) state.level = prev
  $('levels').value = state.level
  store.set('level', state.level)
  renderList()
}
function visibleQuestions() {
  const set = state.set, ids = set.rounds?.[state.round]
  return set.questions.filter(q => ids ? ids.includes(q.id) : !q.id || state.level === 'all' || q.level === state.level)
}
function renderList() {
  if (!state.set) return
  const visible = visibleQuestions()
  const graded = visible.filter(q => q.id)
  const idx = graded.indexOf(state.q)
  $('prev').disabled = idx <= 0
  $('next').disabled = idx >= graded.length - 1
  $('prev').onclick = () => open(graded[idx - 1].id)
  $('next').onclick = () => open(graded[idx + 1].id)
  const items = []
  let last
  for (const q of visible) {
    const group = !q.id || exam() ? '' : q.level ?? (q.file.startsWith('warmups/') ? 'Warm-ups' : q.file === 'final.sql' ? 'Final' : 'Practice')
    if (group && group !== last && state.level === 'all') items.push(el('li', {className: 'group'}, group))
    last = group
    const status = q.passed ? 'Passed' : q.last === 'fail' ? 'Retry' : q.written ? 'Written' : ''
    const indicator = {Passed: 'check-lg', Retry: 'arrow-repeat', Written: 'pencil'}[status]
    const name = (q.id ? String(q.id).padStart(2, '0') + '. ' : '') + q.title
    const button = el('button', {type: 'button', className: status.toLowerCase(), title: q.question},
      icon(q.id ? 'code' : 'terminal'), el('span', {}, name), indicator ? icon(indicator) : null)
    button.setAttribute('aria-label', name + (status ? ', ' + status : ''))
    if (state.q === q) button.setAttribute('aria-current', 'step')
    button.onclick = () => open(q.id)
    items.push(el('li', {}, button))
  }
  $('list').replaceChildren(...items)
  const count = graded.filter(q => q.passed).length
  $('progress').max = graded.length
  $('progress').value = count
  $('score').textContent = count + ' / ' + graded.length + ' passed'
}
function historyView(on) {
  $('challenge').setAttribute('aria-pressed', String(!on))
  $('submissions').setAttribute('aria-pressed', String(on))
  $('lesson-content').hidden = on
  $('history').hidden = !on
  if (on) renderAttempts(state.set, state.q)
  lesson.scrollTop = 0
  if (drawer.matches) slides(false)
  if (mobile.matches) lesson.scrollIntoView({block: 'start'})
}
$('challenge').onclick = () => { zoom(''); historyView(false) }
$('submissions').onclick = () => { zoom(''); historyView(true) }

async function open(id, set = state.set, round = state.round, newRound = false) {
  if (state.loading) return false
  const ids = set.rounds?.[round]
  if (ids && !ids.includes(id)) id = ids[0]
  const q = set.questions.find(q => q.id === id) ?? set.questions[1]
  state.loading = true
  editor.readOnly(true)
  controls()
  try {
    if (!await save()) throw new Error('Your changes could not be saved. The current question is still open.')
    const file = await api('GET', '/api/answer-file?' + new URLSearchParams({set: set.id, id: q.id}))
    if (newRound) store.set('exam', round ? {set: set.id, round, start: Date.now()} : null)
    if (newRound || set !== state.set) terminal.clear()
    if (!round && q.level && q.level !== state.level) state.level = 'all'
    Object.assign(state, {set, q, round, saved: file.body})
    configure(set, round)
    store.set('set', set.id)
    if (location.search) history.replaceState(null, '', '?set=' + set.id)
    store.set('level', state.level)
    store.set('open', {...store.get('open', {}), [set.id]: q.id})
    editor.value = file.body
    setSaved('All changes saved')
    $('file').textContent = q.file.split('/').at(-1)
    $('filepath').textContent = $('file').title = set.dir + '/' + q.file
    $('crumb').textContent = $('title').textContent = q.title
    document.title = q.title + ' · SQL Workspace'
    $('question').replaceChildren(...prose(q.question))
    $('exam-note').hidden = !exam()
    $('feedback').hidden = true
    resetCoach(q.id && !exam())
    zoom('')
    historyView(false)
    showTab('output')
    emptyOutput()
    renderList()
    $('list').querySelector('[aria-current]')?.scrollIntoView({block: 'nearest'})
    renderData()
    if (!mobile.matches) editor.focus()
    return true
  } catch (e) {
    showTab('output')
    output(trouble(e.message))
    return false
  } finally {
    state.loading = false
    editor.readOnly(false)
    controls()
  }
}

// Dataset changes are shared by the question, expected result, editor, diagram and prompt.
function switchDataset(index) {
  $('dataset').value = $('erd-dataset').value = String(index)
  terminal.setDataset(index)
  if (!state.set) return
  renderData()
  emptyOutput()
}
$('dataset').onchange = () => switchDataset(dataset())
$('erd-dataset').onchange = () => switchDataset(Number($('erd-dataset').value))
$('erd-all').onchange = () => diagram.toggleAll($('erd-all').checked)

function schema() {
  const key = state.set.id + ':' + dataset()
  if (!state.schema.has(key)) {
    const request = api('GET', '/api/schema?' + qs({dataset: dataset()}))
      .catch(e => { state.schema.delete(key); throw e })
    state.schema.set(key, request)
  }
  return state.schema.get(key)
}
async function drawDiagram() {
  if ($('tables-tab').hidden || !state.set) return
  const set = state.set, index = dataset()
  $('erd').replaceChildren(notice('Loading tables…'))
  try {
    const all = await schema()
    if (set !== state.set || index !== dataset() || $('tables-tab').hidden) return
    diagram.render(all, {showAll: $('erd-all').checked})
  } catch (e) { $('erd').replaceChildren(trouble(e.message)) }
}
let dataVersion = 0
async function renderData() {
  const token = ++dataVersion, q = state.q
  document.querySelectorAll('.dataset-label').forEach(n => n.textContent = 'Dataset ' + 'AB'[dataset()])
  $('expected-section').hidden = !q.id || exam()
  $('expected').replaceChildren()
  if (!$('expected-section').hidden) {
    $('expected').append(notice('Loading result…'))
    query('expected').then(r => {
      if (token === dataVersion) $('expected').replaceChildren(...(r.error ? [trouble(r.error.message)] : example(r)))
    }).catch(e => { if (token === dataVersion) $('expected').replaceChildren(trouble(e.message)) })
  }
  $('tables').replaceChildren(notice('Loading tables…'))
  $('relationships').hidden = true
  $('tables-title').textContent = q.uses.length === 1 ? 'Source table' : 'Source tables'
  drawDiagram()
  try {
    const all = await schema()
    if (token !== dataVersion) return
    const used = q.uses.map(name => all.find(t => t.table === name)).filter(Boolean)
    $('tables').replaceChildren(...(used.length ? used : all).map(dataTable))
    $('relationships').hidden = false
    const render = () => {
      if ($('relationships').open) qdiagram.render(all, {compact: true, focus: new Set(q.uses)})
    }
    $('relationships').ontoggle = render
    render()
  } catch (e) {
    if (token === dataVersion) $('tables').replaceChildren(trouble(e.message), link('Retry', renderData))
  }
}

const FEW = 5
// A column's key group: a link and the key it points to share one group, so equal values match.
const groupOf = (t, c) => c.fk ? c.fk.table + '.' + c.fk.column : c.pk ? t.table + '.' + c.column : null

function dataTable(t) {
  const rows = t.rows ?? [], many = rows.length > FEW
  const head = el('div', {className: 'dt-head'},
    el('button', {type: 'button', className: 'dt-name', title: 'Show ' + t.table + ' in the terminal'}, icon('table'), t.table),
    el('span', {className: 'muted', textContent: (t.view ? 'view · ' : '') + t.count + ' rows'}))
  head.firstChild.addEventListener('click', () => preview.onPreview(t.table))
  const numeric = t.columns.map((_, i) => rows.length > 0 && rows.every(r => r[i] === null || typeof r[i] === 'number' || /^-?\d+(\.\d+)?$/.test(r[i])))
  const body = el('tbody')
  const fill = n => body.replaceChildren(...rows.slice(0, n).map(r => el('tr', {}, ...r.map((v, i) => {
    const g = groupOf(t, t.columns[i])
    const td = el('td', {className: numeric[i] ? 'num' : ''}, v === null ? el('span', {className: 'null', textContent: 'NULL'}) : String(v))
    if (g && v !== null) { td.dataset.group = g; td.dataset.value = String(v); td.classList.add('key') }
    return td
  }))))
  fill(FEW)
  const table = el('table', {className: 'rows dt'},
    el('thead', {}, el('tr', {}, ...t.columns.map((c, i) => el('th', {
      className: [c.pk ? 'pk' : '', c.fk ? 'fk' : '', numeric[i] ? 'num' : ''].join(' ').trim(),
      title: c.type + (c.pk ? ' · primary key' : '') + (c.fk ? ' · links to ' + c.fk.table + '.' + c.fk.column : ''),
    }, ...columnName(c.column))))),
    body)
  const parts = [head, el('div', {className: 'dt-scroll'}, table)]
  if (many) {
    const more = el('button', {type: 'button', className: 'link dt-more', textContent: 'Show all ' + t.count + ' rows'})
    more.addEventListener('click', () => {
      const open = more.dataset.open !== '1'
      fill(open ? rows.length : FEW)
      more.dataset.open = open ? '1' : ''
      more.textContent = open ? 'Show fewer rows' : 'Show all ' + t.count + ' rows'
    })
    parts.push(more)
  }
  return el('section', {className: 'dt-block'}, ...parts)
}

// Hovering a key value lights up the same value in every linked column shown.
$('tables').addEventListener('mouseover', ev => {
  const td = ev.target.closest('td.key')
  for (const c of $('tables').querySelectorAll('td.hit')) c.classList.remove('hit')
  if (!td) return
  for (const c of $('tables').querySelectorAll('td.key')) {
    if (c.dataset.group === td.dataset.group && c.dataset.value === td.dataset.value) c.classList.add('hit')
  }
})
$('tables').addEventListener('mouseleave', () => {
  for (const c of $('tables').querySelectorAll('td.hit')) c.classList.remove('hit')
})

// Run a selection, the whole answer, or an example. Only Mark records an attempt.
function controls() {
  const disabled = !state.q || state.running || state.loading
  $('run').disabled = disabled
  $('mark').disabled = disabled || !state.q.id
  $('round').disabled = $('dataset').disabled = $('erd-dataset').disabled = disabled
  $('levels').disabled = state.loading
  $('submissions').disabled = state.loading || !state.q?.id || exam()
}
function emptyOutput() {
  const hotkey = (keys, text) => el('div', {}, el('kbd', {}, keys), text)
  output(el('div', {className: 'empty-output'},
    hotkey('Ctrl + Enter', 'Run on dataset ' + 'AB'[dataset()]),
    state.q.id ? hotkey('Ctrl + Shift + Enter', 'Mark on both datasets') : notice('Playground queries are ungraded.')))
}
async function execute(mode, reference) {
  const q = state.q, set = state.set, grading = mode === 'mark', sample = mode === 'solution'
  if (!q || state.loading || state.running || (grading && !q.id) || (sample && exam())) return
  const part = mode === 'run' && editor.selected().trim()
  const sql = sample ? reference : part ? editor.selected() : editor.value
  const offset = part ? editor.selectionOffset() : 0
  const original = editor.value, index = dataset()
  state.running = true
  controls()
  editor.clearError()
  showTab('output')
  if (grading && !$('history').hidden) historyView(false)
  output(notice(grading ? 'Checking both datasets…' : 'Running query…'))
  try {
    if (!sample) await save()
    const r = await api('POST', grading ? '/api/mark' : '/api/run', {set: set.id, id: q.id, sql, dataset: index})
    if (grading && !r.blank) {
      q.last = r.passed ? 'pass' : 'fail'
      q.passed ||= r.passed
      record(set, q, sql, r)
      renderList()
    }
    if (state.q !== q || dataset() !== index) return
    if (grading && editor.value === original) feedback(r, $('next').disabled ? null : () => $('next').click())
    if (r.error) {
      const at = !sample && editor.value === original && editor.markError(r.error.position, offset)
      output(trouble('SQL error' + (at ? ' on line ' + at.line + ', column ' + at.col : '')),
        el('pre', {className: 'err'}, r.error.message + (r.error.hint ? '\n' + r.error.hint : '')))
    } else if (grading) output(...markOutput(r))
    else output(el('p', {className: 'sub'}, sample ? 'Solution · ' : part ? 'Selection · ' : '',
      'Dataset ' + 'AB'[index] + ' · ' + rowCount(r.rows.length) + ' · ' + r.ms + ' ms' +
      (r.rows.length > 500 ? ' · first 500 shown' : '')), rowsTable(r))
  } catch (e) {
    if (state.q === q) output(trouble(e.message))
  } finally { state.running = false; controls() }
}
$('run').onclick = () => execute('run')
$('mark').onclick = () => execute('mark')
loadSets().catch(e => output(trouble('Could not load the practice sets. ' + e.message)))
