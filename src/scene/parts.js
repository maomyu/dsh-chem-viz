import * as THREE from 'three'

const PI = Math.PI
const TAU = Math.PI * 2

/* --------------------------------------------------------------- primitives */

export function box(w, h, d, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  return mesh
}

export function cyl(rTop, rBottom, h, material, segments = 24, open = false, thetaStart = 0, thetaLength = TAU) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1, open, thetaStart, thetaLength), material)
}

export function sphere(r, material, segments = 20) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, segments, Math.max(8, segments / 2)), material)
}

export function torus(r, tube, material, radial = 8, tubular = 32) {
  return new THREE.Mesh(new THREE.TorusGeometry(r, tube, radial, tubular), material)
}

function add(group, mesh, { cast = true, receive = true } = {}) {
  mesh.castShadow = cast
  mesh.receiveShadow = receive
  group.add(mesh)
  return mesh
}

function addAnimator(group, fn) {
  if (!group.userData.animators) group.userData.animators = []
  group.userData.animators.push(fn)
}

/* ------------------------------------------------------------------- detail */

export function flange(group, palette, x, y, z, radius = 0.34, axis = 'x') {
  const ring = torus(radius, 0.08, palette.steel, 6, 18)
  if (axis === 'x') ring.rotation.y = PI / 2
  if (axis === 'z') ring.rotation.x = PI / 2
  ring.position.set(x, y, z)
  add(group, ring)
}

export function ladder(group, palette, x, y, z, height, width = 0.65) {
  const railMat = palette.yellow
  add(group, box(0.07, height, 0.07, railMat, x - width / 2, y + height / 2, z))
  add(group, box(0.07, height, 0.07, railMat, x + width / 2, y + height / 2, z))
  const rungs = Math.max(2, Math.floor(height / 0.42))
  for (let i = 1; i < rungs; i += 1) {
    add(group, box(width, 0.045, 0.045, railMat, x, y + (i / rungs) * height, z))
  }
}

export function railingRect(group, palette, { x = 0, z = 0, w = 6, d = 4, y = 0, h = 1.05 }) {
  const post = 0.07
  const mat = palette.yellow
  const corners = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
  const countX = Math.max(2, Math.round(w / 1.4))
  const countZ = Math.max(2, Math.round(d / 1.4))
  for (let i = 0; i <= countX; i += 1) {
    const px = -w / 2 + (i / countX) * w
    for (const pz of [-d / 2, d / 2]) add(group, box(post, h, post, mat, x + px, y + h / 2, z + pz), { cast: false })
  }
  for (let i = 0; i <= countZ; i += 1) {
    const pz = -d / 2 + (i / countZ) * d
    for (const px of [-w / 2, w / 2]) add(group, box(post, h, post, mat, x + px, y + h / 2, z + pz), { cast: false })
  }
  for (const yy of [h * 0.45, h]) {
    add(group, box(w, 0.06, 0.06, mat, x, y + yy, z - d / 2), { cast: false })
    add(group, box(w, 0.06, 0.06, mat, x, y + yy, z + d / 2), { cast: false })
    add(group, box(0.06, 0.06, d, mat, x - w / 2, y + yy, z), { cast: false })
    add(group, box(0.06, 0.06, d, mat, x + w / 2, y + yy, z), { cast: false })
  }
  // toe board
  add(group, box(w, 0.12, 0.04, palette.yellow, x, y + 0.06, z - d / 2), { cast: false })
}

export function cutawayWindow(group, palette, { w, h, y, z, ry = 0 }) {
  const frame = new THREE.Group()
  frame.rotation.y = ry
  const t = 0.11
  const mat = palette.cyan
  add(frame, box(w, t, 0.12, mat, 0, h / 2, 0))
  add(frame, box(w, t, 0.12, mat, 0, -h / 2, 0))
  add(frame, box(t, h, 0.12, mat, -w / 2, 0, 0))
  add(frame, box(t, h, 0.12, mat, w / 2, 0, 0))
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - t, h - t), palette.glass)
  frame.add(glass)
  frame.position.set(0, y, z)
  group.add(frame)
  return frame
}

