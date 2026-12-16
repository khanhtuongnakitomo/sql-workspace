// A small SQL editor: a transparent textarea over a highlighted copy of its text.
const KEYWORDS = new Set(`select from where and or not in is null like ilike between exists any all some as on join inner left right full outer cross natural using
group by having order asc desc nulls first last limit offset distinct union intersect except case when then else end with recursive
create table view insert into values update set delete alter drop primary key references foreign unique check default
true false cast interval date over partition filter`.split(/\s+/))
const FUNCS = new Set('count sum avg min max round coalesce nullif upper lower length trim substring extract date_part now concat abs floor ceil string_agg array_agg rank dense_rank row_number greatest least'.split(' '))

const escape = s => s.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c])
export function highlight(src) {
  return src.replace(/(--[^\n]*)|('(?:''|[^'])*'?)|("(?:[^"])*"?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][\w]*)|([^-'"\w]+|-)/g,
    (m, comment, str, ident, num, word) => {
      if (comment) return '<span class="tok-c">' + escape(m) + '</span>'
      if (str) return '<span class="tok-s">' + escape(m) + '</span>'
      if (ident) return escape(m)
      if (num) return '<span class="tok-n">' + m + '</span>'
      if (word) {
        const w = word.toLowerCase()
        if (KEYWORDS.has(w)) return '<span class="tok-k">' + m + '</span>'
        if (FUNCS.has(w)) return '<span class="tok-f">' + m + '</span>'
      }
      return escape(m)
    })
}

export function createEditor(host, {onChange, onRun, onMark, onSave}) {
  host.innerHTML = '<div class="gutter" aria-hidden="true"></div><div class="code"><pre aria-hidden="true"><code></code></pre>' +
    '<textarea wrap="off" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="SQL answer" placeholder="-- Write your SQL query here"></textarea></div>'
  const gutter = host.querySelector('.gutter')
  const pre = host.querySelector('pre')
  const code = host.querySelector('code')
  const area = host.querySelector('textarea')
  let badLine = 0, lines = 0

  function paint() {
    code.innerHTML = highlight(area.value) + '\n'
    const count = area.value.split('\n').length
    if (count !== lines || badLine) {
      lines = count
      gutter.innerHTML = Array.from({length: count}, (_, i) =>
        '<div' + (i + 1 === badLine ? ' class="bad"' : '') + '>' + (i + 1) + '</div>').join('')
    }
    sync()
  }
  function sync() {
    pre.scrollTop = area.scrollTop; pre.scrollLeft = area.scrollLeft
    gutter.scrollTop = area.scrollTop
  }
  // insertText keeps the browser's own undo history.
  const insert = text => document.execCommand('insertText', false, text)
  const lineStart = (v, i) => v.lastIndexOf('\n', i - 1) + 1

  function editLines(fn) {
    const v = area.value, s = area.selectionStart, e = area.selectionEnd
    const from = lineStart(v, s)
    const to = e > s && v[e - 1] === '\n' ? e - 1 : (v.indexOf('\n', e) + 1 || v.length + 1) - 1
    const block = v.slice(from, to)
    const next = fn(block.split('\n')).join('\n')
    area.setSelectionRange(from, to)
    insert(next)
    area.setSelectionRange(from, from + next.length)
  }

  function clearError() {
    if (badLine) { badLine = 0; lines = 0; paint() }
  }
  area.addEventListener('input', () => {
    if (badLine) { badLine = 0; lines = 0 }
    paint()
    onChange?.(area.value)
  })
  area.addEventListener('scroll', sync)
  area.addEventListener('keydown', ev => {
    const mod = ev.ctrlKey || ev.metaKey
    if (mod && ev.key === 'Enter') { ev.preventDefault(); (ev.shiftKey ? onMark : onRun)?.(); return }
    if (mod && ev.key.toLowerCase() === 's') { ev.preventDefault(); onSave?.(); return }
    if (mod && ev.key === '/') {
      ev.preventDefault()
      editLines(ls => ls.every(l => !l.trim() || /^\s*--/.test(l))
        ? ls.map(l => l.replace(/^(\s*)-- ?/, '$1'))
        : ls.map(l => l.trim() ? '-- ' + l : l))
      return
    }
    if (ev.key === 'Tab' && !mod && !ev.altKey) {
      ev.preventDefault()
      const multi = area.value.slice(area.selectionStart, area.selectionEnd).includes('\n')
      if (ev.shiftKey) editLines(ls => ls.map(l => l.replace(/^ {1,2}/, '')))
      else if (multi) editLines(ls => ls.map(l => '  ' + l))
      else insert('  ')
      return
    }
    if (ev.key === 'Enter' && !mod && !ev.shiftKey && !ev.altKey) {
      ev.preventDefault()
      const v = area.value, start = lineStart(v, area.selectionStart)
      const indent = v.slice(start).match(/^[ \t]*/)[0]
      insert('\n' + indent)
    }
  })

  return {
    get value() { return area.value },
    set value(v) { area.value = v; badLine = 0; lines = 0; paint(); area.scrollTop = 0 },
    // Run the selected text when there is a selection, like most SQL tools.
    selected() { return area.value.slice(area.selectionStart, area.selectionEnd) },
    selectionOffset() { return area.selectionStart !== area.selectionEnd ? area.selectionStart : 0 },
    focus() { area.focus({preventScroll: true}) },
    clearError,
    readOnly(on) { area.readOnly = on },
    markError(position, offset = 0) {
      if (!position) return null
      const upto = area.value.slice(0, offset + position - 1)
      badLine = upto.split('\n').length
      lines = 0; paint()
      return {line: badLine, col: upto.length - upto.lastIndexOf('\n')}
    },
  }
}
