// Each clone gets its own blank answer files. Existing drafts always take priority.
import {existsSync, mkdirSync, writeFileSync} from 'node:fs'
import {resolve, dirname} from 'node:path'
import {SETS, practice} from './core.mjs'

for (const set of SETS) {
  for (const q of set.questions) {
    const file = resolve(practice, set.dir, q.file)
    if (existsSync(file)) continue
    mkdirSync(dirname(file), {recursive: true})
    const title = q.id ? String(q.id).padStart(2, '0') + ' · ' + q.title : q.title
    const lines = [title, ...q.question.split(/\r?\n/), '', 'Write one read-only SQL query below.']
    try {
      writeFileSync(file, lines.map(s => '-- ' + s).join('\n') + '\n', {flag: 'wx'})
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
  }
}