function bubbles(group, count, { x0, x1, y0, y1, z0, z1, size = 0.09, color = 0xf4f7ef }) {
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(size, 6, 5),
    new THREE.MeshStandardMaterial({ color, emissive: 0xd9f5ff, emissiveIntensity: 0.55, roughness: 0.35 }),
    count,
  )
  const seeds = Array.from({ length: count }, () => ({
    x: x0 + Math.random() * (x1 - x0),
    z: z0 + Math.random() * (z1 - z0),
    phase: Math.random(),
    speed: 0.16 + Math.random() * 0.3,
    wobble: Math.random() * TAU,
    scale: 0.6 + Math.random() * 0.9,
  }))
  const dummy = new THREE.Object3D()
  mesh.frustumCulled = false
  group.add(mesh)
  addAnimator(group, (t) => {
    for (let i = 0; i < count; i += 1) {
      const seed = seeds[i]
      const span = y1 - y0
      const y = y0 + ((seed.phase + t * seed.speed) % 1) * span
      dummy.position.set(seed.x + Math.sin(t * 1.4 + seed.wobble) * 0.14, y, seed.z + Math.cos(t * 1.1 + seed.wobble) * 0.1)
      dummy.scale.setScalar(seed.scale)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return mesh
}

function agitator(group, palette, { length = 10, y = 0.2, blades = 4 }) {
  const shaft = cyl(0.1, 0.1, length, palette.steel, 12)
  shaft.rotation.z = PI / 2
  shaft.position.set(0, y, 0)
  add(group, shaft)
  const rotor = new THREE.Group()
  rotor.position.set(0, y, 0)
  for (let i = 0; i < blades; i += 1) {
    const blade = box(0.5, 0.06, 1.5, palette.blueDark, 0, 0, 0)
    blade.rotation.x = (i / blades) * TAU
    blade.position.set(0, Math.sin((i / blades) * TAU) * 0.62, Math.cos((i / blades) * TAU) * 0.62)
    rotor.add(blade)
  }
  add(rotor, cyl(0.16, 0.16, 0.5, palette.steel, 10).rotateZ(0))
  group.add(rotor)
  addAnimator(group, (t) => { rotor.rotation.x = t * 2.6 })
}

/* ---------------------------------------------------------------- equipment */

export function makeSilo(palette, { cutaway = false } = {}) {
  const g = new THREE.Group()
  // legs
  for (const [x, z] of [[-2.1, -2.1], [2.1, -2.1], [2.1, 2.1], [-2.1, 2.1]]) {
    add(g, cyl(0.16, 0.16, 5.2, palette.steel, 8), { cast: false }).position.set(x, 2.6, z)
  }
  // cone hopper
  const hopper = cyl(2.6, 0.7, 2.4, palette.metal, 28)
  hopper.position.y = 5.0
  add(g, hopper)
  // body
  const body = cyl(2.7, 2.7, 6.2, palette.metal, 32)
  body.position.y = 9.3
  add(g, body)
  // top cap
  const cap = cyl(0.45, 2.7, 1.5, palette.metal, 32)
  cap.position.y = 13.15
  add(g, cap)
  // bands
  for (const y of [6.6, 9.0, 11.6]) {
    const band = torus(2.74, 0.08, palette.steel, 6, 32)
    band.rotation.x = PI / 2
    band.position.y = y
    add(g, band, { cast: false })
  }
  ladder(g, palette, 2.55, 5.0, 0.2, 7.8, 0.6)
  // outlet pipe
  const pipe = cyl(0.28, 0.28, 3.4, palette.metal, 12)
  pipe.rotation.z = PI / 2
  pipe.position.set(2.8, 3.7, 0)
  add(g, pipe)
  // dust collector on top
  const dust = box(1.2, 1.5, 1.2, palette.metal, -2.0, 14.2, 0)
  add(g, dust)
  return g
}

export function makeAutoclave(palette, { cutaway = false } = {}) {
  const g = new THREE.Group()
  const R = 2.55
  const L = 12
  const gap = 0.62
  // saddles
  for (const x of [-3.9, 3.9]) add(g, box(1.0, 2.2, 3.8, palette.concrete, x, 1.1, 0))
  // full shell
  const full = new THREE.Group()
  const shell = cyl(R, R, L, palette.metal, 40)
  shell.rotation.z = PI / 2
  shell.position.y = 3.3
  add(full, shell)
  for (const x of [-L / 2, L / 2]) {
    const head = sphere(R, palette.metal, 24)
    head.scale.set(0.62, 1, 1)
    head.position.set(x, 3.3, 0)
    add(full, head)
  }
  full.visible = !cutaway
  g.add(full)
  // cut shell (gap toward +Z)
  const cut = new THREE.Group()
  const shellCut = cyl(R, R, L, palette.metal, 40, true, gap, TAU - gap * 2)
  shellCut.rotation.z = PI / 2
  shellCut.position.y = 3.3
  add(cut, shellCut)
  for (const x of [-L / 2, L / 2]) {
    const head = sphere(R, palette.metal, 24)
    head.scale.set(0.62, 1, 1)
    head.position.set(x, 3.3, 0)
    add(cut, head)
  }
  // inner liner
  const liner = cyl(R - 0.16, R - 0.16, L - 0.4, palette.metalDark, 32, true, gap + 0.08, TAU - (gap + 0.08) * 2)
  liner.rotation.z = PI / 2
  liner.position.y = 3.3
  add(cut, liner, { cast: false })
  // slurry
  const slurry = box(L - 1.4, 1.7, 3.1, palette.slurry, 0, 2.7, 0.1)
  add(cut, slurry, { cast: false })
  const bubblesMesh = bubbles(cut, 130, { x0: -5.2, x1: 5.2, y0: 2.1, y1: 4.4, z0: -0.9, z1: 0.9, size: 0.1 })
  cut.add(bubblesMesh)
  agitator(cut, palette, { length: L - 1.6, y: 2.55, blades: 4 })
  // baffles inside the vessel
  for (const x of [-3.4, 0, 3.4]) add(cut, box(0.16, 2.2, 2.8, palette.metalDark, x, 3.4, -0.4), { cast: false })
  // window frame at +Z
  cutawayWindow(cut, palette, { w: L - 2.4, h: 3.1, y: 3.3, z: R - 0.05 })
  cut.visible = cutaway
  g.add(cut)
  // motor
  const motor = box(1.5, 1.5, 1.5, palette.blueDark, -L / 2 - 0.9, 3.3, 0)
  add(g, motor)
  const gear = cyl(0.45, 0.45, 1.0, palette.steel, 14)
  gear.rotation.z = PI / 2
  gear.position.set(-L / 2 - 0.1, 3.3, 0)
  add(g, gear)
  // top nozzles
  for (const x of [-3, 0, 3]) {
    const nozzle = cyl(0.26, 0.3, 1.2, palette.metal, 12)
    nozzle.position.set(x, 5.9, 0.4)
    add(g, nozzle)
    flange(g, palette, x, 6.5, 0.4, 0.36, 'y')
  }
  const feed = cyl(0.22, 0.22, 3.6, palette.metal, 10)
  feed.position.set(1.6, 7.6, 0.5)
  add(g, feed)
  const feedBend = box(2.4, 0.22, 0.22, palette.metal, 2.8, 9.3, 0.5)
  add(g, feedBend)
  // pressure gauge
  const gauge = cyl(0.25, 0.25, 0.1, palette.white, 16)
  gauge.rotation.x = PI / 2
  gauge.position.set(-2.5, 6.0, 0.3)
  add(g, gauge)
  g.userData.cutaway = { full, cut }
  return g
}

export function makeTank(palette, { cutaway = false, radius = 2.3, height = 8.6, color = 'metal', liquid = 'liquidBlue' } = {}) {
  const g = new THREE.Group()
  const mat = color === 'blue' ? palette.blue : palette.metal
  const liquidMat = palette[liquid] || palette.liquidBlue
  const gap = 0.5
  // skirt
  add(g, cyl(radius + 0.15, radius + 0.3, 0.7, palette.concrete, 24), { cast: false }).position.y = 0.35
  const full = new THREE.Group()
  const shell = cyl(radius, radius, height, mat, 32)
  shell.position.y = height / 2 + 0.7
  add(full, shell)
  const top = sphere(radius, mat, 20)
  top.scale.set(1, 0.42, 1)
  top.position.y = height + 0.7
  add(full, top)
  const bottom = sphere(radius, mat, 20)
  bottom.scale.set(1, 0.3, 1)
  bottom.position.y = 0.7
  add(full, bottom)
  full.visible = !cutaway
  g.add(full)
  const cut = new THREE.Group()
  const cutShell = cyl(radius, radius, height, mat, 32, true, gap, TAU - gap * 2)
  cutShell.position.y = height / 2 + 0.7
  add(cut, cutShell)
  const topCut = sphere(radius, mat, 20)
  topCut.scale.set(1, 0.42, 1)
  topCut.position.y = height + 0.7
  add(cut, topCut)
  const liquidMesh = cyl(radius - 0.14, radius - 0.14, height * 0.55, liquidMat, 28)
  liquidMesh.position.y = 0.7 + height * 0.275
  add(cut, liquidMesh, { cast: false })
  const bubbleMesh = bubbles(cut, 70, { x0: -radius * 0.6, x1: radius * 0.6, y0: 1.1, y1: height * 0.55, z0: -radius * 0.5, z1: radius * 0.5, size: 0.08 })
  cut.add(bubbleMesh)
  cutawayWindow(cut, palette, { w: 1.9, h: Math.min(4.2, height * 0.55), y: 0.7 + height * 0.35, z: radius - 0.04 })
  cut.visible = cutaway
  g.add(cut)
  // bands + ladder + railing
  for (const y of [0.7 + height * 0.3, 0.7 + height * 0.65, height + 0.55]) {
    const band = torus(radius + 0.04, 0.07, palette.steel, 6, 32)
    band.rotation.x = PI / 2
    band.position.y = y
    add(g, band, { cast: false })
  }
  ladder(g, palette, radius + 0.15, 0.7, 0.4, height, 0.55)
  railingRect(g, palette, { x: 0, z: 0, w: radius * 1.6, d: radius * 1.6, y: height + 0.9, h: 0.9 })
  // agitator motor on top
  add(g, box(1.0, 0.9, 1.0, palette.blueDark, 0, height + 1.5, 0))
  add(g, cyl(0.16, 0.16, 1.4, palette.steel, 10), { cast: false }).position.y = height + 1.1
  // pipe
  add(g, cyl(0.22, 0.22, 3.2, palette.metal, 10)).position.set(radius + 0.4, 1.9, 0)
  g.userData.cutaway = { full, cut }
  return g
}

export function makeColumn(palette, { cutaway = false, radius = 1.9, height = 15 } = {}) {
  const g = new THREE.Group()
  const gap = 0.42
  // skirt + base
  add(g, cyl(radius + 0.4, radius + 0.7, 0.9, palette.concrete, 24), { cast: false }).position.y = 0.45
  const full = new THREE.Group()
  const shell = cyl(radius, radius * 1.08, height, palette.metal, 32)
  shell.position.y = height / 2 + 0.9
  add(full, shell)
  const dome = sphere(radius, palette.metal, 20)
  dome.scale.set(1, 0.5, 1)
  dome.position.y = height + 0.9
  add(full, dome)
  full.visible = !cutaway
  g.add(full)
  const cut = new THREE.Group()
  const shellCut = cyl(radius, radius * 1.08, height, palette.metal, 32, true, gap, TAU - gap * 2)
  shellCut.position.y = height / 2 + 0.9
  add(cut, shellCut)
  const liquidMesh = cyl(radius - 0.12, radius * 1.04, height * 0.58, palette.liquidAmber, 26)
  liquidMesh.position.y = 0.9 + height * 0.29
  add(cut, liquidMesh, { cast: false })
  bubbles(cut, 60, { x0: -radius * 0.5, x1: radius * 0.5, y0: 1.3, y1: height * 0.6, z0: -radius * 0.5, z1: radius * 0.5, size: 0.06 })
  cutawayWindow(cut, palette, { w: 1.5, h: 5.2, y: 0.9 + height * 0.4, z: radius * 1.08 + 0.01 })
  cut.visible = cutaway
  g.add(cut)
  // flanges
  for (let i = 1; i <= 4; i += 1) {
    const ring = torus(radius + 0.06, 0.1, palette.steel, 6, 28)
    ring.rotation.x = PI / 2
    ring.position.y = 0.9 + (i / 5) * height
    add(g, ring, { cast: false })
  }
  // platforms + railings
  for (const y of [0.9 + height * 0.35, 0.9 + height * 0.7, height + 1.0]) {
    add(g, box(radius * 3.4, 0.12, radius * 3.4, palette.steel, 0, y, 0), { cast: false })
    railingRect(g, palette, { x: 0, z: 0, w: radius * 3.4, d: radius * 3.4, y, h: 0.95 })
  }
  // CO2 feed at top
  const pipe = cyl(0.2, 0.2, 4.4, palette.metal, 10)
  pipe.position.set(radius + 0.9, height - 2.2, 0)
  add(g, pipe)
  const bend = box(2.6, 0.2, 0.2, palette.metal, radius + 1.9, height - 4.3, 0)
  add(g, bend)
  g.userData.cutaway = { full, cut }
  return g
}

export function makeFurnace(palette, { cutaway = false } = {}) {
  const g = new THREE.Group()
  const R = 2.7
  const H = 12
  const gap = 0.5
  // supports
  for (const [x, z] of [[-2.2, -2.2], [2.2, -2.2], [2.2, 2.2], [-2.2, 2.2]]) {
    add(g, cyl(0.2, 0.2, 3.4, palette.steel, 8), { cast: false }).position.set(x, 1.7, z)
  }
  add(g, cyl(R + 0.6, R + 0.9, 1.2, palette.concrete, 28), { cast: false }).position.y = 0.6
  const full = new THREE.Group()
  const shell = cyl(R * 0.92, R, H, palette.metal, 32)
  shell.position.y = H / 2 + 1.2
  add(full, shell)
  const cone = cyl(R * 0.35, R * 0.92, 2.6, palette.metal, 28)
  cone.position.y = H + 2.5
  add(full, cone)
  const chimney = cyl(0.5, 0.5, 4.2, palette.metal, 16)
  chimney.position.set(0, H + 5.6, 0)
  add(full, chimney)
  full.visible = !cutaway
  g.add(full)
  const cut = new THREE.Group()
  const shellCut = cyl(R * 0.92, R, H, palette.metal, 32, true, gap, TAU - gap * 2)
  shellCut.position.y = H / 2 + 1.2
  add(cut, shellCut)
  const coneCut = cyl(R * 0.35, R * 0.92, 2.6, palette.metal, 28, true, gap, TAU - gap * 2)
  coneCut.position.y = H + 2.5
  add(cut, coneCut)
  // glowing bed
  const bed = cyl(R * 0.78, R * 0.78, 1.3, palette.glow, 28)
  bed.position.y = 2.0
  add(cut, bed, { cast: false })
  const bedTop = cyl(R * 0.7, R * 0.78, 0.4, palette.liquidAmber, 28)
  bedTop.position.y = 2.8
  add(cut, bedTop, { cast: false })
  // rising white particles
  bubbles(cut, 90, { x0: -R * 0.55, x1: R * 0.55, y0: 2.6, y1: H, z0: -R * 0.35, z1: R * 0.35, size: 0.085, color: 0xfff1dc })
  cutawayWindow(cut, palette, { w: 3.1, h: H * 0.62, y: 1.2 + H * 0.36, z: R + 0.01 })
  cut.visible = cutaway
  g.add(cut)
  // CH4 feed
  const pipe = cyl(0.23, 0.23, 5.3, palette.metal, 10)
  pipe.position.set(R + 1.0, H * 0.55, 0)
  add(g, pipe)
  const elbow = box(2.6, 0.23, 0.23, palette.metal, R + 2.2, H * 0.55 + 2.5, 0)
  add(g, elbow)
  // CO2 out
  const out = cyl(0.2, 0.2, 3.0, palette.metal, 10)
  out.position.set(-R - 0.6, H * 0.8, 0)
  add(g, out)
  const outElbow = box(2.6, 0.2, 0.2, palette.metal, -R - 1.9, H * 0.8 + 1.4, 0)
  add(g, outElbow)
  // top platform
  add(g, box(R * 2.6, 0.12, R * 2.6, palette.steel, 0, H + 3.9, 0), { cast: false })
  railingRect(g, palette, { x: 0, z: 0, w: R * 2.6, d: R * 2.6, y: H + 4.0, h: 0.9 })
  ladder(g, palette, -R - 0.2, 1.4, 0.3, H + 3.6, 0.55)
  g.userData.cutaway = { full, cut }
  return g
}

export function makeRegeneration(palette) {
  const g = new THREE.Group()
  const tank = makeTank(palette, { radius: 2.4, height: 5.6, color: 'metal', liquid: 'liquidAmber' })
  g.add(tank)
  // lime silo
  const silo = makeSilo(palette)
  silo.scale.setScalar(0.46)
  silo.position.set(5.6, 0, -1.8)
  g.add(silo)
  // connecting pipes
  const pipe = cyl(0.18, 0.18, 5.2, palette.metal, 10)
  pipe.rotation.z = PI / 2
  pipe.position.set(3.2, 4.2, -1.8)
  add(g, pipe)
  const down = cyl(0.18, 0.18, 3.2, palette.metal, 10)
  down.position.set(5.6, 2.2, -1.0)
  add(g, down)
  return g
}

export function makeIngots(palette) {
  const g = new THREE.Group()
  for (let layer = 0; layer < 3; layer += 1) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const ingot = box(1.4, 0.34, 0.62, palette.ingot, (col - 1.5) * 1.55, 0.25 + layer * 0.36, (row - 1) * 0.78)
        add(g, ingot)
      }
    }
  }
  return g
}

