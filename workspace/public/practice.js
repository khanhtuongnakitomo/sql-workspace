import {highlight} from './editor.js'

export const $ = id => document.getElementById(id)
export function el(tag, props = {}, ...kids) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...kids.filter(k => k !== null && k !== undefined && k !== false))
  return node
}
export function icon(name) {
  const i = el('i', {className: 'bi bi-' + name})
  i.setAttribute('aria-hidden', 'true')
  return i
}
export const link = (label, onclick) => el('button', {type: 'button', className: 'link', textContent: label, onclick})
const fragment = (s, code) => code ? el('code', {textContent: s}) : s
export function prose(text) {
  // Only explicit snippets, identifier-like names and SQL keywords get code styling.
  const words = /(\b(?:\w+_\w+|SELECT|DISTINCT|FROM|WHERE|LIKE|NULL|NOT IN|IN|IS NULL|JOIN|USING|ON|ORDER BY|GROUP BY|HAVING|AND|OR|BETWEEN|COUNT|AVG|MAX|MIN|SUM|EXISTS|ALL|ANY|UNION|CASE|WHEN|ELSE|WITH|AS|ASC|DESC)\b)/g
  return text.split('`').flatMap((part, i) => i % 2
    ? [fragment(part, true)] : part.split(words).map((word, j) => fragment(word, j % 2)))
}
export function sqlBlock(sql) {
  const code = el('code')
  code.innerHTML = highlight(sql)
  return el('pre', {className: 'snippet'}, code)
}

export function coach({get, runExample}) {
  let generation = 0
  function showInPane(target) {
    const pane = target.closest('.lesson')
    if (target.getBoundingClientRect().bottom > pane.getBoundingClientRect().bottom) {
      target.scrollIntoView({block: target.offsetHeight > pane.clientHeight ? 'start' : 'nearest'})
    }
  }
  function toggle(id, panel, show) {
    $(id).setAttribute('aria-expanded', String(show))
    $(id).querySelector('span').textContent = (show ? 'Hide ' : 'Show ') + id
    $(panel).hidden = !show
  }
  function reset(enabled) {
    generation++
    $('coach').hidden = !enabled
    toggle('hint', 'clues', false)
    toggle('solution', 'worked', false)
    $('clues').replaceChildren()
    $('worked').replaceChildren()
  }
  function reveal(id, panel, build) {
    $(id).onclick = async () => {
      if ($('coach').hidden) return
      const target = $(panel)
      toggle(id, panel, target.hidden)
      if (target.hidden) return
      if (target.childNodes.length) return showInPane(target)
      const token = generation
      target.textContent = 'Loading…'
      try {
        const data = await get(id)
        if (generation !== token) return
        target.replaceChildren(...build(data))
        if (!target.hidden) showInPane(target)
      } catch (e) {
        if (generation !== token) return
        target.replaceChildren(e.message + ' ', link('Retry', () => {
          target.replaceChildren()
          target.hidden = true
          $(id).click()
        }))
      }
    }
  }
  reveal('hint', 'clues', ({clue, hint}) => {
    const hintRow = (n, text) => el('div', {}, el('strong', {}, 'Hint ' + n), el('p', {}, ...prose(text)))
    const second = hintRow(2, hint)
    second.hidden = true
    const more = link('Show next hint', () => {
      more.hidden = true
      second.hidden = false
      showInPane(second)
    })
    return [el('div', {className: 'hint-source muted'}, 'Examples use dataset A.'), hintRow(1, clue), second, more]
  })
  reveal('solution', 'worked', ({sql, why}) => [
    el('h3', {}, 'Worked solution'),
    sqlBlock(sql),
    el('strong', {}, 'Why it works'),
    el('p', {}, ...prose(why)),
    link('Run solution', () => runExample(sql)), el('span', {className: 'muted'}, 'Your draft stays in the editor.'),
  ])
  return reset
}

export const rowCount = n => n + (n === 1 ? ' row' : ' rows')
// An underscore is a natural place to wrap a long column heading in the lesson pane.
export const columnName = name => name.split(/(?<=_)/).flatMap((part, i) => i ? [el('wbr'), part] : [part])
export function rowsTable({names, rows}, flags = []) {
  if (!names.length) return el('p', {className: 'empty', textContent: 'No columns.'})
  const numeric = names.map((_, i) => rows.length > 0 && rows.every(r => r[i] === null || typeof r[i] === 'number' || /^-?\d+(\.\d+)?$/.test(r[i])))
  return el('table', {className: 'rows'},
    el('thead', {}, el('tr', {}, ...names.map(n => el('th', {}, ...columnName(n))))),
    el('tbody', {}, ...rows.slice(0, 500).map((r, i) => el('tr', {className: flags[i] ? 'diff' : ''},
      ...r.map((v, j) => el('td', {className: numeric[j] ? 'num' : ''}, v === null ? el('span', {className: 'null', textContent: 'NULL'}) : String(v)))))))
}

