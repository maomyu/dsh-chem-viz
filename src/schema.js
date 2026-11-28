/**
 * Course schema + normalisation.
 *
 * One course = the whole "left knowledge card + right 3D scene + bottom stages"
 * payload. The agent/LLM only ever sees this shape, so everything is clamped
 * here before it reaches disk or the renderer.
 */

export const MAX_TEXT = 1200
export const MAX_STAGES = 10
export const MIN_STAGES = 2

const STAGE_DEFAULT_TAB = ['全景', '工段一', '工段二', '工段三', '工段四', '工段五', '工段六', '工段七', '工段八', '工段九']
const SCENE_KINDS = ['lead-smelting', 'generic-flow']
const FOCUSES = ['overview', 'storage', 'oxidation', 'leaching', 'precipitation', 'reduction', 'regeneration', 'product', 'reactor', 'tank', 'column', 'furnace', 'silo', 'warehouse', 'mixer', 'separator']
const CARD_SCROLLS = ['top', 'question1', 'question2', 'question3', 'question4', 'question5', 'question6']

export function text(value, max = MAX_TEXT) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export function list(value, max, each) {
  return Array.isArray(value) ? value.map(item => text(item, each)).filter(Boolean).slice(0, max) : []
}

function slug(value, fallback) {
  const s = String(value ?? '').toLowerCase().trim().replace(/[^a-z0-9_-]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 48)
  return s || fallback
}

function numberIn(value, min, max, fallback) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

export function newCourseId(seed = 'course') {
  const stamp = Date.now().toString(36)
  return `${slug(seed, 'course')}-${stamp}`
}

export function blankQuestion(n) {
  return { n, prompt: '', options: [], answer: '', explain: '', stages: [] }
}

/** Normalise a raw course. `previous` supplies defaults for a revision. */
export function normalizeCourse(raw, { id, previous } = {}) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const base = previous && typeof previous === 'object' ? previous : {}
  const meta = source.meta && typeof source.meta === 'object' ? source.meta : source
  const courseId = slug(id || source.id || base.id || newCourseId('chem'), 'course')
  const title = text(meta.title || base.title || '未命名化学可视化', 80)
  const stagesRaw = Array.isArray(source.stages) ? source.stages : (Array.isArray(base.stages) ? base.stages : [])
  const questionsRaw = Array.isArray(source.questions) ? source.questions : (Array.isArray(base.questions) ? base.questions : [])

  const questions = questionsRaw.slice(0, 8).map((q, i) => ({
    n: Number(q?.n) || i + 1,
    prompt: text(q?.prompt, 600),
    options: list(q?.options, 6, 200),
    answer: text(q?.answer, 400),
    explain: text(q?.explain, 1200),
    stages: list(q?.stages, 6, 40),
  }))

  const stages = stagesRaw.slice(0, MAX_STAGES).map((s, i) => {
    const focus = FOCUSES.includes(s?.focus) ? s.focus : (i === 0 ? 'overview' : 'reactor')
    return {
      id: slug(s?.id, `stage-${i + 1}`),
      tab: text(s?.tab, 12) || STAGE_DEFAULT_TAB[i] || `工段${i + 1}`,
      title: text(s?.title, 80) || text(s?.tab, 24) || `工段 ${i + 1}`,
      focus,
      chips: Array.isArray(s?.chips)
        ? s.chips.slice(0, 5).map(c => ({ label: text(c?.label, 30), detail: text(c?.detail, 60) })).filter(c => c.label)
        : [],
      equation: text(s?.equation, 260),
      body: list(s?.body, 6, 700),
      caption: text(s?.caption, 320),
      questionRefs: Array.isArray(s?.questionRefs) ? s.questionRefs.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= 8).slice(0, 3) : [],
      cardScroll: CARD_SCROLLS.includes(s?.cardScroll) ? s.cardScroll : 'top',
      runLabel: text(s?.runLabel, 12) || '全选运行',
    }
  })

  // Always guarantee an overview stage first; otherwise the scene has no home frame.
  if (!stages.length) {
    stages.push({
      id: 'overview', tab: '全景', title, focus: 'overview', chips: [], equation: '', body: [text(source.intro, 700)],
      caption: text(source.intro, 240), questionRefs: [], cardScroll: 'top', runLabel: '全选运行',
    })
  } else if (stages[0].focus !== 'overview') {
    stages.unshift({
      id: 'overview', tab: '全景', title: title, focus: 'overview', chips: [], equation: '',
      body: [text(meta.intro || base.intro, 700)].filter(Boolean),
      caption: text(meta.intro || base.intro, 240), questionRefs: [], cardScroll: 'top', runLabel: '全选运行',
    })
  }
  const seen = new Set()
  const cleanStages = stages.filter(s => (seen.has(s.id) ? false : (seen.add(s.id), true)))
  if (cleanStages.length < MIN_STAGES) {
    cleanStages.push({
      id: 'detail', tab: '要点', title: '关键知识点', focus: 'reactor', chips: [], equation: '', body: [''], caption: '', questionRefs: [], cardScroll: 'top', runLabel: '全选运行',
    })
  }

  const kind = SCENE_KINDS.includes(source.scene?.kind) ? source.scene.kind : (base.scene?.kind || 'generic-flow')
  const flow = normalizeFlow(source.flow || base.flow)
  const known = list(source.known || base.known, 6, 500)

  return {
    id: courseId,
    version: 1,
    updatedAt: new Date().toISOString(),
    scene: { kind },
    subject: text(meta.subject || base.subject, 16) || '化学',
    badge: text(meta.badge || base.badge, 16) || '知识点',
    context: text(meta.context || base.context, 60),
    title,
    subtitle: text(meta.subtitle || base.subtitle, 120),
    intro: text(meta.intro || base.intro, 700),
    flow,
    known,
    questions,
    stages: cleanStages,
    sourceLabel: text(meta.sourceLabel || base.sourceLabel, 120),
  }
}

function normalizeFlow(flow) {
  const f = flow && typeof flow === 'object' ? flow : {}
  const nodes = Array.isArray(f.nodes) ? f.nodes.slice(0, 14).map((n, i) => ({
    id: slug(n?.id, `n${i + 1}`),
    label: text(n?.label, 20),
    x: numberIn(n?.x, 0, 100, 10 + i * 12),
    y: numberIn(n?.y, 0, 100, 50),
    kind: n?.kind === 'side' ? 'side' : 'main',
  })).filter(n => n.label) : []
  const edges = Array.isArray(f.edges) ? f.edges.slice(0, 24).map((e, i) => ({
    id: slug(e?.id, `e${i + 1}`),
    from: slug(e?.from, ''),
    to: slug(e?.to, ''),
    label: text(e?.label, 24),
    kind: ['main', 'feed', 'side', 'circulation'].includes(e?.kind) ? e.kind : 'main',
  })).filter(e => e.from && e.to) : []
  return { nodes, edges }
}

export function summary(course) {
  return {
    id: course.id,
    title: course.title,
    subject: course.subject,
    badge: course.badge,
    context: course.context,
    stageCount: course.stages.length,
    scene: course.scene.kind,
    updatedAt: course.updatedAt,
  }
}

export function assertCourse(input) {
  const course = normalizeCourse(input)
  if (!course.title) throw new Error('课程缺少标题')
  return course
}
