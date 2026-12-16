// Table diagram: one small card per table with its real rows, joined by one-to-many lines.
// Hovering a key value highlights the rows that share it in every linked table.
const SVG = 'http://www.w3.org/2000/svg'
let GAP_X = 84, GAP_Y = 60, GAP_BLOCK = 56, PAD = 16

const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...kids.filter(k => k !== null && k !== undefined && k !== false))
  return node
}
const svg = (tag, attrs = {}) => {
  const node = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v)
  return node
}

// ---- Layout: each connected group becomes a main row (its longest chain) with side tables below.
function layout(tables) {
  const names = tables.map(t => t.table).sort()
  const adj = new Map(names.map(n => [n, new Set()]))
  for (const t of tables) for (const l of t.links) if (l.table !== t.table && adj.has(l.table)) {
    adj.get(t.table).add(l.table); adj.get(l.table).add(t.table)
  }
  const nbrs = n => [...adj.get(n)].sort()
  const bfs = (start, allowed) => {
    const prev = new Map([[start, null]]), queue = [start]
    for (let i = 0; i < queue.length; i++) for (const m of nbrs(queue[i])) if (allowed.has(m) && !prev.has(m)) { prev.set(m, queue[i]); queue.push(m) }
    return {order: queue, prev}
  }
  const seen = new Set(), groups = []
  for (const n of names) {
    if (seen.has(n)) continue
    const comp = bfs(n, new Set(names)).order
    comp.forEach(m => seen.add(m))
    groups.push(comp)
  }
  groups.sort((a, b) => b.length - a.length)

  const place = new Map() // table -> {block, row, col}
  const loose = []
  groups.forEach((comp, block) => {
    if (comp.length === 1) { loose.push(comp[0]); return }
    const allowed = new Set(comp)
    const far = start => bfs(start, allowed).order.at(-1)
    const a = far(comp[0]), b = far(a)
    const {prev} = bfs(a, allowed)
    let spine = []
    for (let x = b; x; x = prev.get(x)) spine.push(x)
    // A leaf on a hub belongs with the hub's other side tables, not in the main row.
    while (spine.length > 2 && adj.get(spine[1]).size >= 3) spine.shift()
    while (spine.length > 2 && adj.get(spine.at(-2)).size >= 3) spine.pop()
    const deg = n => adj.get(n).size
    if (deg(spine.at(-1)) > deg(spine[0]) || (deg(spine.at(-1)) === deg(spine[0]) && spine.at(-1) < spine[0])) spine.reverse()
    spine.forEach((n, col) => place.set(n, {block, row: 0, col}))
    // Side tables go in the rows below, starting under the table they link to.
    const used = new Map()
    const queue = [...spine]
    for (let i = 0; i < queue.length; i++) for (const m of nbrs(queue[i])) {
      if (place.has(m)) continue
      const row = place.get(queue[i]).row + 1
      const taken = used.get(row) ?? new Set()
      let col = place.get(queue[i]).col
      while (taken.has(col)) col++
      taken.add(col); used.set(row, taken)
      place.set(m, {block, row, col, anchor: queue[i]})
      queue.push(m)
    }
  })
  const lastBlock = groups.filter(g => g.length > 1).length
  loose.forEach((n, col) => place.set(n, {block: lastBlock, row: 0, col}))
  return place
}

// Only the groups of linked tables that hold at least one focus table.
function near(tables, focus) {
  const parent = new Map(tables.map(t => [t.table, t.table]))
  const find = n => { while (parent.get(n) !== n) n = parent.get(n); return n }
  for (const t of tables) for (const l of t.links) if (parent.has(l.table)) parent.set(find(t.table), find(l.table))
  const keep = new Set([...focus].filter(n => parent.has(n)).map(find))
  return tables.filter(t => keep.has(find(t.table)))
}

