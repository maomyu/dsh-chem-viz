import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { KnowledgeCard } from './knowledge.jsx'
import { AiDrawer } from './ai-drawer.jsx'
import { createWorld } from '../scene/world.js'
import { createApi } from './api.js'

function message(error) {
  return error?.message || String(error || '未知错误')
}

function ControlIcon({ name }) {
  const paths = {
    play: 'M7 4.5 16 10 7 15.5Z', pause: 'M7 5v10M13 5v10',
    cut: 'M10 2.5v15M7 4H4v12h3M13 4h3v12h-3M10 7h6M10 13h6',
    reset: 'M4 8a6 6 0 1 1 1 7M4 3v5h5',
    full: 'M7 3H3v4M13 3h4v4M17 13v4h-4M7 17H3v-4',
    edit: 'm12 4 4 4M4 12l9-9 4 4-9 9-5 1Z',
  }
  return <svg className="chem-control-icon" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

export function Icon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8.2 2.8h3.6M9.2 2.8v4.1L4.6 14a2.2 2.2 0 0 0 1.9 3.3h7a2.2 2.2 0 0 0 1.9-3.3L10.8 6.9V2.8" />
      <path d="M6.4 12.2h7.2" />
      <circle cx="8.4" cy="14.4" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="11.8" cy="15.1" r="0.55" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function Workbench({ scope, initialStage = 0, initialCutaway = false, initialDrawer = false }) {
  const api = useMemo(() => createApi(scope), [scope])
  const [booted, setBooted] = useState(false)
  const [courses, setCourses] = useState([])
  const [course, setCourse] = useState(null)
  const [stageIndex, setStageIndex] = useState(initialStage)
  const [running, setRunning] = useState(false)
  const [cutaway, setCutaway] = useState(initialCutaway)
  const [drawer, setDrawer] = useState(initialDrawer)
  const [error, setError] = useState('')
  const [sceneError, setSceneError] = useState('')
  const [sceneAttempt, setSceneAttempt] = useState(0)
  const [toast, setToast] = useState('')
  const [fullscreen, setFullscreen] = useState(false)
  const rootRef = useRef(null)
  const sceneHostRef = useRef(null)
  const overlayRef = useRef(null)
  const cardRef = useRef(null)
  const worldRef = useRef(null)
  const aiButtonRef = useRef(null)
  const runningRef = useRef(false)
  const stageRef = useRef(0)
  const courseRef = useRef(null)
  const loadSeq = useRef(0)
  const firstLoadRef = useRef(true)

  const stage = course?.stages?.[stageIndex] || course?.stages?.[0]

  const loadCourse = useCallback(async (id, options = {}) => {
    const seq = ++loadSeq.current
    try {
      const result = await api.request({ op: 'course', id })
      if (seq !== loadSeq.current) return
      setCourse(result.course)
      courseRef.current = result.course
      if (!options.keepStage) {
        const start = firstLoadRef.current ? initialStage : 0
        setStageIndex(start)
        stageRef.current = start
        setRunning(false)
        runningRef.current = false
        firstLoadRef.current = false
      }
      setError('')
    } catch (reason) {
      if (seq === loadSeq.current) setError(message(reason))
    }
  }, [api])

  const refresh = useCallback(async (initial = false) => {
    try {
      const result = await api.request({ op: 'init' })
      setCourses(result.courses)
      setBooted(true)
      setError('')
      const wanted = courseRef.current?.id && result.courses.some(item => item.id === courseRef.current.id) ? courseRef.current.id : result.activeId
      if (wanted && (!courseRef.current || courseRef.current.id !== wanted)) await loadCourse(wanted)
      else if (initial) await loadCourse(wanted)
    } catch (reason) {
      setBooted(true)
      setError(message(reason))
    }
  }, [api, loadCourse])

  useEffect(() => { refresh(true) }, [refresh])

  // Poll for courses created by the chat agent's chem_viz tool.
  useEffect(() => {
    const timer = setInterval(() => {
      api.request({ op: 'list' }).then(result => {
        setCourses(result.courses)
        const current = courseRef.current
        if (!current) return
        const next = result.courses.find(item => item.id === current.id)
        if (!next) return
        if (next.updatedAt && next.updatedAt !== current.updatedAt) loadCourse(current.id, { keepStage: true })
      }).catch(() => {})
    }, 3000)
    return () => clearInterval(timer)
  }, [api, loadCourse])

  // Create the Three.js world once the DOM exists.
  // Wait for the booted shell: the loading branch renders no scene host, so a
  // one-shot mount effect would see null refs and never run again.
  useEffect(() => {
    if (!booted) return
    if (!sceneHostRef.current || !overlayRef.current) return
    let world
    try {
      world = createWorld({
        container: sceneHostRef.current,
        overlay: overlayRef.current,
        safeInset: () => 16,
      })
      worldRef.current = world
      setSceneError('')
    } catch (error) {
      console.error('CHEM_VIZ_SCENE_FAILED', error && (error.stack || error.message || String(error)))
      setSceneError(message(error))
      return
    }
    return () => {
      world?.dispose()
      worldRef.current = null
    }
  }, [booted, sceneAttempt])

  useEffect(() => {
    const world = worldRef.current
    if (!world || !course) return
    world.setCourse(course)
  }, [course, booted, sceneAttempt])

  useEffect(() => {
    const world = worldRef.current
    if (!world || !course || !stage) return
    world.setStage(stage, stageIndex, course)
  }, [course, stage, stageIndex, booted, sceneAttempt])

  useEffect(() => {
    if (!booted) return
    worldRef.current?.setCutaway(cutaway)
  }, [cutaway, booted, sceneAttempt, course])

  useEffect(() => {
    worldRef.current?.setRunning(running)
  }, [running, booted, sceneAttempt])

  useEffect(() => { stageRef.current = stageIndex }, [stageIndex])
  useEffect(() => { runningRef.current = running }, [running])

  // Full-line run: advance a stage every 2.6s and loop.
  useEffect(() => {
    if (!running || !course?.stages?.length) return
    const timer = setInterval(() => {
      const total = courseRef.current?.stages?.length || 0
      if (!total) return
      setStageIndex(current => (current + 1) % total)
    }, 2600)
    return () => clearInterval(timer)
  }, [running, course?.id, course?.stages?.length])

  const selectStage = useCallback((index, { auto = false } = {}) => {
    if (!courseRef.current) return
    const total = courseRef.current.stages.length
    const next = Math.max(0, Math.min(total - 1, index))
    setStageIndex(next)
    if (!auto) setRunning(false)
  }, [])

  useEffect(() => {
    function onKey(event) {
      const tag = event.target?.tagName?.toLowerCase()
      if (event.defaultPrevented || tag === 'input' || tag === 'textarea' || event.target?.isContentEditable
        || event.target?.closest?.('button, select, [role="button"], [role="tab"]')) return
      if (/^[1-8]$/u.test(event.key)) {
        event.preventDefault()
        selectStage(Number(event.key) - 1)
      } else if (event.key === ' ') {
        event.preventDefault()
        setRunning(value => !value)
      } else if (event.key.toLowerCase() === 'r') {
        selectStage(0)
      } else if (event.key.toLowerCase() === 'c') {
        setCutaway(value => !value)
      } else if (event.key.toLowerCase() === 'f') {
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectStage])

  useEffect(() => {
    function onFullscreen() { setFullscreen(Boolean(document.fullscreenElement)) }
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => document.removeEventListener('fullscreenchange', onFullscreen)
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  function toggleFullscreen() {
    const host = rootRef.current
    if (!host) return
    if (document.fullscreenElement) document.exitFullscreen?.()
    else host.requestFullscreen?.().catch(() => {})
  }

  function onCourseSelect(event) {
    const id = event.target.value
    if (id === '__new') {
      setDrawer(true)
      return
    }
    loadCourse(id)
  }

  function onGenerated(nextCourse, nextCourses) {
    setCourses(nextCourses || courses)
    setCourse(nextCourse)
    courseRef.current = nextCourse
    setStageIndex(0)
    setRunning(false)
    setToast(`已更新《${nextCourse.title}》`)
    setTimeout(() => refresh(), 50)
  }

  const closeDrawer = useCallback(() => { setDrawer(false); aiButtonRef.current?.focus() }, [])

  function onStageKey(event) {
    const buttons = [...event.currentTarget.querySelectorAll('[role="tab"]')]
    const current = buttons.indexOf(event.target)
    if (current < 0) return
    let next
    if (event.key === 'ArrowRight') next = (current + 1) % buttons.length
    else if (event.key === 'ArrowLeft') next = (current - 1 + buttons.length) % buttons.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = buttons.length - 1
    else return
    event.preventDefault()
    selectStage(next)
    buttons[next].focus()
    buttons[next].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  if (!booted && !error) {
    return <div className="chem-shell"><div className="chem-root chem-root--loading"><div className="chem-loading" role="status"><Icon size={30} /><b>化学可视化</b><span>正在准备课程与三维场景</span><i /></div></div></div>
  }

  return (
    <div className={'chem-shell' + (fullscreen ? ' is-fullscreen' : '')} ref={rootRef}>
    <main className="chem-root" aria-label="化学可视化课件">
      <section className="chem-scene" aria-label="可旋转的三维工艺模型">
        <div className="chem-scene__host" ref={sceneHostRef} />
        <div className="chem-overlay" ref={overlayRef} />
        <div className="chem-shade" aria-hidden="true" />
        <div className={'chem-scene__status' + (running ? ' is-running' : '')}><i />{running ? '流程演示中' : '三维工艺模型'}</div>
        <div className="chem-scene__hint">拖动旋转<span>·</span>滚轮缩放</div>
      </section>

      <div className="chem-card-holder">
        <KnowledgeCard
          course={course}
          stage={stage}
          stageIndex={stageIndex}
          cardRef={cardRef}
          onSelectStage={index => selectStage(index)}
        />
      </div>

      <header className="chem-top">
        <div className="chem-brand"><span className="chem-brand__mark"><Icon size={22} /></span><span><b>化学可视化</b><small>在场景中理解反应</small></span></div>
        <div className="chem-top__left">
          <select className="chem-course-select" value={course?.id || ''} onChange={onCourseSelect} aria-label="切换课程">
            {courses.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            {course && !courses.some(item => item.id === course.id) ? <option value={course.id}>{course.title}</option> : null}
            <option value="__new">＋ 新建课程…</option>
          </select>
          <span className="chem-top__count">{course ? `${String(stageIndex + 1).padStart(2, '0')} / ${String(course.stages.length).padStart(2, '0')}` : '未选择课程'}</span>
        </div>
        <div className="chem-top__right">
          <button type="button" className="chem-ai-btn" ref={aiButtonRef} aria-expanded={drawer} onClick={() => setDrawer(value => !value)}>
            <ControlIcon name="edit" /> AI 生成
          </button>
          <button type="button" className="chem-ghost-btn" onClick={() => refresh()} title="刷新课程列表">刷新</button>
        </div>
      </header>

      <div className="chem-bottom">
        {stage?.equation ? <div className="chem-equation"><span>反应路径</span><p>{stage.equation}</p></div> : null}
        <div className="chem-caption">
          <span className="chem-caption__tag">{stage?.tab || '全景'}</span>
          <p>{stage?.caption || stage?.body?.[0] || ''}</p>
        </div>
        <div className="chem-toolbar">
          <div className="chem-tabs" role="tablist" aria-label="工段" onKeyDown={onStageKey}>
            {(course?.stages || []).map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={index === stageIndex}
                tabIndex={index === stageIndex ? 0 : -1}
                className={'chem-tab' + (index === stageIndex ? ' is-active' : '')}
                onClick={() => selectStage(index)}
              >
                <span className="chem-tab__number">{String(index + 1).padStart(2, '0')}</span>{item.tab}
              </button>
            ))}
          </div>
          <div className="chem-controls">
            <button type="button" className={'chem-run' + (running ? ' is-running' : '')} onClick={() => setRunning(value => !value)} disabled={!course}>
              <ControlIcon name={running ? 'pause' : 'play'} />{running ? '暂停演示' : '演示流程'}
            </button>
            <button type="button" className={'chem-ctrl' + (cutaway ? ' is-active' : '')} aria-pressed={cutaway} onClick={() => setCutaway(value => !value)} disabled={!course}>
              <ControlIcon name="cut" />剖切
            </button>
            <button type="button" className="chem-ctrl" onClick={() => { selectStage(0); worldRef.current?.reset() }} disabled={!course}>
              <ControlIcon name="reset" />重置
            </button>
            <button type="button" className="chem-ctrl" onClick={toggleFullscreen} disabled={!course}>
              <ControlIcon name="full" />{fullscreen ? '退出' : '全屏'}
            </button>
            <span className="chem-controls__hint"><kbd>1–8</kbd> 切换 <kbd>空格</kbd> 演示</span>
          </div>
        </div>
      </div>

      <AiDrawer open={drawer} onClose={closeDrawer} api={api} course={course} onResult={onGenerated} />

      {error ? (
        <div className="chem-error" role="alert">
          <b>没能打开课程</b>
          <span>{error}</span>
          <button type="button" onClick={() => refresh()}>重试</button>
        </div>
      ) : null}
      {sceneError && !error ? (
        <div className="chem-error" role="alert">
          <b>3D 场景加载失败</b>
          <span>{sceneError}</span>
          <button type="button" onClick={() => setSceneAttempt(value => value + 1)}>重试场景</button>
        </div>
      ) : null}
      {toast ? <div className="chem-toast">{toast}</div> : null}
      {!courses.length && booted && !error ? (
        <div className="chem-empty">
          <div className="chem-empty__card">
            <div className="chem-empty__title">还没有课程</div>
            <p>用一句话生成第一门化学可视化，或者直接对 DSH 对话说「把……做成化学可视化」。</p>
            <button type="button" onClick={() => setDrawer(true)}>✦ AI 生成一门课程</button>
          </div>
        </div>
      ) : null}
    </main>
    </div>
  )
}
