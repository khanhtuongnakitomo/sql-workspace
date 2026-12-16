// Loads the practice sets and grades answers exactly like ../sql-lab.mjs:
// one read-only query, compared on dataset A and then dataset B.
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
import {isDeepStrictEqual as equal} from 'node:util'
import {Worker} from 'node:worker_threads'

export const practice = fileURLToPath(new URL('..', import.meta.url))
const read = path => readFileSync(resolve(practice, path), 'utf8')

const cafe = {seed: ['cafe.sql'], variant: ['cafe-b.sql']}
const DEFS = [
  {id: 'fluency', name: 'Mixed SQL · 40 questions', dir: 'fluency',
    seed: ['cafe.sql', 'fluency/shop.sql'], variant: ['cafe-b.sql', 'fluency/shop-b.sql'],
    rounds: {A: [2, 5, 13, 15, 21, 27, 38], B: [4, 10, 14, 17, 22, 29, 40], C: [1, 8, 12, 20, 24, 30, 35]}},
  {id: 'cinema', name: 'Cinema SQL · 60 questions', dir: 'cinema',
    seed: ['cinema/cinema.sql'], variant: ['cinema/cinema-b.sql'],
    rounds: {A: [3, 11, 16, 22, 33, 37, 46], B: [5, 10, 19, 26, 35, 41, 53], C: [7, 13, 23, 28, 38, 44, 58]}},
  {id: 'lecture07', name: 'Lecture 7 · Simple queries', dir: 'lecture07', inline: true},
  {id: 'lecture08', name: 'Lecture 8 · Joins', dir: 'lecture08', ...cafe},
  {id: 'lecture09', name: 'Lecture 9 · Subqueries', dir: 'lecture09', ...cafe},
  {id: 'lecture10', name: 'Lecture 10 · Correlated subqueries', dir: 'lecture10', ...cafe},
]

function datasets(def) {
  if (def.inline) {
    // Lecture 7 keeps its tables inside lab.mjs as template strings.
    const lab = read(def.dir + '/lab.mjs')
    const grab = name => lab.match(new RegExp('const ' + name + ' = `([\\s\\S]*?)`'))?.[1] ?? ''
    return {seed: grab('seed'), variant: grab('variant')}
  }
  return {seed: def.seed.map(read).join('\n'), variant: def.variant.map(read).join('\n')}
}

export const SETS = DEFS.filter(d => existsSync(resolve(practice, d.dir, 'exercises.json'))).map(def => {
  const clues = JSON.parse(read('workspace/hints/' + def.id + '.json'))
  const questions = JSON.parse(read(def.dir + '/exercises.json')).map((q, i) => {
    // Lectures include their own syntax hints and explanations. Mixed practice
    // adds fuller coaching here, keeping the original lab prompts and SQL intact.
    const help = clues[q.file]
    return {...q, id: i + 1, ...(typeof help === 'string' ? {clue: help} : {
      clue: help?.clue, hint: help?.hint, why: help?.why,
    })}
  })
  const playground = {id: 0, file: '00_playground.sql', title: 'Playground', question: 'Ungraded. Run any query here.'}
  const data = datasets(def)
  const tables = new Set([...data.seed.matchAll(/CREATE\s+(?:TABLE|VIEW)\s+(\w+)/gi)].map(m => m[1].toLowerCase()))
  for (const q of questions) q.uses = wordsIn(q.sql).filter(word => tables.has(word))
  return {...def, questions: [playground, ...questions], ...data}
})

export function findSet(id) {
  const set = SETS.find(s => s.id === id)
  if (!set) throw new UserError('Unknown practice set.')
  return set
}
export function findQuestion(set, id) {
  const q = set.questions.find(q => q.id === Number(id))
  if (!q || !/^\d+$/.test(String(id))) throw new UserError('Unknown question.')
  return q
}
export class UserError extends Error {
  constructor(message, status = 400) { super(message); this.status = status }
}

// ---- Files: the comment header stays in the file, the editor shows only the answer.
const pathOf = (set, q) => resolve(practice, set.dir, q.file)
export const isBlank = s => !s.replace(/^\s*--.*$/gm, '').trim()

