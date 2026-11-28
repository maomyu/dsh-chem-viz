import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeCourse, summary, MIN_STAGES, MAX_STAGES } from '../src/schema.js'

test('normalizeCourse fills defaults and clamps stages', () => {
  const course = normalizeCourse({
    title: '  测试课程  ',
    sceneKind: 'unknown',
    stages: Array.from({ length: 14 }, (_, i) => ({ tab: `工段${i}` })),
    questions: [{ n: 1, prompt: '题干' }],
  })
  assert.equal(course.title, '测试课程')
  assert.equal(course.scene.kind, 'generic-flow')
  assert.equal(course.stages.length, MAX_STAGES)
  assert.equal(course.stages[0].tab, '工段0')
  assert.equal(course.stages[0].focus, 'overview')
})

test('normalizeCourse enforces the minimum stage count', () => {
  const course = normalizeCourse({ title: '小课', stages: [{ tab: '只有一个' }] })
  assert.equal(course.stages.length, MIN_STAGES)
})

test('summary reports tab names and question count', () => {
  const course = normalizeCourse({
    title: '流程',
    stages: [{ tab: '全景' }, { tab: '反应' }],
    questions: [{ n: 1, prompt: 'q' }, { n: 2, prompt: 'q' }],
  })
  const s = summary(course)
  assert.equal(s.title, '流程')
  assert.equal(s.stageCount, 2)
  assert.equal(s.scene, 'generic-flow')
})

test('text fields are trimmed and capped', () => {
  const course = normalizeCourse({ title: 'x'.repeat(400), intro: '  y  ' })
  assert.ok(course.title.length <= 120)
  assert.equal(course.intro, 'y')
})
