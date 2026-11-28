import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CourseStore } from '../src/store.js'

test('CourseStore seeds once and persists courses', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'chem-viz-'))
  try {
    const store = new CourseStore(dir)
    const courses = await store.ensure()
    assert.ok(courses.length >= 1)
    const seedId = courses[0].id
    assert.equal((await store.get(seedId)).id, seedId)

    const saved = await store.save({ title: '新课程', stages: [{ tab: '全景' }] })
    const again = new CourseStore(dir)
    const reloaded = await again.ensure()
    assert.ok(reloaded.some(c => c.id === saved.id))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
