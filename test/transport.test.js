import test from 'node:test'
import assert from 'node:assert/strict'
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createApi } from '../src/client/api.js'

const client = request => createApi({ remote: { chemViz: { request } } })

test('real host payloads survive the DSH gateway wrapper for every operation', async t => {
  // Isolate the host-provided imports; use the actual host and course store.
  const dir = await mkdtemp(join(tmpdir(), 'chem-viz-transport-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  await cp(new URL('../src', import.meta.url), join(dir, 'src'), { recursive: true })
  await cp(new URL('../data', import.meta.url), join(dir, 'data'), { recursive: true })
  await writeFile(join(dir, 'package.json'), '{"type":"module"}')
  for (const [name, source] of Object.entries({
    'dsh-typert-protocol': 'export class TypertRemoteService {}',
    'dsh-tools': 'export const defineTool = value => value',
  })) {
    const dep = join(dir, 'node_modules', '@deepseek-ai', name)
    await mkdir(dep, { recursive: true })
    await writeFile(join(dep, 'package.json'), '{"type":"module","exports":"./index.js"}')
    await writeFile(join(dep, 'index.js'), source)
  }
  const { default: Host } = await import(pathToFileURL(join(dir, 'src/host.js')))
  const { CourseStore } = await import(pathToFileURL(join(dir, 'src/store.js')))
  const host = Object.create(Host.prototype)
  host.ctx = {}
  host.store = new CourseStore(join(dir, 'courses'))
  host.ready = host.store.ensure()
  host.generator = {
    async generate() {
      return { message: '已生成测试课程', course: await host.store.save({ id: 'test', title: '测试课程' }) }
    },
  }
  const api = client(async input => {
    const payload = await host.request(input)
    assert.equal(payload.ok, undefined, 'Host must not add a second transport envelope')
    return { ok: true, value: payload }
  })
  const init = await api.request({ op: 'init' })
  assert.equal(init.courses.length, 1)
  const { course } = await api.request({ op: 'course', id: init.activeId })
  assert.equal(course.title, '硫化铅精矿制高纯铅')
  assert.equal(course.stages.length, 8)
  assert.ok(course.flow.edges.length > 0)
  assert.equal((await api.request({ op: 'list' })).courses.length, 1)
  assert.equal((await api.request({ op: 'status' })).version, '0.1.6')
  const generated = await api.request({ op: 'generate', prompt: '测试' })
  assert.equal(generated.course.title, '测试课程')
  assert.equal(generated.courses.length, 2)
  assert.equal((await api.request({ op: 'remove', id: generated.course.id })).courses.length, 1)
  await assert.rejects(api.request({ op: 'invalid' }), { code: 'bad-op' })
  host.generator.generate = async () => { throw new Error('默认模型暂不可用') }
  await assert.rejects(api.request({ op: 'generate', prompt: '测试' }), /默认模型暂不可用/)
  await host.store.remove(init.activeId)
  assert.deepEqual((await api.request({ op: 'list' })).courses, [])
  await assert.rejects(api.request({ op: 'course' }), { code: 'missing' })
})

test('hot update accepts the legacy double-wrapped host response', async () => {
  const courses = [{ id: 'lead-smelting', title: '炼铅' }]
  const api = client(async () => ({ ok: true, value: { ok: true, value: { courses } } }))
  assert.deepEqual((await api.request({ op: 'init' })).courses, courses)
})

test('transport, host and legacy failures retain their messages', async () => {
  for (const response of [
    { ok: false, error: { code: 'offline', message: '连接断开' } },
    { ok: true, value: { error: { code: 'offline', message: '连接断开' } } },
    { ok: true, value: { ok: false, error: { code: 'offline', message: '连接断开' } } },
  ]) {
    await assert.rejects(client(async () => response).request({ op: 'init' }), { code: 'offline', message: '连接断开' })
  }
  await assert.rejects(client(async () => { throw new Error('网络错误') }).request({ op: 'init' }), { code: 'transport', message: '网络错误' })
})

test('malformed responses fail before undefined arrays enter React state', async () => {
  for (const value of [null, {}, { courses: null }, { courses: 'invalid' }]) {
    await assert.rejects(client(async () => ({ ok: true, value })).request({ op: 'init' }), { code: 'invalid-response' })
  }
  await assert.rejects(client(async () => ({ ok: true, value: { course: {} } })).request({ op: 'course' }), { code: 'invalid-response' })
})
