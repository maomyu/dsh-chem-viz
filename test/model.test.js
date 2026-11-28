import test from 'node:test'
import assert from 'node:assert/strict'
import { lastJsonBlock } from '../src/model.js'

test('lastJsonBlock picks the last fenced JSON block', () => {
  const raw = '说明\n```json\n{"a":1}\n```\n中间\n```json\n{"b":2}\n```\n结束'
  assert.deepEqual(lastJsonBlock(raw).value, { b: 2 })
})

test('lastJsonBlock falls back to a bare object', () => {
  assert.deepEqual(lastJsonBlock('前缀 {"ok":true}').value, { ok: true })
  assert.deepEqual(lastJsonBlock('前缀 {"ok":true} 后缀').value, { ok: true })
  assert.equal(lastJsonBlock('没有 JSON').value, null)
})
