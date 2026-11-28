import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CourseStore } from '../src/store.js'
import { createGenerator } from '../src/generator.js'

const SAMPLE = {
  title: '电解饱和食盐水',
  subtitle: '阳极氧化、阴极还原与离子交换膜',
  intro: '通电后阳极产生氯气，阴极产生氢气和氢氧化钠。',
  scene: { kind: 'generic-flow' },
  stages: [
    { id: 'overview', tab: '全景', focus: 'overview', caption: '电解槽总览', body: ['饱和食盐水进入电解槽。'] },
    { id: 'anode', tab: '阳极', focus: 'reactor', caption: '阳极产生氯气', equation: '2Cl⁻ − 2e⁻ = Cl₂↑', body: ['Cl⁻ 在阳极失电子。'] },
    { id: 'cathode', tab: '阴极', focus: 'tank', caption: '阴极产生氢气', equation: '2H₂O + 2e⁻ = H₂↑ + 2OH⁻', body: ['水在阴极得电子。'] },
    { id: 'membrane', tab: '离子膜', focus: 'column', caption: '阳离子交换膜阻止 OH⁻ 迁移', body: ['只允许 Na⁺ 通过。'] },
    { id: 'product', tab: '产物', focus: 'product', caption: '收集氯气、氢气和烧碱', body: ['三种产物分别收集。'] },
  ],
  questions: [{ n: 1, prompt: '阳极产物是什么？', answer: 'Cl₂', explain: 'Cl⁻ 失电子生成氯气。' }],
  known: ['饱和食盐水'],
}

async function withStore(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'chem-gen-'))
  try { return await fn(new CourseStore(dir), dir) } finally { await rm(dir, { recursive: true, force: true }) }
}

test('generator extracts JSON even when the model adds prose around it', async () => {
  await withStore(async (store) => {
    const generator = createGenerator({
      store,
      callModel: async () => `好的，课程如下：\n\n\`\`\`json\n${JSON.stringify(SAMPLE)}\n\`\`\`\n\n需要调整随时说。`,
    })
    const { course } = await generator.generate({ prompt: '电解食盐水' })
    assert.equal(course.title, '电解饱和食盐水')
    assert.equal(course.stages.length, 5)
  })
})

test('generator retries once when the first reply is unusable', async () => {
  await withStore(async (store) => {
    let calls = 0
    const generator = createGenerator({
      store,
      callModel: async () => {
        calls += 1
        return calls === 1 ? '抱歉，我先解释一下思路……' : `\`\`\`json\n${JSON.stringify(SAMPLE)}\n\`\`\``
      },
    })
    const { course } = await generator.generate({ prompt: '电解食盐水' })
    assert.equal(calls, 2)
    assert.equal(course.stages[0].focus, 'overview')
  })
})

test('generator stores the raw reply when both attempts fail', async () => {
  await withStore(async (store, dir) => {
    const generator = createGenerator({ store, callModel: async () => '不是 JSON' })
    await assert.rejects(() => generator.generate({ prompt: '电解食盐水' }), /两次/)
    const raw = await readFile(join(dir, 'last-raw.txt'), 'utf8')
    assert.equal(raw.trim(), '不是 JSON')
  })
})
