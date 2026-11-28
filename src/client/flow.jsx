import React from 'react'

function nodeWidth(label) {
  return Math.max(46, Math.min(88, String(label).length * 11 + 16))
}

export function FlowDiagram({ flow, activeTab, activeNodeId, onPick }) {
  if (!flow?.nodes?.length) return null
  const nodes = flow.nodes.map(node => ({ ...node, w: nodeWidth(node.label), h: 34 }))
  const byId = new Map(nodes.map(n => [n.id, n]))
  const toPoint = n => ({ x: (n.x / 100) * 606 + 44, y: (n.y / 100) * 146 + 20 })
  const active = nodes.find(n => n.id === activeNodeId) || nodes.find(n => String(n.label).includes(activeTab) || String(activeTab).includes(n.label))
  const mainIds = [...new Set((flow.edges || []).filter(e => !e.kind || e.kind === 'main').flatMap(e => [e.from, e.to]))]
  const mainNodes = mainIds.length ? mainIds.map(id => byId.get(id)).filter(Boolean) : nodes

  function edgePath(edge) {
    const a = byId.get(edge.from)
    const b = byId.get(edge.to)
    if (!a || !b) return null
    const pa = toPoint(a)
    const pb = toPoint(b)
    if (Math.abs(pa.y - pb.y) < 12) {
      return `M ${pa.x + a.w / 2} ${pa.y} L ${pb.x - b.w / 2} ${pb.y}`
    }
    const midY = (pa.y + pb.y) / 2
    return `M ${pa.x} ${pa.y + a.h / 2} L ${pa.x} ${midY} L ${pb.x} ${midY} L ${pb.x} ${pb.y - b.h / 2}`
  }

  return (
    <>
    <ol className="chem-flow-summary" aria-label="工艺主流程">
      {mainNodes.map((node, index) => <li key={node.id}><button type="button" className={active?.id === node.id ? 'is-active' : ''} onClick={() => onPick?.(node.label, node.id)}><span>{String(index + 1).padStart(2, '0')}</span>{node.label}</button></li>)}
    </ol>
    <details className="chem-flow-details">
      <summary>查看物料与循环图</summary>
      <div className="chem-flow-scroll">
    <svg className="chem-flow" viewBox="0 0 700 186" role="group" aria-label="工艺流程图，可横向滚动">
      <defs>
        <marker id="chem-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#6f7a80" />
        </marker>
        <marker id="chem-arrow-active" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#d98a12" />
        </marker>
      </defs>
      {(flow.edges || []).map(edge => {
        const path = edgePath(edge)
        if (!path) return null
        const activeEdge = active && (edge.from === active.id || edge.to === active.id)
        return (
          <path
            key={edge.id || `${edge.from}-${edge.to}`}
            d={path}
            className={'chem-flow__edge' + (edge.kind === 'circulation' ? ' is-loop' : '') + (activeEdge ? ' is-active' : '')}
            markerEnd={activeEdge ? 'url(#chem-arrow-active)' : 'url(#chem-arrow)'}
          />
        )
      })}
      {nodes.map(node => {
        const p = toPoint(node)
        const isActive = active?.id === node.id
        return (
          <g
            key={node.id}
            className={'chem-flow__node' + (isActive ? ' is-active' : '') + (node.kind === 'side' ? ' is-side' : '')}
            transform={`translate(${p.x - node.w / 2}, ${p.y - node.h / 2})`}
            onClick={() => onPick?.(node.label, node.id)}
            onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onPick?.(node.label, node.id)
              }
            }}
            role="button"
            aria-label={`查看${node.label}`}
            tabIndex={0}
          >
            <rect width={node.w} height={node.h} rx="6" />
            <text x={node.w / 2} y={node.h / 2 + 5} textAnchor="middle">{node.label}</text>
          </g>
        )
      })}
    </svg>
      </div>
    </details>
    </>
  )
}
