import * as THREE from 'three'

/* ------------------------------------------------------------------ textures */

function canvasTexture(size, draw, { repeat = [1, 1], srgb = true } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  draw(ctx, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(repeat[0], repeat[1])
  texture.anisotropy = 4
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function noise(ctx, size, count, alpha, colors) {
  for (let i = 0; i < count; i += 1) {
    ctx.globalAlpha = alpha * (0.4 + Math.random() * 0.6)
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0]
    const r = Math.random() * 3 + 0.6
    ctx.beginPath()
    ctx.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function concreteTexture(base = '#b9b4a6', repeat = [3, 3]) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, s, s)
    noise(ctx, s, 900, 0.22, ['#8d877b', '#d3cec1', '#a49d8f'])
    ctx.strokeStyle = 'rgba(80,74,64,.28)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(0, s * 0.52)
    ctx.lineTo(s, s * 0.52)
    ctx.moveTo(s * 0.48, 0)
    ctx.lineTo(s * 0.48, s)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,.16)'
    ctx.beginPath()
    ctx.moveTo(0, s * 0.53)
    ctx.lineTo(s, s * 0.53)
    ctx.stroke()
  }, { repeat })
}

export function metalTexture(base = '#e3e4de', streak = 'rgba(84,80,70,.16)', repeat = [2, 2]) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 46; i += 1) {
      ctx.strokeStyle = streak
      ctx.lineWidth = Math.random() * 2 + 0.4
      ctx.beginPath()
      const x = Math.random() * s
      const y = Math.random() * s * 0.5
      ctx.moveTo(x, y)
      ctx.lineTo(x + (Math.random() - 0.5) * 6, y + Math.random() * s * 0.55)
      ctx.stroke()
    }
    noise(ctx, s, 420, 0.12, ['#8f8a7d', '#f4f3ee', '#b9b5aa'])
    // rust / grime near the bottom
    const grad = ctx.createLinearGradient(0, s * 0.7, 0, s)
    grad.addColorStop(0, 'rgba(120,100,76,0)')
    grad.addColorStop(1, 'rgba(120,100,76,.22)')
    ctx.fillStyle = grad
    ctx.fillRect(0, s * 0.7, s, s * 0.3)
  }, { repeat })
}

export function blueTankTexture(base = '#2d5679', repeat = [2, 2]) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = base
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 30; i += 1) {
      ctx.strokeStyle = 'rgba(190,214,234,.10)'
      ctx.lineWidth = Math.random() * 3 + 1
      ctx.beginPath()
      const x = Math.random() * s
      ctx.moveTo(x, 0)
      ctx.lineTo(x, s)
      ctx.stroke()
    }
    noise(ctx, s, 260, 0.12, ['#1e3f5d', '#4779a3'])
    const grad = ctx.createLinearGradient(0, s * 0.75, 0, s)
    grad.addColorStop(0, 'rgba(10,24,36,0)')
    grad.addColorStop(1, 'rgba(10,24,36,.25)')
    ctx.fillStyle = grad
    ctx.fillRect(0, s * 0.75, s, s * 0.25)
  }, { repeat })
}

export function windowTexture(repeat = [4, 2]) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#cfd6d4'
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#394b55'
    const cols = 5
    const rows = 4
    const pad = 14
    const w = (s - pad * (cols + 1)) / cols
    const h = (s - pad * (rows + 1)) / rows
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = Math.random() > 0.7 ? '#8ea2a8' : '#394b55'
        ctx.fillRect(pad + c * (w + pad), pad + r * (h + pad), w, h)
      }
    }
  }, { repeat })
}

export function stripeTexture(repeat = [4, 1]) {
  return canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = '#e7b93c'
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#2b2b2b'
    ctx.save()
    ctx.translate(s / 2, s / 2)
    ctx.rotate(-Math.PI / 4)
    for (let i = -4; i < 6; i += 1) ctx.fillRect(i * s * 0.42, -s, s * 0.19, s * 2)
    ctx.restore()
  }, { repeat })
}

export function fenceTexture() {
  return canvasTexture(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s)
    ctx.strokeStyle = 'rgba(76,104,82,.85)'
    ctx.lineWidth = 2
    for (let i = 0; i <= 8; i += 1) {
      ctx.beginPath()
      ctx.moveTo((i / 8) * s, 0)
      ctx.lineTo((i / 8) * s, s)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, (i / 8) * s)
      ctx.lineTo(s, (i / 8) * s)
      ctx.stroke()
    }
  })
}