export function makeWarehouse(palette, { w = 16, h = 7, d = 10 } = {}) {
  const g = new THREE.Group()
  add(g, box(w, h, d, palette.metal, 0, h / 2, 0))
  add(g, box(w + 0.6, 0.45, d + 0.6, palette.roof, 0, h + 0.2, 0))
  add(g, box(w * 0.99, 1.5, d * 0.99, palette.windows, 0, h * 0.62, 0))
  add(g, box(4.2, 4.2, 0.2, palette.dark, 0, 2.1, d / 2 + 0.05))
  add(g, box(w * 0.5, 0.9, 0.2, palette.stripe, 0, h * 0.2, d / 2 + 0.06), { cast: false })
  return g
}

export function makeCoolingTower(palette) {
  const g = new THREE.Group()
  const points = []
  for (let i = 0; i <= 14; i += 1) {
    const t = i / 14
    const y = t * 26
    const r = 9 - 4.2 * Math.sin(t * PI * 0.82) + (t > 0.8 ? (t - 0.8) * 8 : 0)
    points.push(new THREE.Vector2(r, y))
  }
  const geo = new THREE.LatheGeometry(points, 36)
  const mesh = new THREE.Mesh(geo, palette.concrete)
  add(g, mesh)
  add(g, cyl(9.4, 9.8, 0.8, palette.concrete, 36), { cast: false }).position.y = 0.4
  // steam
  const steam = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1.3, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xf4f6f4, transparent: true, opacity: 0.33, roughness: 1, depthWrite: false }),
    18,
  )
  steam.frustumCulled = false
  g.add(steam)
  const dummy = new THREE.Object3D()
  addAnimator(g, (t) => {
    for (let i = 0; i < 18; i += 1) {
      const p = (t * 0.06 + i / 18) % 1
      dummy.position.set(Math.sin(i * 2.4) * (1.2 + p * 2), 26 + p * 9, Math.cos(i * 1.7) * (1.2 + p * 2))
      dummy.scale.setScalar(0.7 + p * 2.2)
      dummy.updateMatrix()
      steam.setMatrixAt(i, dummy.matrix)
    }
    steam.instanceMatrix.needsUpdate = true
  })
  return g
}

