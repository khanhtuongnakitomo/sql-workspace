import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'

const here = fileURLToPath(new URL('.', import.meta.url))
const read = path => readFileSync(resolve(here, path), 'utf8')
const tasks = JSON.parse(read('exercises.json')).map((q,i)=>({...q,id:i+1}))
const demo = {id:0, file:'00_playground.sql', title:'Playground'}
const [mode='list', target] = process.argv.slice(2)
const single = [demo,...tasks].find(q=> target && (
  (/^\d+$/.test(target) && Number(target)===q.id) ||
  resolve(here,q.file)===resolve(target) || q.file===target ||
  (target==='final' && q.file==='final.sql')))
const title = q => String(q.id).padStart(2,'0')+'  '+q.title+'  |  '+q.file
const blank = s => !s.replace(/^\s*--.*$/gm,'').trim()
if (mode==='list') {
  for (const q of tasks) console.log(blank(read(q.file))?'[ ]':'[written]',title(q))
  process.exit()
}
if ((target && !single) || !['hint','answer','grade','run','test'].includes(mode) ||
    (['answer','hint'].includes(mode) && !single?.id)) {
  console.error('Select a Lecture 7 exercise, save it, then retry. For example: node lab.mjs hint 3')
  process.exit(1)
}
if (mode==='hint'||mode==='answer') {
  console.log(title(single),'\n'+single.question+'\n')
  console.log(mode==='hint'?single.hint:single.sql+'\n\n'+single.why)
  process.exit()
}
if (single===demo && mode==='grade') {
  console.log('The playground is ungraded. Start with warmups/01_all.sql.')
  process.exit()
}

const seed = `
CREATE TABLE drinks(drink_name text PRIMARY KEY, price numeric(6,2) NOT NULL,
  country text NOT NULL, category text NOT NULL);
INSERT INTO drinks VALUES
 ('mocha',7,'Italy','coffee'),('latte',5,'Italy','coffee'),('flat white',6,'Australia','coffee'),
 ('black',6,'Australia','coffee'),('matcha',4,'Japan','tea'),('mint',3,'Italy','tea'),
 ('cortado',8,'Spain','coffee'),('short',3,'Spain','coffee'),('iced',6,'Australia','tea');
CREATE TABLE specials(drink_name text REFERENCES drinks, note text);
INSERT INTO specials VALUES ('mint', NULL),('latte',''),('black','No milk'),('iced',NULL);
CREATE VIEW coffee_menu AS SELECT drink_name,price,country FROM drinks WHERE category='coffee';`
const variant = `
UPDATE drinks SET price=9 WHERE drink_name='flat white';
UPDATE drinks SET country='Spain' WHERE drink_name='flat white';
INSERT INTO drinks VALUES ('vanilla',8,'Japan','coffee'),('milk',8,'Japan','coffee'),
 ('solo',4,'France','tea'),('apple',4,'Italy','tea'),('test',4.01,'France','coffee'),
 ('Americano',8.02,'Japan','coffee'),('Amber',3.75,'Italy','tea'),('tea',6,'France','tea'),
 ('cold',5,'Australia','coffee'),('ristretto',4,'Australia','coffee'),
 ('long black',5.50,'Canada','coffee'),('doppio',6.50,'Canada','coffee');
INSERT INTO specials VALUES ('solo',''), ('test',NULL), ('apple','Seasonal');`
const dbs=[]
async function query(i,sql) {
  if (!dbs[i]) {
    const db=dbs[i]=new PGlite()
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
const list=single?[single]:mode==='run'?[demo]:tasks
for (const q of list) {
  console.log('\n'+title(q))
  const sql=mode==='test'?q.sql:read(q.file)
  if (blank(sql)) { empty++; console.log('Unanswered. Type SQL under the comments and save.'); continue }
  try {
    if (mode==='run') { display(await query(0,sql)); passed++; continue }
    let ok=true
    for (const i of [0,1]) {
      const expected=await query(i,q.sql)
      const actual=await query(i,sql)
      const ordered=/ORDER BY/i.test(q.sql)
      if (mode==='test') {
        if (q.id===4 && i===1) {
          const wrong=await query(i,'SELECT drink_name,price FROM drinks WHERE price <= 5')
          if (!difference(wrong,expected,false)) throw Error('Missing fractional price below 6')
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
