/**
 * Conversational course generation.
 *
 * The model returns one complete course JSON in a fenced block. Everything the
 * renderer needs is in that object, so no bespoke scene code is generated at
 * runtime: a course picks one of the two built-in scene templates and supplies
 * its stages/chips/equations.
 */
import { lastJsonBlock } from './model.js'
import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'

const SYSTEM = `你是「化学可视化」插件里的课程设计师。你把用户给的化学知识点，转成一个可以在 DSH 里直接播放的 3D 工艺课件数据。

输出必须是一个完整、合法、无注释的 JSON 对象（放在 \`\`\`json 代码块里），结构如下：
{
  "subject": "化学",
  "badge": "高考真题" | "知识点" | "工艺流程" | "实验",
  "context": "可选，例如 2026 · 湖南卷 · 化学 · 第16题",
  "title": "课程标题，<= 24 字",
  "subtitle": "一句话副题，<= 40 字",
  "intro": "1-3 句导入，<= 160 字",
  "scene": { "kind": "generic-flow" | "lead-smelting" },
  "flow": { "nodes": [{ "id": "a-z0-9", "label": "节点名", "x": 0-100, "y": 0-100, "kind": "main|side" }],
            "edges": [{ "from": "节点id", "to": "节点id", "label": "可选", "kind": "main|feed|side|circulation" }] },
  "known": ["已知条件或关键数据，0-4 条"],
  "stages": [ 2-8 个阶段 ],
  "questions": [ 0-6 个分步追问 ]
}

每个 stage：
{
  "id": "小写英文-连字符",
  "tab": "底部工段名，2-6 字",
  "title": "本工段标题",
  "focus": "overview|storage|oxidation|leaching|precipitation|reduction|regeneration|product|reactor|tank|column|furnace|silo|warehouse|mixer|separator",
  "chips": [{ "label": "设备/物料名，<= 12 字", "detail": "条件/去向，<= 22 字" }],  // 最多 3 个
  "equation": "本工段最重要的一条化学方程式或离子方程式；没有就留空字符串",
  "body": ["讲解 1，<= 160 字", "讲解 2，<= 160 字"],  // 1-4 段
  "caption": "底部旁白，1-2 句，<= 90 字，讲清这一步在发生什么",
  "questionRefs": [2],   // 关联第几个追问（1 起）
  "cardScroll": "top|question1|question2|question3|question4|question5|question6",
  "runLabel": "全选运行"
}

每个 question：
{ "n": 1, "prompt": "题干，<= 120 字", "options": ["a. ..."], "answer": "答案", "explain": "解析，<= 300 字", "stages": ["stage-id"] }

规则：
1. 第一个 stage 必须是 focus="overview" 的全景，tab 用「全景」。其余阶段按反应/分离顺序排列。
2. 场景是工厂/装置流水线：每个阶段 focus 选最接近的设备类型；scene.kind 用 "generic-flow" 除非用户明确要求湖南卷炼铅全流程（才用 "lead-smelting"）。
3. 方程式用 Unicode 上下标（H₂O、SO₄²⁻、CH₄、CO₂），系数配平，电荷配平；不确定的写「（待核对）」，不要编造。
4. 所有讲解要服务于高中化学：讲清价态变化、离子行为、试剂作用、条件为什么这样设、物质去哪了。
5. stage 2-8 个，太多合并；每个阶段都要有 caption 和至少 1 段 body。
6. 只输出 JSON，不要 markdown 标题，不要在 JSON 前后写解释。`

function truncate(value, max) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

const FOCUS_FALLBACK = ['overview', 'reactor', 'tank', 'column', 'furnace', 'separator', 'mixer', 'warehouse']

function defaultFlow(stages) {
  const main = stages.filter(s => s.focus !== 'overview').slice(0, 6)
  const nodes = [{ id: 'overview', label: '原料', x: 4, y: 45, kind: 'main' }, ...main.map((s, i) => ({
    id: s.id, label: s.tab, x: 18 + i * 13, y: 45, kind: 'main',
  })), { id: 'product', label: '产物', x: 18 + main.length * 13, y: 45, kind: 'main' }]
  const edges = nodes.slice(0, -1).map((n, i) => ({ from: n.id, to: nodes[i + 1].id, kind: 'main' }))
  return { nodes, edges }
}