export function splitFile(text) {
  const lines = text.split(/\r?\n/)
  let i = 0
  while (i < lines.length && /^\s*--/.test(lines[i])) i++
  const rest = lines.slice(i).join('\n')
  const gap = rest.match(/^(?:[ \t]*\n)*/)[0]
  return {
    eol: text.includes('\r\n') ? '\r\n' : '\n',
    header: lines.slice(0, i).join('\n'),
    // Keep the blank lines the file had; a new answer gets one blank line under the header.
    gap: rest.trim() ? '\n'.repeat(gap.split('\n').length - 1) : '\n',
    body: rest.slice(gap.length),
  }
}
export function joinFile({eol, header, gap = '\n', body}) {
  const text = body.trim() ? header + '\n' + gap + body.replace(/\s+$/, '') + '\n' : header + '\n'
  return text.replace(/\r?\n/g, eol)
}
export function readAnswer(set, q) {
  const {header, body} = splitFile(readFileSync(pathOf(set, q), 'utf8'))
  return {header, body}
}
export function writeAnswer(set, q, body) {
  if (typeof body !== 'string' || body.length > 20000) throw new UserError('Answer too long.')
  const file = pathOf(set, q)
  const current = readFileSync(file, 'utf8')
  const next = joinFile({...splitFile(current), body})
  if (next !== current) writeFileSync(file, next)
  return {written: !isBlank(next)}
}
export const isWritten = (set, q) => !isBlank(readFileSync(pathOf(set, q), 'utf8'))

// ---- Databases: one worker per set holds datasets A and B, so a runaway query can be stopped.
class Pool {
  constructor(set) { this.set = set; this.pending = new Map(); this.n = 0 }
  start() {
    if (this.worker) return
    const worker = this.worker = new Worker(new URL('./worker.mjs', import.meta.url),
      {workerData: {seed: this.set.seed, variant: this.set.variant}})
    worker.on('message', m => {
      const job = this.pending.get(m.id)
      if (!job) return
      this.pending.delete(m.id); clearTimeout(job.timer)
      m.error ? job.reject(Object.assign(new UserError(m.error.message), m.error)) : job.resolve(m)
    })
    const fail = err => {
      if (this.worker !== worker) return
      this.worker = null
      for (const job of this.pending.values()) { clearTimeout(job.timer); job.reject(err) }
      this.pending.clear()
    }
    worker.on('error', fail)
    worker.on('exit', () => fail(new UserError('The database restarted. Try again.')))
  }
  query(dataset, sql, ms = 15000) {
    this.start()
    return new Promise((resolve, reject) => {
      const id = ++this.n
      const timer = setTimeout(() => {
        const worker = this.worker
        this.worker = null
        for (const job of this.pending.values()) { clearTimeout(job.timer); job.reject(new UserError('Query stopped after ' + ms / 1000 + ' seconds. Look for a join without a condition or a loop.')) }
        this.pending.clear()
        worker?.terminate()
      }, ms)
      this.pending.set(id, {resolve, reject, timer})
      this.worker.postMessage({id, dataset, sql})
    })
  }
  close() { const w = this.worker; this.worker = null; return w?.terminate() }
}
const pools = new Map()
export const db = set => pools.get(set.id) ?? pools.set(set.id, new Pool(set)).get(set.id)
export const closeAll = () => Promise.all([...pools.values()].map(p => p.close()))

// ---- Grading, copied from ../sql-lab.mjs so a pass here is a pass there.
export function difference(actual, expected, ordered) {
  if (!equal(actual.names, expected.names)) return 'Check column names and their order.'
  if (actual.rows.length !== expected.rows.length) return 'Check the number of rows, filters and duplicates.'
  const a = keys(actual), b = keys(expected)
  if (equal(a, b)) return ''
  if (!equal([...a].sort(), [...b].sort())) return 'Check values, boundaries and calculations.'
  return ordered ? 'The rows match. Check ORDER BY and tie breakers.' : ''
}
const keys = result => result.rows.map(row => JSON.stringify(row.map(v => {
  if (v === null) return null
  const s = String(v)
  return /^-?\d+\.\d+$/.test(s) ? s.replace(/0+$/, '').replace(/\.$/, '') : s
})))

// Marks the rows of `actual` that have no partner in `expected` (and the reverse), for the UI.
function unmatched(from, to) {
  const pool = new Map()
  for (const k of keys(to)) pool.set(k, (pool.get(k) ?? 0) + 1)
  return keys(from).map(k => {
    const left = pool.get(k) ?? 0
    if (left) { pool.set(k, left - 1); return false }
    return true
  })
}

