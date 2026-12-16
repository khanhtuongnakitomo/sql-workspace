// SQL Workspace: a local, browser-based place to practise the SQL labs.
// Answers are saved into the same .sql files that VS Code and `node lab.mjs grade` use.
import {createServer} from 'node:http'
import {readFileSync, writeFileSync, existsSync} from 'node:fs'
import {execFile} from 'node:child_process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import * as core from './core.mjs'
import './prepare.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const PORT = Number(process.env.PORT) || 4319
const HOST = '127.0.0.1'

const progressFile = resolve(here, 'progress.json')
const progress = existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, 'utf8')) : {}
function record(set, q, passed) {
  const book = progress[set.id] ??= {}
  book[q.id] = {passed: passed || !!book[q.id]?.passed, last: passed ? 'pass' : 'fail', at: new Date().toISOString()}
  writeFileSync(progressFile, JSON.stringify(progress, null, 2))
}

const statics = {
  '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'], '/app.js': ['app.js', 'text/javascript'],
  '/editor.js': ['editor.js', 'text/javascript'], '/diagram.js': ['diagram.js', 'text/javascript'],
  '/theme.js': ['theme.js', 'text/javascript'], '/terminal.js': ['terminal.js', 'text/javascript'],
  '/practice.js': ['practice.js', 'text/javascript'],
  '/icons.css': ['../../node_modules/bootstrap-icons/font/bootstrap-icons.min.css', 'text/css'],
  '/fonts/bootstrap-icons.woff2': ['../../node_modules/bootstrap-icons/font/fonts/bootstrap-icons.woff2', 'font/woff2'],
  '/fonts/open-sans.woff2': ['../../node_modules/@fontsource-variable/open-sans/files/open-sans-latin-wght-normal.woff2', 'font/woff2'],
}
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'"

async function body(req) {
  let size = 0; const chunks = []
  for await (const c of req) { size += c.length; if (size > 64000) throw new core.UserError('Request too large.', 413); chunks.push(c) }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { throw new core.UserError('Invalid request.') }
}

const LAB_MODES = ['run', 'grade', 'hint', 'answer', 'list', 'pick', 'round', 'test']
function lab(set, args) {
  const [mode, target] = args
  if (!LAB_MODES.includes(mode)) throw new core.UserError('Unknown lab command.')
  if (target !== undefined && !/^[\w./-]{1,60}$/.test(String(target))) throw new core.UserError('Invalid target.')
  const dir = resolve(core.practice, set.dir)
  return new Promise(done => {
    execFile(process.execPath, ['lab.mjs', mode, ...(target === undefined ? [] : [String(target)])],
      {cwd: dir, timeout: 120000, windowsHide: true, maxBuffer: 4 << 20},
      (err, stdout, stderr) => done({code: err ? (err.code ?? 1) : 0, output: stdout + stderr}))
  })
}

const api = {
  'GET /api/sets': () => core.SETS.map(set => ({
    id: set.id, name: set.name, dir: set.dir, rounds: set.rounds ?? null,
    levels: [...new Set(set.questions.map(q => q.level).filter(Boolean))],
    questions: set.questions.map(q => ({
      id: q.id, file: q.file, level: q.level ?? null, title: q.title, question: q.question,
      written: core.isWritten(set, q), passed: !!progress[set.id]?.[q.id]?.passed,
      last: progress[set.id]?.[q.id]?.last ?? null, uses: q.uses ?? [],
    })),
  })),
  'GET /api/answer-file': ({set, q}) => core.readAnswer(set, q),
  'PUT /api/answer-file': async ({set, q, data}) => core.writeAnswer(set, q, data.body),
  'POST /api/run': ({set, data}) => core.run(set, String(data.sql ?? ''), data.dataset),
  'POST /api/mark': async ({set, q, data}) => {
    const result = await core.mark(set, q, String(data.sql ?? ''))
    if (!result.blank) record(set, q, result.passed)
    return result
  },
  'GET /api/hint': ({q}) => ({clue: q.clue, hint: q.hint ?? 'No hint for the playground.'}),
  // Let students inspect the target rows without sending the solution or marking a submission.
  'GET /api/expected': ({set, q, params}) => {
    if (!q.id) throw new core.UserError('The playground has no expected result.')
    return core.run(set, q.sql, params.dataset === '1' ? 1 : 0)
  },
  'GET /api/solution': ({q}) => ({sql: q.sql ?? '', why: q.why ?? ''}),
  'GET /api/schema': ({set, params}) => core.schema(set, params.dataset === '1' ? 1 : 0),
  'POST /api/lab': ({set, data}) => lab(set, Array.isArray(data.args) ? data.args : []),
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const send = (status, type, payload) => {
    res.writeHead(status, {'Content-Type': type.startsWith('font/') ? type : type + '; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff'})
    res.end(payload)
  }
  // Only this machine, and only pages served from here, may call the API.
  const origin = req.headers.origin
  if (origin && origin !== 'http://' + req.headers.host) return send(403, 'text/plain', 'Forbidden')
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(req.headers.host ?? '')) return send(403, 'text/plain', 'Forbidden')

  try {
    if (req.method === 'GET' && statics[url.pathname]) {
      const [file, type] = statics[url.pathname]
      return send(200, type, readFileSync(resolve(here, 'public', file)))
    }
    const handler = api[req.method + ' ' + url.pathname]
    if (!handler) return send(404, 'application/json', JSON.stringify({error: 'Not found'}))
    const params = Object.fromEntries(url.searchParams)
    const data = req.method === 'GET' ? {} : await body(req)
    const setId = params.set ?? data.set
    const set = setId ? core.findSet(setId) : null
    const qid = params.id ?? data.id
    const q = set && qid !== undefined ? core.findQuestion(set, qid) : null
    if (/answer-file|mark|hint|solution|expected/.test(url.pathname) && !q) throw new core.UserError('Pick a question.')
    if (url.pathname !== '/api/sets' && !set) throw new core.UserError('Pick a practice set.')
    send(200, 'application/json', JSON.stringify(await handler({set, q, data, params})))
  } catch (e) {
    send(e.status ?? 500, 'application/json', JSON.stringify({error: e.message}))
    if (!e.status) console.error(e)
  }
})

server.listen(PORT, HOST, () => {
  const url = 'http://localhost:' + PORT
  console.log('SQL Workspace is running at ' + url)
  console.log('Answers save into the lab .sql files. Press Ctrl+C to stop.')
  if (process.platform === 'win32' && process.argv.includes('--open')) {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], {windowsHide: true},
      err => { if (err) console.warn('Open ' + url + ' in your browser.') })
  }
})
const stop = () => { server.close(); core.closeAll().finally(() => process.exit()) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
