import { PGlite } from '@electric-sql/pglite'
import { runLab } from '../sql-lab.mjs'
await runLab(PGlite, import.meta.url, 'Cinema SQL', {
  count: 60, standalone: true, seed: 'cinema.sql', variant: 'cinema-b.sql'
})
