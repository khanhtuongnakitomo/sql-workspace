import { PGlite } from '@electric-sql/pglite'
import { runLab } from '../sql-lab.mjs'
await runLab(PGlite,import.meta.url,10)
