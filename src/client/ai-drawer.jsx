import React, { useEffect, useRef, useState } from 'react'

const START = [
  '用一句话告诉我要做什么化学可视化。例如：',
  '“把钠与水反应做成 6 个工段：取钠、加水、酚酞变红、收集气体、验纯、结论，重点讲氧化还原。”',
  '“在炼铅课件的还原工段加一条追问，并解释为什么不用炭。”',
]

export function AiDrawer({ open, onClose, api, course, onResult }) {
  const [messages, setMessages] = useState(START.map((text, i) => ({ role: i === 0 ? 'system' : 'hint', text })))
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState(course ? 'revise' : 'create')
  const listRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => { setMode(course ? 'revise' : 'create') }, [course?.id])
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => inputRef.current?.focus(), 120)
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => { clearTimeout(timer); window.removeEventListener('keydown', onKey) }
  }, [open, onClose])
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, busy])

  async function send() {
    const prompt = input.trim()
    if (!prompt || busy) return
    if (mode === 'revise' && !course) {
      setMessages(list => [...list, { role: 'assistant', text: '当前没有选中的课程，先新建一门。' }])
      return
    }
    setBusy(true)
    setInput('')
    setMessages(list => [...list, { role: 'user', text: prompt }])
    try {
      const result = await api.request({
        op: 'generate',
        mode,
        id: mode === 'revise' ? course?.id : undefined,
        prompt,
      })
      setMessages(list => [...list, { role: 'assistant', text: result.message || '已生成。' }, {
        role: 'done',
        text: `已${mode === 'revise' ? '更新' : '生成'}《${result.course.title}》 · ${result.course.stages.length} 个工段`,
      }])
      onResult?.(result.course, result.courses)
    } catch (error) {
      setMessages(list => [...list, { role: 'error', text: error?.message || '生成失败，请稍后再试。' }])
    } finally {
      setBusy(false)
    }
  }

  if (!open) return null

  return (
    <aside className={'chem-drawer' + (open ? ' is-open' : '')} aria-hidden={!open}>
      <header className="chem-drawer__head">
        <div>
          <div className="chem-drawer__title">AI 生成可视化</div>
          <div className="chem-drawer__sub">描述一个知识点，或继续完善这门课。</div>
        </div>
        <button type="button" className="chem-icon-btn" onClick={onClose} aria-label="关闭">×</button>
      </header>
      <div className="chem-drawer__mode">
        <button type="button" className={mode === 'revise' ? 'is-active' : ''} onClick={() => setMode('revise')} disabled={!course}>修改当前课程</button>
        <button type="button" className={mode === 'create' ? 'is-active' : ''} onClick={() => setMode('create')}>新建课程</button>
      </div>
      <div className="chem-drawer__messages" ref={listRef}>
        {messages.map((message, i) => (
          <div key={i} className={`chem-msg chem-msg--${message.role}`}>
            {message.role === 'system' ? <span className="chem-msg__avatar">AI</span> : null}
            <p>{message.text}</p>
          </div>
        ))}
        {busy ? (
          <div className="chem-msg chem-msg--assistant">
            <span className="chem-msg__avatar">AI</span>
            <p className="chem-typing"><i /><i /><i /></p>
          </div>
        ) : null}
      </div>
      <div className="chem-drawer__compose">
        <textarea
          ref={inputRef}
          value={input}
          onChange={event => setInput(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              send()
            }
          }}
          aria-label="课程生成或修改要求"
          placeholder={mode === 'revise' ? '例如：把还原工段换成用炭还原，并补一条追问' : '例如：把铁的吸氧腐蚀做成 5 个工段，重点讲电极反应'}
          rows={3}
          disabled={busy}
        />
        <button type="button" className="chem-send" onClick={send} disabled={busy || !input.trim()}>
          {busy ? '生成中…' : '生成'}
        </button>
      </div>
    </aside>
  )
}