export function makeChimney(palette) {
  const g = new THREE.Group()
  const base = cyl(1.8, 2.4, 18, palette.concrete, 20)
  base.position.y = 9
  add(g, base)
  const band = cyl(2.0, 2.0, 1.2, palette.stripe, 20)
  band.position.y = 18.4
  add(g, band)
  return g
}

export function makeBuilding(palette, { w = 18, h = 8, d = 12, color = 'metal' } = {}) {
  const g = new THREE.Group()
  add(g, box(w, h, d, color === 'blue' ? palette.blue : palette.metal, 0, h / 2, 0))
  add(g, box(w + 0.4, 0.35, d + 0.4, palette.roof, 0, h + 0.15, 0))
  add(g, box(w * 0.85, h * 0.35, 0.2, palette.windows, 0, h * 0.62, d / 2 + 0.05), { cast: false })
  return g
}

export function makePipe(palette, points, radius = 0.16, material = 'metal') {
  const g = new THREE.Group()
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.12)
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 8), radius, 8, false), palette[material] || palette.metal)
  tube.castShadow = true
  g.add(tube)
  for (const p of points) {
    const f = torus(radius + 0.12, 0.06, palette.steel, 6, 16)
    f.position.set(...p)
    f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(0).normalize())
    g.add(f)
  }
  return g
}

