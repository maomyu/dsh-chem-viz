import * as THREE from 'three'
import { createPalette } from './materials.js'
import {
  box, cyl, sphere, ladder, railingRect, makeSilo, makeAutoclave, makeTank, makeColumn,
  makeFurnace, makeRegeneration, makeWarehouse, makeIngots, makeCoolingTower, makeChimney,
  makeBuilding, makePipeRun, makeFenceLine, makeTree, makePile, makeTruck,
} from './parts.js'

const SKY = 0xdde6e9
const GROUND = 0xb8b2a1

const VIEWS = {
  overview: { target: [4, 8, 0], radius: 110, azimuth: 28, elevation: 23 },
  storage: { target: [-27, 8, -4], radius: 40, azimuth: 30, elevation: 22 },
  oxidation: { target: [-8.5, 5, 1.5], radius: 36, azimuth: 2, elevation: 10 },
  leaching: { target: [5, 8, 2], radius: 40, azimuth: 22, elevation: 20 },
  precipitation: { target: [18, 9, -4], radius: 39, azimuth: 24, elevation: 19 },
  reduction: { target: [30, 8, 2], radius: 36, azimuth: 18, elevation: 18 },
  regeneration: { target: [12, 6, 14], radius: 36, azimuth: 30, elevation: 22 },
  product: { target: [37, 5, 15], radius: 35, azimuth: 34, elevation: 20 },
  reactor: { target: [0, 5, 0], radius: 24, azimuth: 20, elevation: 18 },
  tank: { target: [0, 6, 0], radius: 24, azimuth: 20, elevation: 18 },
  column: { target: [0, 7, 0], radius: 26, azimuth: 22, elevation: 18 },
  furnace: { target: [0, 6, 0], radius: 24, azimuth: 18, elevation: 17 },
  silo: { target: [0, 7, 0], radius: 26, azimuth: 24, elevation: 20 },
  warehouse: { target: [0, 4, 0], radius: 24, azimuth: 28, elevation: 20 },
  mixer: { target: [0, 5, 0], radius: 23, azimuth: 18, elevation: 18 },
  separator: { target: [0, 6, 0], radius: 24, azimuth: 20, elevation: 18 },
}

const FOCUS_ORDER = ['storage', 'oxidation', 'leaching', 'precipitation', 'reduction', 'regeneration', 'product']

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

function dir(azimuth, elevation) {
  const a = THREE.MathUtils.degToRad(azimuth)
  const e = THREE.MathUtils.degToRad(elevation)
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
}