export function example(r) {
  const box = el('div', {className: 'dt-scroll'})
  const few = 4
  const fill = all => box.replaceChildren(rowsTable({...r, rows: all ? r.rows : r.rows.slice(0, few)}))
  fill(false)
  const parts = [box]
  if (!r.rows.length) parts.push(el('p', {className: 'muted'}, 'No matching rows.'))
  if (r.rows.length > few) {
    let all = false
    const full = 'Show all ' + rowCount(r.rows.length)
    const more = link(full, () => {
      all = !all
      fill(all)
      more.textContent = all ? 'Show fewer rows' : full
    })
    parts.push(more)
  }
  return parts
}

// Keep submitted queries scoped to this tab. Practice grades remain in progress.json.
const attemptKey = (set, q) => 'sqlws.attempts.' + set.id + '.' + q.id
function attempts(set, q) {
  try { return JSON.parse(sessionStorage.getItem(attemptKey(set, q))) ?? [] } catch { return [] }
}
export function record(set, q, sql, result) {
  const entry = {time: Date.now(), sql, pass: result.passed, message: result.error?.message ?? result.message}
  try { sessionStorage.setItem(attemptKey(set, q), JSON.stringify([entry, ...attempts(set, q)].slice(0, 10))) }
  catch { /* Grading and the file save remain available when tab storage is full. */ }
}
export function renderAttempts(set, q) {
  const log = attempts(set, q)
  $('attempts').replaceChildren(el('h1', {}, q.title),
    el('p', {className: 'muted'}, log.length ? 'Recent attempts in this tab, newest first.' : 'Use Mark to check your answer. Your attempts will appear here.'),
    ...log.map(({time, sql, pass, message}, i) => {
      const stamp = new Date(time).toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', second: '2-digit'})
      return el('details', {open: i === 0}, el('summary', {}, el('b', {className: pass ? 'pass' : 'fail'}, pass ? 'Passed' : 'Try again'), ' · ' + stamp),
        sqlBlock(sql), el('p', {}, message))
    }))
}

export function feedback(result, goNext) {
  const {passed, blank, error, results} = result
  const title = blank ? 'Unanswered' : passed ? 'Passed' : 'Try again'
  const banner = el('div', {className: 'verdict ' + (passed ? 'pass' : 'fail')},
    el('strong', {}, title), passed && goNext ? link('Next question', goNext) : null)
  const head = el('div', {className: 'strip'}, el('h2', {}, icon('check2'), ' Feedback'))
  const cases = ['A', 'B'].map(d => {
    const c = results.find(test => test.dataset === d)
    const status = !c ? 'Not checked' : c.ok ? rowCount(c.rows) + ' matched' : 'Mismatch'
    return el('li', {}, 'Dataset ' + d, el('span', {className: 'grow'}),
      el('span', {className: !c ? 'muted' : c.ok ? 'pass' : 'fail'}, status,
        icon(!c ? 'dash' : c.ok ? 'check2' : 'x-lg')))
  })
  const panel = $('feedback')
  panel.hidden = false
  panel.replaceChildren(head, banner, ...(blank || error
    ? [el('p', {}, error?.message ?? result.message)] : [el('ul', {className: 'cases'}, ...cases)]))
  panel.scrollIntoView({block: 'nearest'})
}

export function markOutput(result) {
  const parts = [el('p', {className: 'status ' + (result.passed ? 'pass' : 'fail')},
    icon(result.passed ? 'check-circle-fill' : 'exclamation-circle'), result.message)]
  const bad = result.results.find(c => !c.ok)
  if (bad) {
    const side = (name, data, flags) => el('div', {}, el('h3', {}, name + ' · ' + rowCount(data.rows.length)),
      el('div', {className: 'dt-scroll'}, rowsTable(data, flags)))
    parts.push(el('div', {className: 'compare'},
      side('Expected', bad.expected, bad.expected.missing), side('Your result', bad.actual, bad.actual.extra)))
    if (bad.expected.missing.some(Boolean) || bad.actual.extra.some(Boolean)) {
      parts.push(el('p', {className: 'muted'}, 'Highlighted rows have no match in the other result.'))
    }
  } else if (result.passed) {
    parts.push(el('p', {className: 'muted'}, result.results.map(c => 'Dataset ' + c.dataset + ' · ' + rowCount(c.rows)).join('    /    ')))
  }
  return parts
}
