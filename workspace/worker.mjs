// Holds datasets A and B for one practice set. Runs each query in a read-only transaction.
import {parentPort, workerData} from 'node:worker_threads'
import {PGlite} from '@electric-sql/pglite'

const dbs = []
function open(i) {
  dbs[i] ??= (async () => {
    // Preserve calendar dates and local showtimes without a JS timezone conversion.
    const db = new PGlite({parsers: {1082: s => s, 1114: s => s}})
    await db.exec(workerData.seed + '\n' + (i ? workerData.variant : ''))
    return db
  })()
  return dbs[i]
}

parentPort.on('message', async ({id, dataset, sql}) => {
  try {
    const db = await open(dataset)
    const result = await db.transaction(async tx => {
      await tx.exec("SET TRANSACTION READ ONLY; SET LOCAL statement_timeout='4s'")
      return tx.query(sql, [], {rowMode: 'array'})
    })
    parentPort.postMessage({id, names: result.fields.map(f => f.name), rows: result.rows})
  } catch (e) {
    parentPort.postMessage({id, error: {message: String(e.message || e), hint: e.hint || '', position: e.position || 0}})
  }
})