export function makePipeRun(palette, { from, to, y = 3.4, radius = 0.16, supports = true }) {
  const [x1, z1] = from
  const [x2, z2] = to
  const group = new THREE.Group()
  const len = Math.hypot(x2 - x1, z2 - z1)
  const pipe = cyl(radius, radius, len, palette.metal, 10)
  pipe.rotation.z = PI / 2
  const angle = Math.atan2(z2 - z1, x2 - x1)
  pipe.rotation.y = -angle
  pipe.position.set((x1 + x2) / 2, y, (z1 + z2) / 2)
  add(group, pipe)
  if (supports) {
    const n = Math.max(1, Math.floor(len / 6))
    for (let i = 0; i <= n; i += 1) {
      const t = i / n
      const px = x1 + (x2 - x1) * t
      const pz = z1 + (z2 - z1) * t
      add(group, box(0.16, y, 0.16, palette.steel, px, y / 2, pz), { cast: false })
    }
  }
  return group
}

export function makeFenceLine(palette, { x1, z1, x2, z2, height = 2 }) {
  const group = new THREE.Group()
  const len = Math.hypot(x2 - x1, z2 - z1)
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(len, height), palette.fence)
  plane.position.set((x1 + x2) / 2, height / 2, (z1 + z2) / 2)
  plane.rotation.y = -Math.atan2(z2 - z1, x2 - x1)
  group.add(plane)
  const n = Math.max(1, Math.round(len / 4))
  for (let i = 0; i <= n; i += 1) {
    const t = i / n
    add(group, cyl(0.06, 0.06, height + 0.2, palette.steel, 6), { cast: false }).position.set(x1 + (x2 - x1) * t, (height + 0.2) / 2, z1 + (z2 - z1) * t)
  }
  return group
}

