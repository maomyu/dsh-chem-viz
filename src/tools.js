import { defineTool } from '@deepseek-ai/dsh-tools'

const textOutput = {
  schema: { type: 'string' },
  render: (args, value) => [{ type: 'text', text: String(value ?? '') }],
}

const OPS = ['list', 'get', 'generate', 'update', 'remove']

/**
 * One tool for the whole workflow. The plugin owns the scene and the course
 * schema; the ordinary chat agent only needs to pass the user's sentence.
 */
export function createChemVizTool(studio) {
  return defineTool({
    name: 'chem_viz',
    description:
      '化学可视化插件：把一个化学知识点做成「左文右景」的可剖切 3D 工艺课件，或修改已有课件。用户说「把这个知识点做成可视化」「做成 3D 工艺流程图」「改一下这个化学课件」「在化学可视化里加一个工段/方程/追问」时用它。op=list 列出已有课程；op=get 取一门课程；op=generate 用一句自然语言生成新课程（prompt 传用户原话，不要自己编 JSON）；op=update 用一句话修改已有课程（courseId + instruction）；op=remove 删除。生成后告诉用户打开左侧栏「化学可视化」查看，不要复述整份课程。',
    parameters: {
      op: { type: 'string', enum: OPS, description: '要做的操作。' },
      prompt: { type: 'string', description: 'op=generate 时用户的原话，例如「把钠与水反应做成 6 个工段的可视化，重点讲氧化还原和酚酞变红」。' },
      courseId: { type: 'string', description: 'op=get/update/remove 时的课程 id；省略时用当前/第一门课程。' },
      instruction: { type: 'string', description: 'op=update 时用户要求怎么改，例如「把还原工段的方程式改成用炭还原，并加一条追问」。' },
    },
    output: textOutput,
    async execute(args) {
      const input = args ?? {}
      try {
        if (input.op === 'list') return await studio.toolList()
        if (input.op === 'get') return await studio.toolGet(input.courseId)
        if (input.op === 'generate') return await studio.toolGenerate(input.prompt)
        if (input.op === 'update') return await studio.toolUpdate(input.courseId, input.instruction)
        if (input.op === 'remove') return await studio.toolRemove(input.courseId)
        return '未知操作。'
      } catch (error) {
        return `没能完成：${error?.message ?? error}`
      }
    },
  })
}