export function groundTexture() {
  return canvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#b9b3a3'
    ctx.fillRect(0, 0, s, s)
    noise(ctx, s, 1800, 0.2, ['#8c8677', '#d1cabb', '#a29a89', '#c4bda9'])
    ctx.strokeStyle = 'rgba(84,78,66,.18)'
    ctx.lineWidth = 2
    for (let i = 0; i < 7; i += 1) {
      const x = Math.random() * s
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + (Math.random() - 0.5) * 30, s)
      ctx.stroke()
    }
  }, { repeat: [10, 8] })
}

export function asphaltTexture() {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#4c4f52'
    ctx.fillRect(0, 0, s, s)
    noise(ctx, s, 900, 0.25, ['#3c3f42', '#5b5e61', '#434649'])
  }, { repeat: [6, 3] })
}

/* ----------------------------------------------------------------- materials */

export function createPalette() {
  const concrete = concreteTexture()
  const metal = metalTexture()
  const metalDark = metalTexture('#b8bcba', 'rgba(50,50,48,.22)')
  const blue = blueTankTexture()
  const windows = windowTexture()

  const std = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.06, ...opts })

  return {
    concrete: std({ color: 0xe8e3d6, map: concrete }),
    concreteDark: std({ color: 0xc4bfb2, map: concrete }),
    metal: std({ color: 0xffffff, map: metal, roughness: 0.62, metalness: 0.18 }),
    metalDark: std({ color: 0xffffff, map: metalDark, roughness: 0.55, metalness: 0.28 }),
    steel: std({ color: 0x7d868a, roughness: 0.5, metalness: 0.4 }),
    blue: std({ color: 0xffffff, map: blue, roughness: 0.6, metalness: 0.12 }),
    blueDark: std({ color: 0x233b50, roughness: 0.62, metalness: 0.16 }),
    yellow: std({ color: 0xe7b93c, roughness: 0.6, metalness: 0.15 }),
    green: std({ color: 0x3e6b43, roughness: 0.9 }),
    grass: std({ color: 0x64794f, roughness: 1 }),
    asphalt: std({ color: 0xd7d7d2, map: asphaltTexture(), roughness: 0.95 }),
    roof: std({ color: 0x8a9094, roughness: 0.72, metalness: 0.18 }),
    windows: std({ color: 0xffffff, map: windows, roughness: 0.45, metalness: 0.1 }),
    dark: std({ color: 0x2a2f33, roughness: 0.7, metalness: 0.2 }),
    slurry: new THREE.MeshStandardMaterial({ color: 0xd7c291, roughness: 0.65, metalness: 0.05, transparent: true, opacity: 0.96 }),
    liquidBlue: new THREE.MeshStandardMaterial({ color: 0x89b7d6, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.82 }),
    liquidAmber: new THREE.MeshStandardMaterial({ color: 0xc99c62, roughness: 0.4, metalness: 0.08, transparent: true, opacity: 0.85 }),
    glow: new THREE.MeshStandardMaterial({ color: 0xff7a2f, emissive: 0xff5a12, emissiveIntensity: 2.2, roughness: 0.4 }),
    cyan: new THREE.MeshStandardMaterial({ color: 0x8ff0f2, emissive: 0x5adfe5, emissiveIntensity: 0.8, roughness: 0.3, metalness: 0.1 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xbdeff2, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.14, side: THREE.DoubleSide }),
    ore: std({ color: 0x8c7d66, roughness: 0.95 }),
    ingot: new THREE.MeshStandardMaterial({ color: 0xb8c2c8, roughness: 0.38, metalness: 0.75 }),
    stripe: std({ color: 0xffffff, map: stripeTexture(), roughness: 0.7 }),
    fence: new THREE.MeshStandardMaterial({ color: 0xffffff, map: fenceTexture(), transparent: true, alphaTest: 0.15, side: THREE.DoubleSide, roughness: 0.9 }),
    treeLeaf: std({ color: 0x5c7f4d, roughness: 1, flatShading: true }),
    treeLeaf2: std({ color: 0x6f8d52, roughness: 1, flatShading: true }),
    trunk: std({ color: 0x6c5a44, roughness: 1 }),
    white: std({ color: 0xe8e9e3, roughness: 0.7 }),
    black: std({ color: 0x22262a, roughness: 0.8 }),
    rubber: std({ color: 0x1e2022, roughness: 0.95 }),
  }
}