export async function mark(set, q, sql) {
  if (!q.id) throw new UserError('The playground is ungraded. Pick a numbered question to mark.')
  if (isBlank(sql)) return {passed: false, blank: true, message: 'Unanswered. Write one query and try again.', results: []}
  const ordered = /ORDER BY/i.test(q.sql)
  const results = []
  for (const dataset of [0, 1]) {
    const expected = await db(set).query(dataset, q.sql)
    let actual
    try { actual = await db(set).query(dataset, sql) }
    catch (e) { return {passed: false, error: errorOf(e), results} }
    const message = difference(actual, expected, ordered)
    const label = dataset ? 'B' : 'A'
    if (!message) { results.push({dataset: label, ok: true, rows: actual.rows.length}); continue }
    results.push({dataset: label, ok: false, message, ordered,
      expected: {...view(expected), missing: unmatched(expected, actual)},
      actual: {...view(actual), extra: unmatched(actual, expected)}})
    return {passed: false, message: 'Dataset ' + label + ': ' + message, results}
  }
  return {passed: true, message: 'Passed on datasets A and B.', results}
}

export async function run(set, sql, dataset = 0) {
  if (isBlank(sql)) throw new UserError('Nothing to run. Write a query first.')
  const started = performance.now()
  try {
    const result = await db(set).query(dataset ? 1 : 0, sql)
    return {...view(result), ms: Math.round(performance.now() - started)}
  } catch (e) { return {error: errorOf(e)} }
}

export const errorOf = e => ({message: e.message, hint: e.hint || '', position: Number(e.position) || 0})

// JSON cannot carry dates or bigints, so render values as text the way psql would.
function view({names, rows}) {
  return {names, rows: rows.map(row => row.map(cell))}
}
function cell(v) {
  if (v === null || v === undefined) return null
  if (typeof v === 'bigint') return v.toString()
  if (v instanceof Date) {
    const iso = v.toISOString()
    return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : iso.replace('T', ' ').replace(/\.000Z$/, '')
  }
  if (typeof v === 'object') return JSON.stringify(v)
  return v
}

// The words of a query in first-use order, without comments or quoted text.
// The page keeps the ones that name tables, to show the tables a question needs.
export function wordsIn(sql = '') {
  const plain = String(sql).replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'/g, ' ').toLowerCase()
  return [...new Set(plain.match(/[a-z_][a-z0-9_]*/g) ?? [])]
}

// Tables with their columns, keys, links and rows, for the table diagram.
export async function schema(set, dataset = 0) {
  const q = sql => db(set).query(dataset ? 1 : 0, sql)
  const cols = await q(`SELECT c.table_name, c.column_name, c.data_type, t.table_type
    FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.table_schema = 'public' ORDER BY c.table_name, c.ordinal_position`)
  const keys = await q(`SELECT tc.constraint_type, kcu.table_name, kcu.column_name, ccu.table_name, ccu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON kcu.constraint_schema = tc.constraint_schema AND kcu.constraint_name = tc.constraint_name
    LEFT JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_type = 'FOREIGN KEY' AND ccu.constraint_schema = tc.constraint_schema AND ccu.constraint_name = tc.constraint_name
    WHERE tc.table_schema = 'public' AND tc.constraint_type IN ('PRIMARY KEY', 'FOREIGN KEY')`)
  const tables = new Map()
  for (const [table, column, type, kind] of cols.rows) {
    if (!tables.has(table)) tables.set(table, {table, view: kind === 'VIEW', columns: [], links: []})
    tables.get(table).columns.push({column, type, pk: false, fk: null})
  }
  for (const [kind, table, column, refTable, refColumn] of keys.rows) {
    const col = tables.get(table)?.columns.find(c => c.column === column)
    if (!col) continue
    if (kind === 'PRIMARY KEY') col.pk = true
    else { col.fk = {table: refTable, column: refColumn}; tables.get(table).links.push({column, table: refTable, refColumn}) }
  }
  for (const t of tables.values()) {
    if (!/^\w+$/.test(t.table)) continue
    const result = await q('SELECT * FROM "' + t.table + '" LIMIT 201')
    t.count = result.rows.length > 200 ? '200+' : result.rows.length
    t.rows = view(result).rows.slice(0, 200)
  }
  return [...tables.values()]
}