/** Repair a model-proposed course just enough that the renderer cannot crash. */
export function repairCourse(proposed, { base } = {}) {
  const p = proposed && typeof proposed === 'object' ? proposed : {}
  const stages = Array.isArray(p.stages) ? p.stages : []
  const cleaned = stages.slice(0, 8).map((s, i) => ({
    id: String(s?.id || `stage-${i + 1}`).toLowerCase().replace(/[^a-z0-9_-]+/gu, '-').replace(/^-+|-+$/gu, '') || `stage-${i + 1}`,
    tab: truncate(String(s?.tab || (i === 0 ? '全景' : `工段${i + 1}`)), 6),
    title: truncate(String(s?.title || s?.tab || `工段${i + 1}`), 30),
    focus: ['overview', 'storage', 'oxidation', 'leaching', 'precipitation', 'reduction', 'regeneration', 'product', 'reactor', 'tank', 'column', 'furnace', 'silo', 'warehouse', 'mixer', 'separator'].includes(s?.focus) ? s.focus : FOCUS_FALLBACK[Math.min(i, FOCUS_FALLBACK.length - 1)],
    chips: Array.isArray(s?.chips) ? s.chips.slice(0, 3).map(c => ({ label: truncate(String(c?.label || ''), 12), detail: truncate(String(c?.detail || ''), 22) })).filter(c => c.label) : [],
    equation: truncate(String(s?.equation || ''), 200),
    body: Array.isArray(s?.body) ? s.body.slice(0, 4).map(item => truncate(String(item || ''), 180)).filter(Boolean) : [],
    caption: truncate(String(s?.caption || ''), 100),
    questionRefs: Array.isArray(s?.questionRefs) ? s.questionRefs.map(Number).filter(n => n >= 1 && n <= 6) : [],
    cardScroll: 'top',
    runLabel: '全选运行',
  }))
  if (!cleaned.length) throw new Error('模型没有给出可用的阶段数据，请再试一次。')
  if (cleaned[0].focus !== 'overview') cleaned.unshift({ ...cleaned[0], id: 'overview', tab: '全景', title: p.title || '总览', focus: 'overview', chips: [], equation: '', body: [p.intro || ''].filter(Boolean), caption: p.intro || '', questionRefs: [], cardScroll: 'top', runLabel: '全选运行' })

  const questions = Array.isArray(p.questions) ? p.questions.slice(0, 6).map((q, i) => ({
    n: i + 1,
    prompt: truncate(String(q?.prompt || ''), 140),
    options: Array.isArray(q?.options) ? q.options.slice(0, 6).map(x => truncate(String(x), 120)) : [],
    answer: truncate(String(q?.answer || ''), 80),
    explain: truncate(String(q?.explain || ''), 400),
    stages: Array.isArray(q?.stages) ? q.stages.map(String).slice(0, 4) : [],
  })).filter(q => q.prompt) : []

  const flow = p.flow && Array.isArray(p.flow.nodes) && p.flow.nodes.length ? p.flow : defaultFlow(cleaned)
  return {
    id: base?.id,
    subject: truncate(String(p.subject || base?.subject || '化学'), 12),
    badge: truncate(String(p.badge || base?.badge || '知识点'), 12),
    context: truncate(String(p.context || base?.context || ''), 60),
    title: truncate(String(p.title || base?.title || '化学可视化'), 30),
    subtitle: truncate(String(p.subtitle || base?.subtitle || ''), 60),
    intro: truncate(String(p.intro || base?.intro || ''), 200),
    scene: { kind: p.scene?.kind === 'lead-smelting' ? 'lead-smelting' : (base?.scene?.kind || 'generic-flow') },
    flow,
    known: Array.isArray(p.known) ? p.known.slice(0, 4).map(x => truncate(String(x), 300)) : [],
    stages: cleaned,
    questions,
  }
}

export function createGenerator({ callModel, store, logger }) {
  return {
    async generate({ prompt, base, mode = 'create', signal }) {
      const instruction = String(prompt || '').trim()
      if (!instruction) throw new Error('先写一句要生成或修改的知识点。')
      const existing = base ? JSON.stringify(base).slice(0, 12000) : ''
      const user = mode === 'revise' && existing
        ? `当前课程 JSON：\n${existing}\n\n用户这次的修改要求：${instruction}\n\n在保留用户没有要求改动的部分的前提下，输出完整的修改后课程 JSON。`
        : `用户想做的化学可视化：${instruction}\n\n请生成完整课程 JSON。`
      const call = async (extra = '') => callModel({
        system: SYSTEM + (extra ? `\n\n补充要求：${extra}` : ''),
        text: user,
        purpose: mode === 'revise' ? 'revise' : 'create',
        maxTokens: 9000,
        signal,
      })
      let raw = await call()
      let parsed = lastJsonBlock(raw)
      if (!parsed.value) {
        try { await writeFile(join(store.directory, 'last-raw.txt'), String(raw), 'utf8') } catch {}
        raw = await call('上一次输出不是合法 JSON（可能被截断或夹了多余文字）。这次只输出一个 ```json 代码块；stages 最多 6 个，每个 stage 的 body 最多 2 段、每段不超过 60 字；questions 最多 3 个；不要在 JSON 前后写任何解释。')
        parsed = lastJsonBlock(raw)
      }
      const { message, value } = parsed
      if (!value) {
        try { await writeFile(join(store.directory, 'last-raw.txt'), String(raw), 'utf8') } catch {}
        throw new Error('模型两次都没有给出可解析的课程 JSON（已把原始输出存到 ~/.dsh/chem-viz/last-raw.txt，方便排查）。')
      }
      const repaired = repairCourse(value, { base })
      const course = await store.save(repaired)
      logger?.info?.('chem-viz generated course %s', course.id)
      return { course, message: String(message || '').trim() || (mode === 'revise' ? '已按你的要求更新。' : '已生成新的课程。') }
    },
  }
}