export function createWorld({ container, overlay, safeInset = () => 16 }) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(SKY)
  scene.fog = new THREE.Fog(SKY, 92, 230)

  const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 500)
  camera.position.set(30, 20, 46)

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.domElement.className = 'chem-canvas'
  container.appendChild(renderer.domElement)

  /* ------------------------------------------------------------------ light */
  const hemi = new THREE.HemisphereLight(0xeaf4ff, 0x8d8470, 1.1)
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(0xfff3df, 1.95)
  sun.position.set(38, 62, 30)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 220
  sun.shadow.camera.left = -70
  sun.shadow.camera.right = 70
  sun.shadow.camera.top = 70
  sun.shadow.camera.bottom = -70
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0xdfeaff, 0.55)
  fill.position.set(-42, 26, -30)
  scene.add(fill)

  const palette = createPalette()
  const root = new THREE.Group()
  scene.add(root)

  const labelsRoot = document.createElement('div')
  labelsRoot.className = 'chem-labels'
  overlay.appendChild(labelsRoot)
  const leaderSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  leaderSvg.setAttribute('class', 'chem-leaders')
  overlay.appendChild(leaderSvg)

  const state = {
    stage: null,
    cutaway: false,
    running: false,
    anchors: {},
    rings: {},
    devices: [],
    labels: [],
    wide: false,
    tween: null,
    camera: { azimuth: 28, elevation: 23, radius: 100, target: new THREE.Vector3(4, 5, 0) },
    desired: { azimuth: 28, elevation: 23, radius: 100, target: new THREE.Vector3(4, 5, 0) },
    pointer: null,
    sceneKind: '',
  }

  let animators = []
  let flowDots = null
  let flowCurve = null
  let needsRender = true

  /* -------------------------------------------------------------- materials */
  function setCutaway(on) {
    needsRender = true
    state.cutaway = on
    for (const device of state.devices) {
      device.traverse(child => {
        const cut = child.userData?.cutaway
        if (!cut) return
        if (cut.full) cut.full.visible = !on
        if (cut.cut) cut.cut.visible = on
      })
      const cut = device.userData?.cutaway
      if (cut) {
        if (cut.full) cut.full.visible = !on
        if (cut.cut) cut.cut.visible = on
      }
    }
  }

  function registerAnimators(group) {
    group.traverse?.(() => {})
    if (group.userData?.animators) animators.push(...group.userData.animators)
    for (const child of group.children) registerAnimators(child)
  }

  /* ---------------------------------------------------------------- factory */
  function shadowAll(group) {
    group.traverse(child => {
      if (!child.isMesh) return
      child.castShadow = true
      child.receiveShadow = true
    })
  }

  function groundPlane(w, d, material, x = 0, z = 0, y = 0) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  }

  function pads() {
    const pads = [
      [-30, -3, 16, 14], [-9, 0, 20, 12], [5, 2, 22, 13], [19, -4, 14, 14], [30, 2, 15, 15], [12, 13, 12, 11], [37, 13, 18, 13],
    ]
    for (const [x, z, w, d] of pads) {
      const p = box(w, 0.32, d, palette.concrete, x, 0.16, z)
      p.receiveShadow = true
      root.add(p)
    }
  }

  function plantBase() {
    groundPlane(128, 92, palette.grass, 0, 0, -0.04)
    const base = new THREE.Mesh(new THREE.PlaneGeometry(98, 62), new THREE.MeshStandardMaterial({ color: 0xe4dfd2, map: palette.concrete.map, roughness: 0.95 }))
    base.material.map = palette.concrete.map
    base.rotation.x = -Math.PI / 2
    base.position.y = 0.02
    base.receiveShadow = true
    root.add(base)
    // grass verges inside the fence
    groundPlane(98, 9, palette.grass, 0, 27.5, 0.025)
    groundPlane(98, 7, palette.grass, 0, -26.5, 0.025)
    groundPlane(7, 62, palette.grass, -51, 0, 0.025)
    groundPlane(7, 62, palette.grass, 51, 0, 0.025)
    // roads
    groundPlane(112, 6.5, palette.asphalt, 0, 33, 0.06)
    groundPlane(6.5, 70, palette.asphalt, -48, 0, 0.06)
    groundPlane(112, 5, palette.asphalt, 0, -26, 0.06)
    groundPlane(96, 4.2, palette.asphalt, 0, 13.2, 0.065)
    groundPlane(4.2, 58, palette.asphalt, 36, 0, 0.065)
    // road markings
    for (let x = -52; x < 54; x += 7) {
      const dash = box(3.2, 0.02, 0.18, palette.white, x, 0.08, 27)
      dash.castShadow = false
      root.add(dash)
    }
    // grass verges / hedges
    for (let x = -54; x < 54; x += 5.4) {
      const hedge = box(4.6, 0.8, 1.2, palette.green, x, 0.4, 33.5)
      root.add(hedge)
      const hedge2 = box(4.6, 0.8, 1.2, palette.green, x, 0.4, -33.5)
      root.add(hedge2)
    }
    // perimeter fence
    root.add(makeFenceLine(palette, { x1: -56, z1: 37, x2: 56, z2: 37 }))
    root.add(makeFenceLine(palette, { x1: -56, z1: -38, x2: 56, z2: -38 }))
    root.add(makeFenceLine(palette, { x1: -56, z1: 38, x2: -56, z2: -38 }))
    root.add(makeFenceLine(palette, { x1: 56, z1: 38, x2: 56, z2: -38 }))
    // trees
    for (let i = 0; i < 42; i += 1) {
      const edge = i % 4
      const t = (i / 42) * 2 - 1
      let x = 0
      let z = 0
      if (edge === 0) { x = t * 58; z = 41 + Math.random() * 3 }
      if (edge === 1) { x = t * 58; z = -41 - Math.random() * 3 }
      if (edge === 2) { x = -58 - Math.random() * 3; z = t * 36 }
      if (edge === 3) { x = 58 + Math.random() * 3; z = t * 36 }
      const tree = makeTree(palette, 0.75 + Math.random() * 0.55)
      tree.position.set(x, 0, z)
      root.add(tree)
    }
    // low distant skyline: kept far and short so the equipment stays dominant
    for (let i = 0; i < 5; i += 1) {
      const b = makeBuilding(palette, { w: 8 + Math.random() * 8, h: 3 + Math.random() * 2.4, d: 6 + Math.random() * 5, color: i % 2 === 0 ? 'blue' : 'metal' })
      b.position.set(-58 + i * 28, 0, -49 - Math.random() * 6)
      root.add(b)
    }
    // tree line at the back edge
    for (let i = 0; i < 22; i += 1) {
      const tree = makeTree(palette, 0.8 + Math.random() * 0.5)
      tree.position.set(-56 + i * 5.2, 0, -39 - Math.random() * 4)
      root.add(tree)
    }
    // lamp posts
    for (let x = -50; x <= 50; x += 12) {
      const pole = cyl(0.06, 0.08, 5.2, palette.steel, 6)
      pole.position.set(x, 2.6, 23.5)
      root.add(pole)
      const arm = box(1.2, 0.07, 0.07, palette.steel, x + 0.55, 5.15, 23.5)
      root.add(arm)
      const lamp = box(0.5, 0.12, 0.28, palette.white, x + 1.1, 5.06, 23.5)
      root.add(lamp)
    }
  }

  function leadSmelting() {
    groundPlane(112, 78, palette.grass, 0, 0, -0.03)
    plantBase()
    pads()
    const add = (obj, x, z, ry = 0) => { obj.position.set(x, 0, z); obj.rotation.y = ry; root.add(obj); return obj }

    // storage
    const silo = add(makeSilo(palette), -27, -5, 0.2)
    silo.scale.setScalar(1.1)
    const silo2 = add(makeSilo(palette), -21, -8.5, -0.15)
    silo2.scale.setScalar(0.8)
    add(makePile(palette, { radius: 5.2, height: 3.4 }), -30, 5)
    add(makePile(palette, { radius: 3.4, height: 2.4 }), -25, 7, 0.3)
    const conveyor = box(12, 0.55, 1.2, palette.steel, -17.5, 2.4, 1.8)
    conveyor.rotation.z = 0.14
    conveyor.castShadow = true
    root.add(conveyor)
    for (let i = 0; i < 6; i += 1) {
      const leg = box(0.14, 2.2 + i * 0.18, 0.14, palette.steel, -23 + i * 2.1, 1.2 + i * 0.09, 1.8)
      root.add(leg)
    }
    add(makeTruck(palette), -33, 14, 0.5)

    // oxidation
    const autoclave = add(makeAutoclave(palette), -9, 1, 0)
    state.devices.push(autoclave)
    // acid tanks
    for (let i = 0; i < 2; i += 1) {
      const tank = makeTank(palette, { radius: 1.7, height: 6.2, color: 'blue', liquid: 'liquidBlue' })
      tank.position.set(-18 + i * 3.8, 0, -4.6)
      root.add(tank)
    }
    // small control room, kept clear of the autoclave sightline
    add(makeBuilding(palette, { w: 6, h: 3.8, d: 5 }), -23.5, 8.2, 0.2)
    // pipe to leaching
    root.add(makePipeRun(palette, { from: [-2, 1], to: [1.5, 2], y: 3.2 }))

    // leaching
    const tankPositions = [[0, 0], [5.4, 0.6], [10.8, 0]]
    for (let i = 0; i < 3; i += 1) {
      const tank = makeTank(palette, { radius: 2.2, height: 9.4 + i * 0.6, color: i === 1 ? 'blue' : 'metal', liquid: i === 1 ? 'liquidBlue' : 'liquidAmber' })
      tank.position.set(tankPositions[i][0], 0, tankPositions[i][1])
      root.add(tank)
      if (i === 1) state.devices.push(tank)
    }
    const leachPlatform = box(15, 0.4, 10, palette.steel, 5.4, 5.6, 0.3)
    leachPlatform.castShadow = false
    root.add(leachPlatform)
    railingRect(root, palette, { x: 5.4, z: 0.3, w: 15, d: 10, y: 5.8, h: 1.0 })

    // precipitation
    const column = add(makeColumn(palette), 20, -5, 0)
    state.devices.push(column)
    add(makeTank(palette, { radius: 1.5, height: 4.8, color: 'blue' }), 14.2, -9, 0)
    root.add(makePipeRun(palette, { from: [5, 1], to: [14, -5], y: 6.4 }))
    root.add(makePipeRun(palette, { from: [20, -2], to: [20, 8], y: 8.4 }))

    // reduction
    const furnace = add(makeFurnace(palette), 32, 2, 0)
    state.devices.push(furnace)
    add(makeTank(palette, { radius: 2.0, height: 7.2, color: 'blue', liquid: 'liquidBlue' }), 40, -2, 0)
    root.add(makePipeRun(palette, { from: [20, -6], to: [32, -2], y: 5.4 }))

    // regeneration
    const regen = add(makeRegeneration(palette), 12, 15, 0)
    state.devices.push(regen)
    root.add(makePipeRun(palette, { from: [12, 10], to: [12, 4], y: 3.0 }))
    root.add(makePipeRun(palette, { from: [10, 13], to: [4, 6], y: 2.4 }))

    // product
    add(makeWarehouse(palette, { w: 13, h: 6.4, d: 9 }), 43, 17, 0)
    const ingots = makeIngots(palette)
    ingots.position.set(35, 0.4, 21.5)
    ingots.rotation.y = -0.18
    root.add(ingots)
    add(makeTruck(palette), 27, 24, -0.35)

    // utilities
    add(makeCoolingTower(palette), -31, -24, 0)
    add(makeChimney(palette), -18, -28, 0)
    add(makeBuilding(palette, { w: 16, h: 4.8, d: 10, color: 'blue' }), -34, -31, 0)
    add(makeBuilding(palette, { w: 12, h: 3.8, d: 9 }), 12, -33, 0)
    // pipe racks
    root.add(makePipeRun(palette, { from: [-30, -13], to: [40, -13], y: 4.2 }))
    root.add(makePipeRun(palette, { from: [-30, -11.6], to: [40, -11.6], y: 4.7 }))
    root.add(makePipeRun(palette, { from: [-30, -10.2], to: [40, -10.2], y: 5.2 }))

    state.anchors = {
      overview: new THREE.Vector3(0, 8, 0),
      storage: new THREE.Vector3(-31, 11.6, -4),
      oxidation: new THREE.Vector3(-8.5, 7.2, 3.2),
      leaching: new THREE.Vector3(7.2, 11.6, 1.2),
      precipitation: new THREE.Vector3(20, 14.4, -3.6),
      reduction: new THREE.Vector3(32, 14.6, 3.4),
      regeneration: new THREE.Vector3(12, 7.6, 14),
      product: new THREE.Vector3(37, 7.6, 14),
    }
    state.rings = {
      storage: ringAt(-31, 1, -2, 10),
      oxidation: ringAt(-9, 1, 1, 8),
      leaching: ringAt(5.4, 1, 0.6, 9),
      precipitation: ringAt(20, 1, -5, 7),
      reduction: ringAt(32, 1, 2, 8),
      regeneration: ringAt(12, 1, 15, 7),
      product: ringAt(37, 1, 14, 9),
    }
    flowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-34, 4.2, 2), new THREE.Vector3(-22, 4.6, 2), new THREE.Vector3(-9, 4.2, 2),
      new THREE.Vector3(2, 7.4, 2), new THREE.Vector3(12, 7.2, 1), new THREE.Vector3(20, 9.0, -4),
      new THREE.Vector3(27, 8.2, 0), new THREE.Vector3(32, 8.6, 2), new THREE.Vector3(37, 5.0, 12),
    ], false, 'catmullrom', 0.2)
    flowDots = createFlowDots()
    state.sceneKind = 'lead-smelting'
    registerAnimators(root)
    shadowAll(root)
  }

  function createFlowDots() {
    const group = new THREE.Group()
    const material = new THREE.MeshBasicMaterial({ color: 0x8bf2ff })
    for (let i = 0; i < 16; i += 1) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 7, 6), material)
      dot.userData.phase = i / 16
      group.add(dot)
    }
    root.add(group)
    animators.push(t => {
      if (!flowCurve) return
      group.visible = state.running
      if (!state.running) return
      for (const dot of group.children) {
        const p = (t * 0.045 + dot.userData.phase) % 1
        const point = flowCurve.getPointAt(p)
        dot.position.copy(point)
        dot.scale.setScalar(0.8 + Math.sin(p * 40) * 0.18)
      }
    })
    return group
  }

  function ringAt(x, y, z, radius) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.78, radius, 48),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.set(x, y + 0.1, z)
    root.add(ring)
    return ring
  }

  function genericFlow(course) {
    groundPlane(120, 84, palette.grass, 0, 0, -0.03)
    plantBase()
    pads()
    const stages = course.stages.filter(s => s.focus !== 'overview')
    const count = Math.max(1, stages.length)
    const span = Math.min(64, count * 9)
    const anchors = { overview: new THREE.Vector3(0, 6, 0) }
    const rings = {}
    stages.forEach((stage, i) => {
      const x = -span / 2 + (count === 1 ? span / 2 : (i / (count - 1)) * span)
      const z = i % 2 === 0 ? -2 : 2.4
      let device
      if (stage.focus === 'storage' || stage.focus === 'silo') device = makeSilo(palette)
      else if (stage.focus === 'oxidation' || stage.focus === 'reactor' || stage.focus === 'mixer') device = makeAutoclave(palette)
      else if (stage.focus === 'precipitation' || stage.focus === 'column' || stage.focus === 'separator') device = makeColumn(palette)
      else if (stage.focus === 'reduction' || stage.focus === 'furnace') device = makeFurnace(palette)
      else if (stage.focus === 'product' || stage.focus === 'warehouse') device = makeWarehouse(palette, { w: 9, h: 6, d: 8 })
      else device = makeTank(palette, { radius: 2.2, height: 8, color: i % 2 ? 'blue' : 'metal' })
      device.position.set(x, 0, z)
      device.rotation.y = 0.08
      root.add(device)
      state.devices.push(device)
      anchors[stage.focus] = new THREE.Vector3(x, 8.5, z + 4)
      if (i > 0) {
        const prev = stages[i - 1]
        const px = -span / 2 + (count === 1 ? span / 2 : ((i - 1) / (count - 1)) * span)
        const pz = (i - 1) % 2 === 0 ? -2 : 2.4
        root.add(makePipeRun(palette, { from: [px + 2, pz], to: [x - 2, z], y: 3.2 }))
        anchors[prev.focus] = anchors[prev.focus] || new THREE.Vector3(px, 8.5, pz + 4)
        rings[prev.focus] = ringAt(px, 1, pz, 7)
      }
      rings[stage.focus] = ringAt(x, 1, z, 7)
    })
    addWidePad(span)
    state.anchors = anchors
    state.rings = rings
    state.sceneKind = 'generic-flow'
    registerAnimators(root)
    shadowAll(root)
  }

  function addWidePad(span) {
    const p = box(span + 18, 0.24, 16, palette.concrete, 0, 0.12, 0)
    p.receiveShadow = true
    root.add(p)
  }

  function clearRoot() {
    animators = []
    state.devices = []
    state.rings = {}
    flowDots = null
    flowCurve = null
    root.clear()
  }

  /* ----------------------------------------------------------------- camera */
  function applyCamera() {
    const c = state.camera
    const minAspect = !currentStage || currentStage.focus === 'overview' ? 1.75 : 1.2
    const framing = Math.max(1, minAspect / camera.aspect)
    const d = dir(c.azimuth, c.elevation).multiplyScalar(c.radius * framing)
    camera.position.copy(c.target).add(d)
    camera.lookAt(c.target)
  }

  function setView(focus, { instant = false } = {}) {
    needsRender = true
    const view = VIEWS[focus] || VIEWS.overview
    state.desired = {
      azimuth: view.azimuth,
      elevation: view.elevation,
      radius: view.radius,
      target: new THREE.Vector3(...view.target),
    }
    if (instant || reducedMotion.matches) {
      state.camera = {
        azimuth: view.azimuth,
        elevation: view.elevation,
        radius: view.radius,
        target: new THREE.Vector3(...view.target),
      }
      state.tween = null
      applyCamera()
    } else {
      state.tween = {
        from: { ...state.camera, target: state.camera.target.clone() },
        to: { ...state.desired, target: state.desired.target.clone() },
        start: performance.now(),
        duration: 900,
      }
    }
  }

  /* ----------------------------------------------------------------- labels */
  function makeLabelEl() {
    const el = document.createElement('div')
    el.className = 'chem-label'
    const title = document.createElement('span')
    title.className = 'chem-label__title'
    const detail = document.createElement('span')
    detail.className = 'chem-label__detail'
    el.append(title, detail)
    labelsRoot.append(el)
    return { el, title, detail }
  }

  function clearLabels() {
    labelsRoot.replaceChildren()
    leaderSvg.replaceChildren()
    state.labels = []
  }

  function addLabel({ kind = 'yellow', title, detail = '', anchor, dx = 0, dy = 0 }) {
    if (!anchor) return
    const { el, title: titleEl, detail: detailEl } = makeLabelEl()
    el.classList.add(`chem-label--${kind}`)
    titleEl.textContent = title || ''
    detailEl.textContent = detail || ''
    if (!detail) detailEl.style.display = 'none'
    state.labels.push({ el, anchor: anchor.clone(), dx, dy, width: 0, height: 0 })
  }

  function buildLabels(stage, meta) {
    clearLabels()
    if (!stage) return
    if (stage.focus === 'overview') {
      const shown = (meta?.stages || []).filter(s => s.focus !== 'overview')
      const picks = meta?.scene?.kind === 'lead-smelting'
        ? FOCUS_ORDER.map(f => shown.find(s => s.focus === f)).filter(Boolean)
        : shown
      for (const s of picks) {
        addLabel({ kind: 'yellow', title: s.tab, detail: s.chips?.[0]?.detail || '', anchor: state.anchors[s.focus], dx: 0, dy: -30 })
      }
      addLabel({ kind: 'navy', title: 'CO₂ 循环', detail: '还原 → 沉铅', anchor: state.anchors.reduction, dx: 94, dy: -92 })
      addLabel({ kind: 'navy', title: 'en / 烯烃 循环', detail: '再生 → 胺浸', anchor: state.anchors.regeneration, dx: -72, dy: -52 })
      return
    }
    const anchor = state.anchors[stage.focus] || state.anchors.overview
    const chips = stage.chips || []
    const main = chips[0]
    addLabel({ kind: 'yellow', title: main?.label || stage.title, detail: main?.detail || '', anchor, dx: 0, dy: -18 })
    const secondary = chips[1]
    if (secondary) addLabel({ kind: 'navy', title: secondary.label, detail: secondary.detail, anchor, dx: 92, dy: 34 })
    const third = chips[2]
    if (third) addLabel({ kind: 'white', title: third.label, detail: third.detail, anchor, dx: -90, dy: 46 })
    if (stage.id === 'oxidation' && !chips.some(chip => chip.label === '酸性溶液')) addLabel({ kind: 'navy', title: '酸性溶液', detail: 'Zn²⁺ / Cd²⁺', anchor: anchor.clone().add(new THREE.Vector3(-3, -1.4, 0)), dx: -118, dy: 88 })
    if (stage.id === 'precipitation') addLabel({ kind: 'navy', title: 'CO₂', detail: '来自还原', anchor: anchor.clone().add(new THREE.Vector3(-2.5, -2, 0)), dx: 100, dy: 98 })
    if (stage.id === 'regeneration') addLabel({ kind: 'white', title: 'Ca(OH)₂', detail: '再生试剂', anchor: anchor.clone().add(new THREE.Vector3(1.6, -1, 0)), dx: 90, dy: 70 })
    if (stage.id === 'product') addLabel({ kind: 'navy', title: '高纯 Pb', detail: '铅锭', anchor: anchor.clone().add(new THREE.Vector3(0, -1.6, 0)), dx: 72, dy: 80 })
  }

  function layoutLabels(width, height) {
    leaderSvg.setAttribute('width', String(width))
    leaderSvg.setAttribute('height', String(height))
    leaderSvg.setAttribute('viewBox', `0 0 ${width} ${height}`)
    const projected = []
    for (const [index, label] of state.labels.entries()) {
      if (currentStage?.focus === 'overview' && width < 500 && ![0, 2, 4, 6].includes(index)) {
        label.el.style.display = 'none'
        continue
      }
      const p = label.anchor.clone().project(camera)
      if (p.z > 1) { label.el.style.display = 'none'; continue }
      label.el.style.display = ''
      const x = (p.x * 0.5 + 0.5) * width
      const y = (-p.y * 0.5 + 0.5) * height
      label.width = label.el.offsetWidth || 120
      label.height = label.el.offsetHeight || 36
      const rect = {
        x: x + label.dx - label.width / 2,
        y: y + label.dy - label.height / 2,
        w: label.width,
        h: label.height,
        ax: x,
        ay: y,
      }
      label.rect = rect
      projected.push(label)
    }
    projected.sort((a, b) => a.rect.y - b.rect.y)
    const left = safeInset()
    const top = 54
    const bottom = height - 42
    const right = width - 16
    const placed = []
    for (const label of projected) {
      const r = label.rect
      r.x = Math.min(Math.max(r.x, left), Math.max(left, right - r.w))
      r.y = Math.min(Math.max(r.y, top), Math.max(top, bottom - r.h))
      for (let guard = 0; guard < 8; guard += 1) {
        const hit = placed.find(p => r.x < p.x + p.w + 8 && r.x + r.w + 8 > p.x && r.y < p.y + p.h + 8 && r.y + r.h + 8 > p.y)
        if (!hit) break
        r.y = hit.y + hit.h + 8
        if (r.y + r.h > bottom) {
          r.y = Math.max(top, Math.min(...placed.map(p => p.y)) - r.h - 8)
          break
        }
      }
      placed.push(r)
      label.el.style.display = ''
      label.el.style.transform = `translate3d(${Math.round(r.x)}px, ${Math.round(r.y)}px, 0)`
      const anchorX = Math.min(Math.max(r.ax, r.x + 8), r.x + r.w - 8)
      const anchorY = Math.min(Math.max(r.ay, r.y + 6), r.y + r.h - 6)
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      path.setAttribute('d', `M ${r.ax.toFixed(1)} ${r.ay.toFixed(1)} L ${anchorX.toFixed(1)} ${(r.y < r.ay ? r.y + r.h : r.y).toFixed(1)}`)
      path.setAttribute('class', `chem-leader chem-leader--${label.el.className.includes('yellow') ? 'yellow' : 'dark'}`)
      leaderSvg.append(path)
    }
  }

  function renderLabels(width, height) {
    leaderSvg.replaceChildren()
    layoutLabels(width, height)
  }

  /* --------------------------------------------------------------- public API */
  let currentStage = null
  let currentMeta = null

  function setCourse(course) {
    needsRender = true
    if (state.sceneKind !== (course.scene?.kind || 'generic-flow')) {
      clearRoot()
      root.clear()
      state.sceneKind = course.scene?.kind || 'generic-flow'
      if (state.sceneKind === 'lead-smelting') leadSmelting()
      else genericFlow(course)
      state.camera = { azimuth: 28, elevation: 23, radius: 100, target: new THREE.Vector3(4, 5, 0) }
      applyCamera()
    }
    currentMeta = course
  }

  function setStage(stage, index, meta = currentMeta) {
    currentStage = stage
    currentMeta = meta
    setView(stage?.focus || 'overview')
    for (const [focus, ring] of Object.entries(state.rings)) {
      if (!ring?.material) continue
      ring.material.opacity = stage?.focus === focus ? 0.72 : 0
    }
    buildLabels(stage, meta)
  }

  function resize() {
    needsRender = true
    const width = container.clientWidth || 1
    const height = container.clientHeight || 1
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    applyCamera()
    renderLabels(width, height)
  }

  function onPointerDown(event) {
    if (event.button !== 0) return
    state.pointer = { x: event.clientX, y: event.clientY, azimuth: state.camera.azimuth, elevation: state.camera.elevation }
    state.tween = null
    container.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event) {
    if (!state.pointer) return
    needsRender = true
    const dx = event.clientX - state.pointer.x
    const dy = event.clientY - state.pointer.y
    state.camera.azimuth = THREE.MathUtils.clamp(state.pointer.azimuth + dx * 0.16, -70, 70)
    state.camera.elevation = THREE.MathUtils.clamp(state.pointer.elevation + dy * 0.12, 8, 62)
    state.desired.azimuth = state.camera.azimuth
    state.desired.elevation = state.camera.elevation
    applyCamera()
    renderLabels(container.clientWidth, container.clientHeight)
  }

  function onPointerUp() {
    state.pointer = null
  }

  function onWheel(event) {
    needsRender = true
    event.preventDefault()
    const baseRadius = (VIEWS[currentStage?.focus] || VIEWS.overview).radius
    const next = THREE.MathUtils.clamp(state.camera.radius * (1 + Math.sign(event.deltaY) * 0.08), baseRadius * 0.65, baseRadius * 1.6)
    state.camera.radius = next
    state.desired.radius = next
    applyCamera()
    renderLabels(container.clientWidth, container.clientHeight)
  }

  container.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  container.addEventListener('wheel', onWheel, { passive: false })
  container.addEventListener('contextmenu', event => event.preventDefault())

  const ro = new ResizeObserver(() => resize())
  ro.observe(container)

  resize()
  applyCamera()

  let frame = 0
  const clock = new THREE.Clock()
  let elapsed = 0
  function tick() {
    frame = requestAnimationFrame(tick)
    const delta = clock.getDelta()
    const animate = state.running && !reducedMotion.matches
    if (!needsRender && !state.tween && !animate) return
    if (animate) elapsed += Math.min(delta, 0.1)
    const t = elapsed
    if (state.tween) {
      const k = Math.min(1, (performance.now() - state.tween.start) / state.tween.duration)
      const e = easeInOutCubic(k)
      const from = state.tween.from
      const to = state.tween.to
      state.camera.azimuth = THREE.MathUtils.lerp(from.azimuth, to.azimuth, e)
      state.camera.elevation = THREE.MathUtils.lerp(from.elevation, to.elevation, e)
      state.camera.radius = THREE.MathUtils.lerp(from.radius, to.radius, e)
      state.camera.target.lerpVectors(from.target, to.target, e)
      applyCamera()
      if (k >= 1) state.tween = null
    }
    for (const fn of animators) {
      try { fn(t, t) } catch (error) { if (!state.animatorError) state.animatorError = String(error && (error.stack || error.message) || error) }
    }
    try {
      if (state.labels.length) renderLabels(container.clientWidth, container.clientHeight)
    } catch (error) {
      if (!state.labelError) state.labelError = String(error && (error.stack || error.message) || error)
    }
    try {
      renderer.render(scene, camera)
      needsRender = false
    } catch (error) {
      if (!state.renderError) state.renderError = String(error && (error.stack || error.message) || error)
    }
  }
  tick()

  function setRunning(on) {
    needsRender = true
    state.running = Boolean(on)
  }

  function dispose() {
    cancelAnimationFrame(frame)
    ro.disconnect()
    container.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    container.removeEventListener('wheel', onWheel)
    labelsRoot.remove()
    leaderSvg.remove()
    renderer.dispose()
    renderer.domElement.remove()
    scene.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose?.()
      if (obj.material) {
        const list = Array.isArray(obj.material) ? obj.material : [obj.material]
        for (const m of list) { m.map?.dispose?.(); m.dispose?.() }
      }
    })
  }

  return {
    setCourse,
    setStage,
    setCutaway,
    setRunning,
    reset: () => setView('overview'),
    focus: focus => setView(focus),
    resize,
    dispose,
    get stage() { return currentStage },
  }
}
