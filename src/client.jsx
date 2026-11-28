import React from 'react'
import { PACKAGE, SERVICE, descriptors } from './typert.js'
import css from './client/styles.css'
import { Workbench, Icon } from './client/app.jsx'

export const inject = ['slots', 'remote']
export { Icon }

const PANEL = 'chem-viz'

class PanelBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('CHEM_VIZ_PANEL_FAILED', error && (error.stack || error.message || String(error)), info)
  }

  render() {
    if (this.state.error) {
      return React.createElement('div', {
        style: {
          width: '100%', height: '100%', minHeight: 420, padding: 32,
          background: '#f7f4ec', color: '#1f2a32', font: '14px/1.6 -apple-system, "PingFang SC", sans-serif',
          overflow: 'auto', whiteSpace: 'pre-wrap',
        },
      },
      React.createElement('b', null, '化学可视化加载失败'),
      React.createElement('div', { style: { marginTop: 8, color: '#8a3b2e' } }, String(this.state.error?.stack || this.state.error?.message || this.state.error)),
      React.createElement('button', {
        type: 'button',
        style: { marginTop: 16, padding: '8px 16px', borderRadius: 8, border: '1px solid #c9c2b2', background: '#fff', cursor: 'pointer' },
        onClick: () => this.setState({ error: null }),
      }, '重试'))
    }
    return this.props.children
  }
}

async function install(ctx) {
  const style = document.createElement('style')
  style.dataset.chemViz = 'true'
  style.textContent = css
  document.head.append(style)
  ctx.effect(() => () => style.remove())

  const unmount = await ctx.remote.$mount({ package: PACKAGE, descriptors })
  const mounted = ctx.inject(['remote.' + SERVICE], scoped => {
    scoped.effect(() => scoped.slots.inject('sidebar.panellist', () => scoped.slots.register({
      name: 'sidebar.panellist',
      id: PANEL,
      label: '化学可视化',
      order: 48,
    }, Icon)), 'chem-viz: sidebar')
    scoped.effect(() => scoped.slots.inject('main', () => scoped.slots.register({
      name: 'main',
      key: PANEL,
    }, () => <PanelBoundary><Workbench scope={scoped} /></PanelBoundary>)), 'chem-viz: main')
  })

  try {
    await mounted
  } catch (error) {
    console.error('CHEM_VIZ_INSTALL_FAILED', error && (error.stack || error.message || String(error)))
    await mounted.dispose?.()
    await unmount?.()
    throw error
  }

  return async () => {
    await mounted.dispose?.()
    await unmount?.()
  }
}

install.inject = inject
export const apply = install
export default install
