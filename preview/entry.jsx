import React from 'react'
import { createRoot } from 'react-dom/client'
import css from '../src/client/styles.css'
import { Workbench } from '../src/client/app.jsx'
import leadSmelting from '../data/lead-smelting.json'

const params = new URLSearchParams(location.search)
const stage = Math.max(0, Math.min(7, Number(params.get('stage') || 0)))
const cutaway = params.get('cutaway') === '1'
const drawer = params.get('drawer') === '1'

const course = { ...leadSmelting, updatedAt: new Date().toISOString(), version: 1 }
const summary = {
  id: course.id,
  title: course.title,
  subject: course.subject,
  badge: course.badge,
  context: course.context,
  stageCount: course.stages.length,
  scene: course.scene.kind,
  updatedAt: course.updatedAt,
}

// Host handlers return payloads. The real DSH gateway wraps them once.
async function handleRequest(input) {
  if (input.op === 'init' || input.op === 'list') {
    return { courses: [summary], activeId: course.id, directory: '/tmp/chem-viz', version: 'preview' }
  }
  if (input.op === 'course') return { course }
  if (input.op === 'generate') {
    return { message: '预览模式：已生成。', course, courses: [summary] }
  }
  return { error: { code: 'preview', message: '预览模式不支持这个操作。' } }
}

const scope = {
  remote: {
    chemViz: {
      async request(input) {
        return { ok: true, value: await handleRequest(input) }
      },
    },
  },
}

const style = document.createElement('style')
style.textContent = `${css}
html, body, #root { width: 100%; height: 100%; margin: 0; }
body { background: #dce4e6; overflow: hidden; }
`
document.head.append(style)

createRoot(document.getElementById('root')).render(
  <Workbench scope={scope} initialStage={stage} initialCutaway={cutaway} initialDrawer={drawer} />,
)