export function makeTree(palette, scale = 1) {
  const g = new THREE.Group()
  const trunk = cyl(0.16, 0.24, 2.4, palette.trunk, 6)
  trunk.position.y = 1.2
  add(g, trunk, { cast: true })
  const leafMat = Math.random() > 0.5 ? palette.treeLeaf : palette.treeLeaf2
  for (let i = 0; i < 3; i += 1) {
    const s = sphere(1.1 - i * 0.12, leafMat, 7)
    s.position.set((Math.random() - 0.5) * 0.9, 2.6 + i * 0.8, (Math.random() - 0.5) * 0.9)
    s.scale.set(1, 0.85, 1)
    add(g, s)
  }
  g.scale.setScalar(scale)
  return g
}

export function makePile(palette, { radius = 5, height = 3.4 } = {}) {
  const g = new THREE.Group()
  const geo = new THREE.ConeGeometry(radius, height, 14, 3)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const y = pos.getY(i)
    const f = 1 + (Math.sin(x * 2.1) + Math.cos(z * 1.7)) * 0.05
    pos.setXYZ(i, x * f, y + (Math.random() - 0.5) * 0.2, z * f)
  }
  geo.computeVertexNormals()
  const pile = new THREE.Mesh(geo, palette.ore)
  pile.position.y = height / 2
  add(g, pile)
  return g
}

export function makeTruck(palette, { color = 'blue' } = {}) {
  const g = new THREE.Group()
  const mat = color === 'blue' ? palette.blue : palette.white
  add(g, box(3.0, 2.1, 2.0, mat, -1.4, 1.7, 0))
  add(g, box(1.4, 1.6, 1.9, palette.white, 1.0, 1.5, 0))
  add(g, box(3.2, 0.5, 2.0, palette.dark, -1.4, 2.9, 0), { cast: false })
  for (const [x, z] of [[-2.2, 1.0], [-2.2, -1.0], [0.9, 1.0], [0.9, -1.0]]) {
    const wheel = cyl(0.42, 0.42, 0.28, palette.rubber, 12)
    wheel.rotation.x = PI / 2
    wheel.position.set(x, 0.45, z)
    add(g, wheel)
  }
  return g
}
