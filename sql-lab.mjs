import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'

export async function runLab(PGlite, url, lecture, options = {}) {
  const here = fileURLToPath(new URL('.', url))
  const read = path => readFileSync(resolve(here, path), 'utf8')
  const tasks = JSON.parse(read('exercises.json')).map((q,i)=>({...q,id:i+1}))
  const demo = {id:0, file:'00_playground.sql', title:'Playground'}
  console.log(options.standalone ? lecture : 'Lecture '+lecture)
  const [mode='list', target] = process.argv.slice(2)
  const single = [demo,...tasks].find(q=> target && (
    (/^\d+$/.test(target) && Number(target)===q.id) ||
    resolve(here,q.file)===resolve(target) || q.file===target ||
    (target==='final' && q.file==='final.sql')))
  const title = q => String(q.id).padStart(2,'0')+'  '+q.title+'  |  '+q.file
  const blank = s => !s.replace(/^\s*--.*$/gm,'').trim()
  const levels = [...new Set(tasks.map(q=>q.level).filter(Boolean))]
  const level = levels.includes(target) ? target : null
  const pool = level ? tasks.filter(q=>q.level===level) : tasks
  if (levels.length && (mode==='pick'||mode==='round')) {
    if (target && (!level || mode==='round')) {
      console.error('Use pick with '+levels.join(', ')+' or round without arguments.')
      process.exit(1)
    }
    const draw = group => {
      const fresh = group.filter(q=>blank(read(q.file)))
      const choices = fresh.length ? fresh : group
      const q = choices[Math.floor(Math.random()*choices.length)]
      console.log('\n'+(fresh.length?'New':'Review')+' | '+title(q))
      console.log(q.question+'\n'+resolve(here,q.file)+':1')
      console.log('node lab.mjs grade '+q.id)
    }
    if (mode==='pick') draw(pool)
    else for (const name of levels) draw(tasks.filter(q=>q.level===name))
    return
  }
  if (mode==='list') {
    for (const q of pool) console.log(blank(read(q.file))?'[ ]':'[written]',title(q))
    process.exit()
  }
  if ((target && !single && !(level && mode==='grade')) || !['hint','answer','grade','run','test'].includes(mode) ||
      (['answer','hint'].includes(mode) && !single?.id)) {
    console.error('Select an exercise for this lecture, save it, then retry. For example: node lab.mjs hint 3')
    process.exit(1)
  }
  if (mode==='hint'||mode==='answer') {
    console.log(title(single),'\n'+single.question+'\n')
    console.log(mode==='hint'?single.hint:single.sql+'\n\n'+single.why)
    process.exit()
  }
  if (single===demo && mode==='grade') {
    console.log('The playground is ungraded. Open '+tasks[0].file+'.')
    process.exit()
  }

  const seed = (options.standalone ? '' : read('../cafe.sql')+'\n')+(options.seed ? read(options.seed) : '')
  const variant = (options.standalone ? '' : read('../cafe-b.sql')+'\n')+(options.variant ? read(options.variant) : '')
  const dbs=[]
  async function query(i,sql) {
    if (!dbs[i]) {
      const db=dbs[i]=new PGlite({parsers: {1082: s => s, 1114: s => s}})
      await db.exec(seed+(i?variant:''))
    }
    return dbs[i].transaction(async tx=>{
      await tx.exec("SET TRANSACTION READ ONLY; SET LOCAL statement_timeout='4s'")
      const result=await tx.query(sql,[],{rowMode:'array'})
      return {names:result.fields.map(f=>f.name),rows:result.rows}
    })
  }
  function display(result) {
    console.log(result.names.join(' | '), '  ('+result.rows.length+' rows)')
    if (result.rows.length) console.table(result.rows.slice(0,25).map(row=>
      Object.fromEntries(row.map((v,i)=>[result.names[i],v]))))
  }
  function difference(actual,expected,ordered) {
    if (!equal(actual.names,expected.names)) return 'Check column names and their order.'
    if (actual.rows.length!==expected.rows.length) return 'Check the number of rows, filters and duplicates.'
    const keys=result=>result.rows.map(row=>JSON.stringify(row.map(v=>{
      if(v===null) return null
      const s=String(v)
      return /^-?\d+\.\d+$/.test(s)?s.replace(/0+$/,'').replace(/\.$/,''):s
    })))
    const a=keys(actual), b=keys(expected)
    if (equal(a,b)) return ''
    if (!equal(a.sort(),b.sort())) return 'Check values, boundaries and calculations.'
    return ordered?'The rows match. Check ORDER BY and tie breakers.':''
  }
  let passed=0, empty=0
  if (mode==='test') {
    if (tasks.length!==(options.count??20) || new Set(tasks.map(q=>q.file)).size!==tasks.length) throw Error('Invalid exercise list')

  }
  const list=single?[single]:mode==='run'?[demo]:pool
  for (const q of list) {
    console.log('\n'+title(q))
    const source=read(q.file)
    const sql=mode==='test'?q.sql:source
    if (blank(sql)) { empty++; console.log('Unanswered. Type SQL under the comments and save.'); continue }
    try {
      if (mode==='run') { display(await query(0,sql)); passed++; continue }
      let ok=true
      for (const i of [0,1]) {
        const expected=await query(i,q.sql)
        const actual=await query(i,sql)
        const ordered=/ORDER BY/i.test(q.sql)
        if (mode==='test') {
          if (i===0 && q.wrong) {
            const wrong=await query(i,q.wrong)
            if (!difference(wrong,expected,ordered)) throw Error('Counterexample passed: '+q.file)
          }
          const negative=await query(i,'SELECT 1 AS wrong')
          if (!expected.rows.length || !difference(negative,expected,ordered) ||
              !difference({...expected,rows:[]},expected,ordered) ||
              (ordered && expected.rows.length>1 && !difference({...expected,rows:[...expected.rows].reverse()},expected,true))) {
            throw Error('Check the grader and fixture for '+q.file)
          }
        }
        const msg=difference(actual,expected,ordered)
        if (msg) {
          console.log('Dataset '+(i?'B':'A')+' | '+msg)
          console.log('Expected'); display(expected)
          console.log('Your result'); display(actual)
          ok=false
          break
        }
      }
      if (ok) { passed++; console.log('PASS | A and B') }
      else console.log('Try node lab.mjs hint '+q.id)
    } catch(e) {
      const before=sql.slice(0,Number(e.position)-1)
      if (e.position) console.log(q.file+':'+before.split('\n').length+':'+(before.length-before.lastIndexOf('\n')))
      console.log(e.message,e.hint||'')
      if (q.id) console.log('Syntax help: node lab.mjs hint '+q.id)
    }
  }
  for (const db of dbs) await db.close()
  if (mode!=='run') console.log('\n'+passed+'/'+list.length+' passed | '+empty+' unanswered')
  if (passed+empty<list.length || (single && empty)) process.exitCode=1

}
