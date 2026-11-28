/**
 * One-shot calls to DSH's current default chat model, copied from the proven
 * pattern in dsh-image-workbench. No DSH session is created.
 */
const DEFAULT_TIMEOUT_MS = 120_000

export function createModelCaller(deps) {
  return async function callModel({ system, text, purpose, maxTokens = 6000, timeoutMs = DEFAULT_TIMEOUT_MS, signal }) {
    const llm = deps.llm()
    if (!llm?.prepareCall) throw new Error('DSH 的模型服务不可用。')
    const selection = deps.defaultModel()?.currentSelection?.()
    if (!selection?.provider || !selection?.model) throw new Error('DSH 还没有设置默认对话模型。')

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new Error('模型响应超时')), timeoutMs)
    const onAbort = () => controller.abort(signal?.reason)
    signal?.addEventListener?.('abort', onAbort, { once: true })
    try {
      const { createUserMessage, BlockAssembler } = await import('@deepseek-ai/dsh-llm')
      const call = await llm.prepareCall({ provider: selection.provider, model: selection.model, maxTokens }, controller.signal)
      const options = {
        ...call.config,
        system,
        messages: [createUserMessage({ content: [{ type: 'text', text }], source: { kind: `chem-viz-${purpose || 'generate'}` } })],
        purpose: `chem-viz-${purpose || 'generate'}`,
        signal: controller.signal,
      }
      const assembler = new BlockAssembler()
      for await (const chunk of call.stream(options)) assembler.push(chunk)
      const finish = assembler.finish
      if (finish?.kind === 'error' || finish?.kind === 'aborted') throw new Error(finish.failure?.message || '模型调用失败')
      return assembler.blocks().filter(block => block.type === 'text').map(block => block.text).join('\n')
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener?.('abort', onAbort)
    }
  }
}

function parseJsonCandidate(text) {
  const raw = String(text || '').trim()
  if (!raw) return null
  const attempts = [raw]
  // Tolerate common model slips: trailing commas and full-width quotes.
  const cleaned = raw
    .replace(/[“”]/gu, '"')
    .replace(/,\s*([}\]])/gu, '$1')
  if (cleaned !== raw) attempts.push(cleaned)
  for (const candidate of attempts) {
    try {
      const value = JSON.parse(candidate)
      if (value && typeof value === 'object') return value
    } catch {}
  }
  return null
}

function balancedObjects(source) {
  const found = []
  for (let start = source.indexOf('{'); start >= 0; start = source.indexOf('{', start + 1)) {
    let depth = 0
    let inString = false
    let escaped = false
    for (let i = start; i < source.length; i += 1) {
      const ch = source[i]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') inString = true
      else if (ch === '{') depth += 1
      else if (ch === '}') {
        depth -= 1
        if (depth === 0) {
          found.push(source.slice(start, i + 1))
          break
        }
      }
    }
  }
  return found
}

/** Pull the last valid JSON block out of a model reply. */
export function lastJsonBlock(raw) {
  const source = String(raw || '')
  const fences = [...source.matchAll(/```(?:json)?\s*([\s\S]*?)```/giu)]
  if (fences.length) {
    for (let index = fences.length - 1; index >= 0; index -= 1) {
      const value = parseJsonCandidate(fences[index][1])
      if (value) {
        const message = (source.slice(0, fences[index].index) + source.slice(fences[index].index + fences[index][0].length)).trim()
        return { message, value }
      }
    }
  }
  const candidates = balancedObjects(source)
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const value = parseJsonCandidate(candidates[index])
    if (value) {
      const at = source.lastIndexOf(candidates[index])
      return { message: (source.slice(0, at) + source.slice(at + candidates[index].length)).trim(), value }
    }
  }
  return { message: source.trim(), value: null }
}
