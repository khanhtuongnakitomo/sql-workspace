import {test, after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import * as core from './core.mjs'
import './prepare.mjs'

after(() => core.closeAll())

test('every set loads with numbered questions', () => {
  assert.equal(core.SETS.length, 6)
  assert.equal(core.SETS.reduce((total,s) => total + s.questions.length - 1, 0), 180)
  const fluency = core.findSet('fluency')
  assert.equal(fluency.questions.length, 41)
  const cinema = core.findSet('cinema')
  for (const level of ['easy','medium','hard','challenge']) {
    assert.equal(cinema.questions.filter(q => q.level === level).length, 15)
  }
  for (const ids of Object.values(cinema.rounds)) {
    assert.equal(new Set(ids).size, 7)
    assert.equal(new Set(ids.map(id => core.findQuestion(cinema, id).level)).size, 4)
  }
})

test('every graded question has two distinct hints, an explained solution and relevant tables', () => {
  for (const set of core.SETS) for (const q of set.questions.filter(q => q.id)) {
    const key = set.id + '/' + q.file
    for (const value of [q.clue, q.hint, q.why, q.sql]) assert.ok(value?.trim(), key)
    assert.notEqual(q.clue, q.hint, key)
    assert.ok(q.uses.length, key)
  }
  assert.deepEqual(core.findQuestion(core.findSet('fluency'), 1).uses, ['products'])
})

test('splitting and joining leaves every file unchanged', () => {
  for (const set of core.SETS) for (const q of set.questions) {
    const text = readFileSync(resolve(core.practice, set.dir, q.file), 'utf8')
    const parts = core.splitFile(text)
    const again = core.joinFile(parts)
    // Only the trailing whitespace may be normalised.
    assert.equal(again.trimEnd(), text.trimEnd(), set.id + ' ' + q.file)
    assert.equal(core.isBlank(again), core.isBlank(text))
  }
})

for (const set of core.SETS) {
  test(set.id + ': reference solutions pass and a wrong query fails', async () => {
    for (const q of set.questions.filter(q => q.id)) {
      const good = await core.mark(set, q, q.sql)
      assert.equal(good.passed, true, q.file + ': ' + good.message)
      const bad = await core.mark(set, q, 'SELECT 1 AS wrong')
      assert.equal(bad.passed, false, q.file)
    }
  })
}

test('read-only: writes are refused', async () => {
  const r = await core.run(core.findSet('fluency'), "DELETE FROM drinks")
  assert.match(r.error.message, /read-only/)
})

test('errors carry a position', async () => {
  const r = await core.run(core.findSet('fluency'), 'SELECT nope FROM drinks')
  assert.ok(r.error.position > 0)
})

test('cinema previews preserve local showtimes and test two different schedules', async () => {
  const cinema = core.findSet('cinema')
  const query = 'SELECT starts_at, price FROM screenings WHERE screening_id=101'
  const a = await core.run(cinema, query, 0), b = await core.run(cinema, query, 1)
  assert.deepEqual(a.rows, [['2026-01-30 18:00:00', '12.00']])
  assert.deepEqual(b.rows, [['2026-01-30 18:00:00', '13.50']])
  const result = await core.mark(cinema, core.findQuestion(cinema, 1),
    'SELECT movie_id, title FROM movies WHERE movie_id <= 10 ORDER BY movie_id')
  assert.deepEqual(result.results.map(r => r.ok), [true, false])
})

test('cinema reference output handles repeat buyers and sold-out screenings', async () => {
  const cinema = core.findSet('cinema')
  const run = id => core.run(cinema, core.findQuestion(cinema, id).sql)
  assert.deepEqual((await run(19)).rows[0].map(Number), [101, 3, 2, 6])
  assert.deepEqual((await run(60)).rows.map(r => r.map(Number)), [[102, 6, 8], [104, 12, 5]])
})
