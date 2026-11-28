import React, { useEffect } from 'react'
import { FlowDiagram } from './flow.jsx'

function AnswerBox({ question }) {
  return (
    <div className="chem-answer">
      <div className="chem-answer__head">参考答案</div>
      <div className="chem-answer__body">{question.answer ? <p className="chem-answer__text">{question.answer}</p> : null}</div>
      {question.explain ? <p className="chem-answer__explain">{question.explain}</p> : null}
    </div>
  )
}

export function KnowledgeCard({ course, stage, stageIndex, cardRef, onSelectStage, onPickFlow }) {
  const scrollTo = stage?.cardScroll || 'top'
  useEffect(() => {
    const el = cardRef.current
    if (!el || !course) return
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    if (scrollTo === 'top' || !/^question\d+$/u.test(scrollTo)) {
      el.scrollTo({ top: 0, behavior })
      return
    }
    const n = Number(scrollTo.replace('question', ''))
    const target = el.querySelector(`[data-question="${n}"]`)
    if (target) {
      const top = el.scrollTop + target.getBoundingClientRect().top - el.getBoundingClientRect().top - 12
      el.scrollTo({ top, behavior })
    }
  }, [course?.id, stageIndex, scrollTo, cardRef, course])

  if (!course) {
    return <aside className="chem-card" ref={cardRef}><div className="chem-card__empty">正在载入课程…</div></aside>
  }

  const activeQuestion = new Set(stage?.questionRefs || [])
  const stageTabs = new Map((course.stages || []).map((s, i) => [s.id, { tab: s.tab, index: i }]))
  const nodes = course.flow?.nodes || []
  const edges = course.flow?.edges || []
  const directStage = node => node && course.stages.find(s => s.id === node.id || s.focus === node.id || s.tab === node.label || s.title?.includes(node.label) || s.chips?.some(chip => chip.label === node.label))
  function stageForNode(node) {
    const direct = directStage(node)
    if (direct) return direct
    const incoming = edges.filter(edge => edge.to === node.id)
    // Feedstocks belong to the first physical stage; side products belong to
    // the process that produces them, even when their labels differ.
    if (!incoming.length) return course.stages.find(s => s.focus !== 'overview')
    for (const edge of incoming) {
      const source = directStage(nodes.find(n => n.id === edge.from))
      if (source) return source
    }
    return null
  }

  return (
    <aside className="chem-card" ref={cardRef} aria-label="知识点讲解">
      <header className="chem-card__header">
        <div className="chem-card__meta">
          <span className="chem-badge">{course.badge || '知识点'}</span>
          {course.context ? <span className="chem-context">{course.context}</span> : <span className="chem-context">{course.subject || '化学'} · 可视化</span>}
        </div>
        <h1 className="chem-title">{course.title}</h1>
        {course.subtitle ? <p className="chem-subtitle">{course.subtitle}</p> : null}
        <span className="chem-stage-chip">
          <i className="chem-stage-chip__dot" />
          当前工段 · {stage?.tab || course.stages?.[0]?.tab}
        </span>
      </header>

      <section className="chem-section chem-section--intro">
        {course.intro ? <p className="chem-intro">{course.intro}</p> : null}
        <div className="chem-flow-box">
          <FlowDiagram flow={course.flow} activeTab={stage?.tab} activeNodeId={nodes.find(node => stageForNode(node) === stage)?.id} onPick={(label, id) => {
            const stageItem = stageForNode(nodes.find(node => node.id === id))
            if (stageItem) onSelectStage?.(course.stages.indexOf(stageItem))
            else onPickFlow?.(label)
          }} />
        </div>
      </section>

      {course.known?.length ? (
        <section className="chem-section chem-section--known">
          <h2 className="chem-section__title">已知 / 关键数据</h2>
          <ul className="chem-known">
            {course.known.map((item, i) => <li key={i}>{item}</li>)}
          </ul>
        </section>
      ) : null}

      {course.questions?.length ? (
        <section className="chem-section chem-section--questions">
          <h2 className="chem-section__title">分步追问</h2>
          <div className="chem-questions">
            {course.questions.map(question => {
              const active = activeQuestion.has(question.n)
              const linked = (question.stages || []).map(id => stageTabs.get(id)).filter(Boolean)
              return (
                <article key={question.n} className={'chem-question' + (active ? ' is-active' : '')} data-question={question.n}>
                  <div className="chem-question__number">{question.n}</div>
                  <div className="chem-question__main">
                    <p className="chem-question__prompt">{question.prompt}</p>
                    {question.options?.length ? (
                      <ul className="chem-question__options">
                        {question.options.map((option, i) => <li key={i}>{option}</li>)}
                      </ul>
                    ) : null}
                    {linked.length ? (
                      <div className="chem-question__stages">
                        <span className="chem-question__stages-label">对应工段</span>
                        {linked.map(item => (
                          <button key={item.tab} type="button" className="chem-mini-btn" onClick={() => onSelectStage?.(item.index)}>
                            {item.tab}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {active ? <AnswerBox question={question} /> : null}
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      ) : (
        <section className="chem-section">
          <h2 className="chem-section__title">本工段讲解</h2>
          {stage?.body?.map((paragraph, i) => <p key={i} className="chem-body-p">{paragraph}</p>)}
        </section>
      )}

      <footer className="chem-card__footer">
        <span>{course.sourceLabel || '对话生成 · 可在右侧 AI 抽屉里继续修改'}</span>
        <span>{stage?.title}</span>
      </footer>
    </aside>
  )
}
