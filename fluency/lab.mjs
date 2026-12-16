import { PGlite } from '@electric-sql/pglite'
import { runLab } from '../sql-lab.mjs'
await runLab(PGlite, import.meta.url, '7–10 · Mixed SQL', {
  count: 40, seed: 'shop.sql', variant: 'shop-b.sql'
})