// ---- Rendering
export function createDiagram(host, {onPreview}) {
  let data = [], showAll = false, statusEl = null, last = {}
  // Compact mode fits the drawing to the width of its box, like a slide.
  let fit = () => {}
  new ResizeObserver(() => fit()).observe(host)

  // compact: column names only, like an ER diagram. focus: tables to highlight;
  // groups of tables with none of them are left out, so the drawing zooms in on the question.
  function render(tables, opts = {}) {
    if (opts.showAll !== undefined) showAll = opts.showAll
    last = {...last, ...opts}
    const compact = !!last.compact, focus = last.focus?.size ? last.focus : null
    if (focus) tables = near(tables, focus)
    data = tables
    const byName = new Map(tables.map(t => [t.table, t]))

    // Columns joined by keys share a group, so hovering one value lights up all of them.
    const parent = new Map()
    const find = k => { while (parent.has(k) && parent.get(k) !== k) k = parent.get(k); return k }
    const union = (a, b) => { parent.set(a, find(a)); parent.set(b, find(b)); parent.set(find(a), find(b)) }
    for (const t of tables) for (const l of t.links) union(t.table + '.' + l.column, l.table + '.' + l.refColumn)
    const groupOf = (table, column) => parent.has(table + '.' + column) ? find(table + '.' + column) : null

    const canvas = el('div', {className: 'erd-canvas'})
    const lines = svg('svg', {class: 'erd-lines', 'aria-hidden': 'true'})
    canvas.append(lines)
    const cards = new Map()
    for (const t of tables) {
      if (compact) {
        const name = el('button', {type: 'button', className: 'erd-name', textContent: t.table, title: 'Show every row of ' + t.table + ' in the terminal'})
        name.addEventListener('click', () => onPreview(t.table))
        const card = el('div', {className: 'erd-card compact' + (t.view ? ' view' : '') + (focus ? (focus.has(t.table) ? ' on' : ' dim') : '')},
          el('div', {className: 'erd-head'}, name),
          el('ul', {}, ...t.columns.map(c => el('li', {
            className: (c.pk ? 'pk ' : '') + (c.fk ? 'fk' : ''),
            textContent: c.column,
            title: [c.type, c.pk ? 'primary key' : '', c.fk ? 'refers to ' + c.fk.table + '.' + c.fk.column : ''].filter(Boolean).join(' · '),
          }))))
        card.dataset.table = t.table
        canvas.append(card)
        cards.set(t.table, card)
        continue
      }
      const keyed = t.columns.map(c => groupOf(t.table, c.column) ?? (c.pk ? t.table + '.' + c.column : null))
      const rows = showAll ? t.rows : t.rows.slice(0, 5)
      const name = el('button', {type: 'button', className: 'erd-name', textContent: t.table, title: 'Show every row of ' + t.table + ' in the terminal'})
      name.addEventListener('click', () => onPreview(t.table))
      const card = el('div', {className: 'erd-card' + (t.view ? ' view' : '')},
        el('div', {className: 'erd-head'}, name,
          el('span', {textContent: (t.view ? 'view · ' : '') + t.count + ' row' + (t.count === 1 ? '' : 's')})),
        el('table', {},
          el('thead', {}, el('tr', {}, ...t.columns.map(c => el('th', {
            className: (c.pk ? 'pk ' : '') + (c.fk ? 'fk' : ''),
            textContent: c.column,
            title: [c.type, c.pk ? 'primary key' : '', c.fk ? 'refers to ' + c.fk.table + '.' + c.fk.column : ''].filter(Boolean).join(' · '),
          })))),
          el('tbody', {}, ...rows.map(r => el('tr', {}, ...r.map((v, i) => {
            const td = el('td', {}, v === null ? el('span', {className: 'null', textContent: 'NULL'}) : String(v))
            if (keyed[i] && v !== null) { td.dataset.k = keyed[i]; td.dataset.v = String(v); td.dataset.col = t.columns[i].column; td.classList.add('key') }
            return td
          }))))),
        t.rows.length > rows.length ? el('p', {className: 'erd-more', textContent: '+ ' + (t.rows.length - rows.length) + ' more'}) : null)
      card.dataset.table = t.table
      canvas.append(card)
      cards.set(t.table, card)
    }
    // In compact mode the canvas sits in a box of its scaled size, so the page scrolls it normally.
    const frame = el('div', {className: 'erd-frame'}, canvas)
    host.replaceChildren(compact ? frame : canvas)
    if (!tables.length) { fit = () => {}; return }

    // Measure the cards, then turn grid places into pixels.
    GAP_X = compact ? 64 : 84
    const place = layout(tables)
    const size = new Map([...cards].map(([n, c]) => [n, {w: c.offsetWidth, h: c.offsetHeight}]))
    const blocks = [...new Set([...place.values()].map(p => p.block))].sort((a, b) => a - b)
    let top = PAD, width = 0
    const pos = new Map()
    for (const b of blocks) {
      const members = [...place].filter(([, p]) => p.block === b)
      const colW = [], rowH = []
      for (const [n, p] of members) {
        colW[p.col] = Math.max(colW[p.col] ?? 0, size.get(n).w)
        rowH[p.row] = Math.max(rowH[p.row] ?? 0, size.get(n).h)
      }
      const colX = [], rowY = []
      colW.reduce((x, w, i) => (colX[i] = x, x + (w ?? 0) + GAP_X), PAD)
      rowH.reduce((y, h, i) => (rowY[i] = y, y + (h ?? 0) + GAP_Y), top)
      for (const [n, p] of members) {
        const x = colX[p.col], y = rowY[p.row]
        pos.set(n, {x, y, ...size.get(n)})
        Object.assign(cards.get(n).style, {left: x + 'px', top: y + 'px'})
        width = Math.max(width, x + size.get(n).w)
      }
      top = rowY.at(-1) + rowH.at(-1) + GAP_BLOCK
    }
    const height = top - GAP_BLOCK + PAD
    canvas.style.width = width + PAD + 'px'
    canvas.style.height = height + 'px'
    lines.setAttribute('width', width + PAD)
    lines.setAttribute('height', height)
    fit = () => {
      if (!compact) { canvas.style.transform = ''; host.style.height = ''; return }
      // Shrink to fit, but never below a readable size; then scroll to the highlighted tables.
      const s = Math.max(0.85, Math.min(1, (host.clientWidth || width + PAD) / (width + PAD)))
      canvas.style.transform = 'scale(' + s + ')'
      canvas.style.transformOrigin = '0 0'
      frame.style.width = Math.ceil((width + PAD) * s) + 'px'
      frame.style.height = Math.ceil(height * s) + 'px'
      const lit = [...pos].filter(([n]) => focus?.has(n)).map(([, p]) => p)
      if (lit.length) {
        const left = Math.min(...lit.map(p => p.x)) * s, right = Math.max(...lit.map(p => p.x + p.w)) * s
        host.scrollLeft = right - left + 2 * PAD < host.clientWidth ? (left + right) / 2 - host.clientWidth / 2 : left - PAD
      }
    }
    fit()

    // Lines: a crow's foot at the "many" table, a bar at the "one" table.
    const below = new Map() // upper table -> lower tables, to spread their start points
    for (const t of tables) for (const l of t.links) {
      const a = pos.get(t.table), b = pos.get(l.table)
      if (!a || !b || l.table === t.table || Math.abs(a.y - b.y) < 2) continue
      const upper = a.y < b.y ? t.table : l.table, lower = upper === t.table ? l.table : t.table
      below.set(upper, [...(below.get(upper) ?? []), lower].sort((x, y) => pos.get(x).x - pos.get(y).x))
    }
    const labels = new Set()
    for (const t of tables) for (const l of t.links) {
      const child = pos.get(t.table), par = pos.get(l.table)
      if (!child || !par || l.table === t.table) continue
      const k = groupOf(t.table, l.column)
      let path, cEnd, pEnd
      if (Math.abs(child.y - par.y) < 2) {
        const y = child.y + (compact ? 14 : 17)
        const childLeft = child.x > par.x
        const cx = childLeft ? child.x : child.x + child.w, px = childLeft ? par.x + par.w : par.x
        path = `M${px},${y} L${cx},${y}`
        cEnd = {x: cx, y, dx: childLeft ? 1 : -1, dy: 0}; pEnd = {x: px, y, dx: childLeft ? -1 : 1, dy: 0}
      } else {
        const upper = child.y < par.y ? child : par, lower = upper === child ? par : child
        const upperName = upper === child ? t.table : l.table, lowerName = upper === child ? l.table : t.table
        // Every table below one parent shares a trunk, so the lines branch instead of overlapping.
        const siblings = below.get(upperName)
        const x1 = siblings.length > 1 ? upper.x + 32 : upper.x + upper.w / 2, y1 = upper.y + upper.h
        const x2 = Math.min(lower.x + lower.w - 18, Math.max(lower.x + 18, x1)), y2 = lower.y
        const mid = y1 + (y2 - y1) / 2
        path = x1 === x2 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} L${x1},${mid} L${x2},${mid} L${x2},${y2}`
        const top = {x: x1, y: y1, dx: 0, dy: -1}, bottom = {x: x2, y: y2, dx: 0, dy: 1}
        ;[cEnd, pEnd] = upper === child ? [top, bottom] : [bottom, top]
      }
      const g = svg('g', {class: 'erd-link' + (focus && focus.has(t.table) && focus.has(l.table) ? ' on' : ''), 'data-k': k ?? ''})
      g.append(svg('path', {d: path}))
      // Crow's foot: three prongs that open into the child table.
      const n = {x: -cEnd.dy, y: cEnd.dx}
      const bx = cEnd.x - cEnd.dx * 12, by = cEnd.y - cEnd.dy * 12
      for (const s of [-1, 0, 1]) g.append(svg('line', {x1: bx, y1: by, x2: cEnd.x + n.x * 6 * s, y2: cEnd.y + n.y * 6 * s}))
      // Bar: exactly one row in the parent table.
      const m = {x: -pEnd.dy, y: pEnd.dx}
      const qx = pEnd.x - pEnd.dx * 8, qy = pEnd.y - pEnd.dy * 8
      g.append(svg('line', {x1: qx - m.x * 6, y1: qy - m.y * 6, x2: qx + m.x * 6, y2: qy + m.y * 6}))
      const text = l.column === l.refColumn ? l.column : l.column + ' → ' + l.refColumn
      const labelKey = (cEnd.dy ? (child.y < par.y ? t.table : l.table) + '|' + (child.y < par.y ? cEnd.x : pEnd.x) : t.table + '>' + l.table) + '|' + text
      if (labels.has(labelKey)) { lines.append(g); continue }
      labels.add(labelKey)
      const top = cEnd.dy ? (cEnd.y < pEnd.y ? cEnd : pEnd) : null
      const label = svg('text', {x: top ? top.x + 8 : (cEnd.x + pEnd.x) / 2, y: top ? top.y + 18 : (cEnd.y + pEnd.y) / 2 - 6,
        'text-anchor': cEnd.dy ? 'start' : 'middle'})
      label.textContent = text
      g.append(label)
      lines.append(g)
    }

    // Hover a key value: light up every row that shares it, and count matches in all rows.
    canvas.addEventListener('mouseover', ev => {
      const td = ev.target.closest('td.key')
      clear()
      if (!td) return
      const {k, v} = td.dataset
      canvas.classList.add('tracing')
      for (const hit of canvas.querySelectorAll('td.key')) {
        if (hit.dataset.k === k && hit.dataset.v === v) { hit.classList.add('hit'); hit.parentElement.classList.add('hit') }
      }
      for (const g of lines.querySelectorAll('.erd-link')) if (g.dataset.k === k) g.classList.add('hit')
      if (statusEl) statusEl.textContent = trace(k, v, td.dataset.col)
    })
    canvas.addEventListener('mouseleave', clear)
    function clear() {
      canvas.classList.remove('tracing')
      for (const n of canvas.querySelectorAll('.hit')) n.classList.remove('hit')
      if (statusEl) statusEl.textContent = 'Hover a key value to follow it across tables.'
    }
    function trace(k, v, col) {
      const parts = []
      for (const t of data) t.columns.forEach((c, i) => {
        const g = groupOf(t.table, c.column) ?? (c.pk ? t.table + '.' + c.column : null)
        if (g !== k) return
        const count = t.rows.filter(r => r[i] !== null && String(r[i]) === v).length
        parts.push(count + ' in ' + t.table)
      })
      return col + ' = ' + v + ': ' + parts.join(' · ')
    }
  }

  return {
    render,
    setStatus(node) { statusEl = node },
    toggleAll(on) { render(data, {showAll: on}) },
  }
}
