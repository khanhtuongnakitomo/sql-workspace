// A psql-style prompt. SQL runs read-only on dataset A or B; lab commands run the real `node lab.mjs`.
const LAB = ['run', 'grade', 'hint', 'answer', 'list', 'pick', 'round', 'test']
const HELP = `SQL           Type a query and end it with ; (Enter on an open query adds a line)
\\dt           List tables        \\d <table>   Describe a table
\\use a|b      Switch dataset     \\clear       Clear the screen
grade [n|level|all]   Grade with the lab (default: the open question)
run [n]       Run a saved file through the lab on dataset A
hint [n]      Lab hint            answer [n]   Lab solution
list [level]  Written and blank files
pick [level]  Random question     round        One question per level
npm run grade -- 12  and  node lab.mjs grade 12  also work.
Up / Down     History            Ctrl+L        Clear`

export function createTerminal(host, ctx) {
  host.innerHTML = '<div class="log" aria-live="polite"></div><div class="prompt-row"><span class="prompt"></span>' +
    '<input aria-label="Terminal input" spellcheck="false" autocomplete="off" autocapitalize="off"></div>'
  const log = host.querySelector('.log')
  const promptEl = host.querySelector('.prompt')
  const input = host.querySelector('input')
  const history = JSON.parse(localStorage.getItem('sqlws.history') || '[]')
  let at = history.length, buffer = [], dataset = 0, busy = false
  // True when focus moved to another field (the editor, say) while the command ran.
  const $active = () => document.activeElement && document.activeElement !== input && document.activeElement !== document.body

  const prompt = () => {
    promptEl.textContent = buffer.length ? 'sql-' + 'AB'[dataset] + '-> ' : 'sql-' + 'AB'[dataset] + '=> '
  }
  function print(text, cls = '') {
    const div = document.createElement('div')
    div.className = 'line ' + cls
    // Question files in lab output become links that open the question.
    const parts = String(text).split(/((?:easy|medium|hard|challenge|warmups|practice)\/\d\d_[\w]+\.sql|final\.sql)/)
    for (const part of parts) {
      const q = ctx.byFile(part)
      if (q) {
        const a = document.createElement('a')
        a.textContent = part; a.title = 'Open question ' + q.id
        a.addEventListener('click', () => ctx.open(q.id))
        div.append(a)
      } else div.append(part)
    }
    log.append(div)
    host.scrollTop = host.scrollHeight
  }
  function table({names, rows}) {
    const show = v => v === null ? 'NULL' : String(v)
    const widths = names.map((n, i) => Math.max(n.length, ...rows.map(r => show(r[i]).length)))
    const pad = (s, w, right) => right ? s.padStart(w) : s.padEnd(w)
    const numeric = names.map((_, i) => rows.length && rows.every(r => r[i] === null || typeof r[i] === 'number' || /^-?\d+(\.\d+)?$/.test(r[i])))
    const out = [' ' + names.map((n, i) => n.padEnd(widths[i])).join(' | '),
      widths.map(w => '-'.repeat(w + 2)).join('+')]
    for (const r of rows.slice(0, 200)) out.push(' ' + r.map((v, i) => pad(show(v), widths[i], numeric[i])).join(' | '))
    out.push('(' + rows.length + ' row' + (rows.length === 1 ? '' : 's') + ')' + (rows.length > 200 ? ', first 200 shown' : ''))
    return out.join('\n')
  }

  async function sql(text) {
    const r = await ctx.sql(text, dataset)
    if (r.error) {
      print('ERROR:  ' + r.error.message, 'bad')
      if (r.error.position) {
        const before = text.slice(0, r.error.position - 1)
        const line = before.split('\n').length, col = before.length - before.lastIndexOf('\n')
        const src = text.split('\n')[line - 1]
        print('LINE ' + line + ': ' + src + '\n' + ' '.repeat(7 + String(line).length + col - 1) + '^', 'dim')
      }
      if (r.error.hint) print('HINT:  ' + r.error.hint, 'dim')
    } else print(table(r) + '   ' + r.ms + ' ms', '')
  }

  async function command(line) {
    const words = line.trim().replace(/^npm run\s+/, '').replace(/^node\s+lab\.mjs\s+/, '').split(/\s+/).filter(w => w !== '--')
    const [cmd, arg] = words
    const q = ctx.current()
    if (cmd === 'help' || cmd === '\\?') return print(HELP, 'dim')
    if (cmd === 'clear' || cmd === '\\clear' || cmd === 'cls') { log.textContent = ''; return }
    if (cmd === '\\use' || cmd === '\\c') {
      if (!/^[ab]$/i.test(arg ?? '')) return print('Use \\use a or \\use b', 'bad')
      dataset = arg.toLowerCase() === 'b' ? 1 : 0; prompt()
      ctx.switchDataset(dataset)
      return print('Now using dataset ' + 'AB'[dataset] + (dataset ? ' (changed prices, extra rows and ties)' : ''), 'dim')
    }
    if (cmd === '\\dt') return sql("SELECT table_name, table_type FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name")
    if (cmd === '\\d') {
      if (!arg) return command('\\dt')
      if (!/^\w+$/.test(arg)) return print('Usage: \\d table_name', 'bad')
      return sql("SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '" + arg.toLowerCase() + "' ORDER BY ordinal_position")
    }
    if (LAB.includes(cmd)) {
      if (ctx.inExam() && ['hint', 'answer'].includes(cmd)) return print('Hints and solutions are off during an exam round.', 'dim')
      let target = arg
      if (target === 'all') target = undefined
      else if (target === undefined && ['run', 'grade', 'hint', 'answer'].includes(cmd)) target = q?.id ? String(q.id) : (cmd === 'run' ? '0' : undefined)
      if (['hint', 'answer'].includes(cmd) && !target) return print('Open a numbered question or give one: ' + cmd + ' 3', 'bad')
      if (['run', 'grade'].includes(cmd) && !await ctx.save()) return print('Save your changes before running this command.', 'bad')
      print('$ node lab.mjs ' + cmd + (target ? ' ' + target : ''), 'dim')
      const r = await ctx.lab([cmd, ...(target ? [target] : [])])
      if (ctx.inExam() && ['hint', 'answer'].includes(cmd)) return
      print(r.output.replace(/\s+$/, ''), r.code ? 'bad' : '')
      ctx.refresh()
      return
    }
    return null
  }

  async function submit(raw) {
    const line = raw.replace(/\s+$/, '')
    print(promptEl.textContent + raw, 'in')
    if (line) { history.push(raw); at = history.length; localStorage.setItem('sqlws.history', JSON.stringify(history.slice(-200))) }
    if (!buffer.length) {
      if (!line.trim()) return
      if (/^(\\|help\b|clear\b|cls\b|npm\b|node\b)/.test(line.trim()) || LAB.includes(line.trim().split(/\s+/)[0])) {
        const result = await command(line)
        if (result === null) print('Unknown command. Type help.', 'bad')
        return
      }
    }
    buffer.push(raw)
    if (!/;\s*$/.test(line)) return
    const text = buffer.join('\n').replace(/;\s*$/, '')
    buffer = []
    prompt()
    await sql(text)
  }

  input.addEventListener('keydown', async ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault()
      if (busy) return
      const raw = input.value
      input.value = ''
      // You can keep typing while a query runs; Enter waits until it finishes.
      busy = true
      try { await submit(raw) } catch (e) { print('Error: ' + e.message, 'bad') }
      finally { busy = false; prompt(); if (!$active()) input.focus() }
    } else if (ev.key === 'ArrowUp' && at > 0) { ev.preventDefault(); input.value = history[--at] }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); at = Math.min(history.length, at + 1); input.value = history[at] ?? '' }
    else if (ev.key === 'l' && ev.ctrlKey) { ev.preventDefault(); log.textContent = '' }
    else if (ev.key === 'c' && ev.ctrlKey && !input.selectionEnd) { buffer = []; print(promptEl.textContent + input.value + '^C', 'dim'); input.value = ''; prompt() }
  })
  host.addEventListener('mouseup', () => { if (!getSelection().toString()) input.focus() })

  prompt()
  print('SQL terminal. Queries are read-only. Type help for commands, \\dt for tables.', 'dim')
  return {
    focus: () => input.focus(),
    setDataset(index) { dataset = index; prompt() },
    clear() { log.replaceChildren(); buffer = []; input.value = ''; prompt() },
    async preview(tableName) {
      const query = 'SELECT * FROM ' + tableName
      print('sql-' + 'AB'[dataset] + '=> ' + query + ';', 'in')
      try { await sql(query) } catch (e) { print('Error: ' + e.message, 'bad') }
    },
  }
}
