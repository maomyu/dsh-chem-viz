import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { CourseStore, resolveDirectory } from './store.js'
import { normalizeCourse, summary } from './schema.js'
import { createModelCaller } from './model.js'
import { createGenerator } from './generator.js'
import { createChemVizTool } from './tools.js'
import { SERVICE } from './typert.js'

const VERSION = '0.1.6'

function publicError(error, fallback = '化学可视化暂时无法完成这项操作。') {
  return {
    error: {
      code: typeof error?.code === 'string' ? error.code : 'unavailable',
      message: typeof error?.message === 'string' && error.message.trim() ? error.message.trim().slice(0, 500) : fallback,
    },
  }
}

export default class ChemViz extends TypertRemoteService {
  static inject = ['agents']

  constructor(ctx, config) {
    super(ctx, SERVICE)
    this.ctx = ctx
    this.config = config || {}
    this.store = new CourseStore(resolveDirectory(this.config))
    this.store.logger = ctx.logger
    this.callModel = createModelCaller({
      llm: () => { try { return ctx.get?.('llm') } catch { return undefined } },
      defaultModel: () => { try { return ctx.get?.('agentDefaultModel') } catch { return undefined } },
    })
    this.generator = createGenerator({ callModel: this.callModel, store: this.store, logger: ctx.logger })
    this.tool = createChemVizTool(this)
    this.ready = this.init()
  }

  async init() {
    await this.store.ensure()
    this.installTools()
    this.installPrompt()
    this.ctx.logger?.info?.('chem-viz %s ready: %d course(s) in %s', VERSION, this.store.courses.length, this.store.directory)
  }

  installTools() {
    const root = this.ctx
    if (!root?.inject) return
    const register = agent => {
      const tools = agent?.ctx?.tools
      if (!tools?.register) return
      try {
        if (tools.get?.(this.tool.name, agent)) return
        tools.register(this.tool)
      } catch (error) {
        root.logger?.warn?.('chem-viz: tool mount failed (%s)', error?.message ?? error)
      }
    }
    root.effect(() => {
      const scope = root.inject(['tools', 'agents'], inner => {
        for (const agent of inner.agents.list()) register(agent)
        inner.on('agent/created', ({ agent }) => register(agent))
      })
      return () => scope.dispose()
    }, 'chem-viz: tools')
  }

  installPrompt() {
    const root = this.ctx
    if (!root?.inject) return
    root.effect(() => {
      const scope = root.inject(['systemPrompt'], inner => {
        inner.systemPrompt.context({
          name: 'chem-viz:routing',
          order: 236,
          interpolate: false,
          text: () => '用户要把化学知识点做成可视化/3D 工艺课件，或修改已有的化学可视化课程时，调用 `chem_viz` 工具：生成走 op=generate（prompt 用用户原话），修改走 op=update。生成后提醒用户打开左侧栏「化学可视化」查看，不要在聊天里复述课程 JSON。',
        })
      })
      return () => scope.dispose()
    }, 'chem-viz: prompt')
  }

  async requireReady() {
    await this.ready
    await this.store.ensure()
  }

  publicCourses() {
    return this.store.list()
  }

  async request(input = {}) {
    const op = String(input.op || 'init')
    try {
      await this.requireReady()
      if (op === 'init' || op === 'list') {
        return { courses: this.publicCourses(), activeId: this.store.first()?.id ?? null, directory: this.store.directory, version: VERSION }
      }
      if (op === 'course') {
        const course = this.store.get(String(input.id || '')) || this.store.first()
        if (!course) throw Object.assign(new Error('还没有课程'), { code: 'missing' })
        return { course }
      }
      if (op === 'generate') {
        const base = input.id ? this.store.get(String(input.id)) : null
        const result = await this.generator.generate({
          prompt: String(input.prompt || ''),
          base: input.mode === 'revise' ? base : null,
          mode: input.mode === 'revise' ? 'revise' : 'create',
        })
        return { message: result.message, course: result.course, courses: this.publicCourses() }
      }
      if (op === 'remove') {
        const removed = await this.store.remove(String(input.id || ''))
        return { removed, courses: this.publicCourses(), activeId: this.store.first()?.id ?? null }
      }
      if (op === 'status') {
        let model = ''
        try {
          const selection = this.ctx.get?.('agentDefaultModel')?.currentSelection?.()
          model = selection?.model || selection?.provider || ''
        } catch {}
        return { courses: this.publicCourses(), model, directory: this.store.directory, version: VERSION }
      }
      throw Object.assign(new Error(`未知操作：${op}`), { code: 'bad-op' })
    } catch (error) {
      return publicError(error)
    }
  }

  /* ------------------------------------------------------------------ tools */

  async toolList() {
    await this.requireReady()
    const courses = this.publicCourses()
    if (!courses.length) return '还没有课程。'
    return courses.map((c, i) => `${i + 1}. ${c.title}（id=${c.id}，${c.stageCount} 个工段，${c.scene}）`).join('\n')
  }

  async toolGet(courseId) {
    await this.requireReady()
    const course = (courseId && this.store.get(String(courseId))) || this.store.first()
    if (!course) return '还没有课程。'
    return [
      `课程：${course.title}（id=${course.id}）`,
      `副题：${course.subtitle}`,
      `工段：${course.stages.map(s => s.tab).join(' / ')}`,
      `追问：${course.questions.length} 条`,
      '打开左侧栏「化学可视化」可查看 3D 场景与讲解。',
    ].join('\n')
  }

  async toolGenerate(prompt) {
    await this.requireReady()
    if (!String(prompt || '').trim()) return '请告诉我要做的知识点。'
    const result = await this.generator.generate({ prompt: String(prompt), mode: 'create' })
    return `${result.message}\n已生成《${result.course.title}》（id=${result.course.id}，${result.course.stages.length} 个工段）。打开左侧栏「化学可视化」查看。`
  }

  async toolUpdate(courseId, instruction) {
    await this.requireReady()
    const base = (courseId && this.store.get(String(courseId))) || this.store.first()
    if (!base) return '还没有课程，先用 op=generate 生成一门。'
    if (!String(instruction || '').trim()) return '请告诉我要改什么。'
    const result = await this.generator.generate({ prompt: String(instruction), base, mode: 'revise' })
    return `${result.message}\n已更新《${result.course.title}》（id=${result.course.id}）。打开左侧栏「化学可视化」查看。`
  }

  async toolRemove(courseId) {
    await this.requireReady()
    const id = String(courseId || this.store.first()?.id || '')
    if (!id) return '还没有课程。'
    const removed = await this.store.remove(id)
    return removed ? `已删除课程 ${id}。` : `没找到课程 ${id}。`
  }

  /* ---------------------------------------------------------------- helpers */

  async saveCourse(raw) {
    await this.requireReady()
    const next = normalizeCourse(raw, { id: raw?.id })
    const saved = await this.store.save(next)
    return summary(saved)
  }
}
